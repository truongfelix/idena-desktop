import {interpret} from 'xstate'
import {callRpc} from '../../../shared/utils/utils'
import {fetchNetworkSize} from '../../../shared/api/dna'
import {VotingStatus} from '../../../shared/types'
import {subDb} from '../../../shared/utils/db'
import {VotingListFilter} from './types'
import {votingListMachine} from './voting-list-machine'
import {createNewVotingMachine} from './new-voting-machine'

jest.mock('../../../shared/utils/utils', () => ({
  ...jest.requireActual('../../../shared/utils/utils'),
  callRpc: jest.fn(),
}))
jest.mock('../../../shared/api/dna', () => ({fetchNetworkSize: jest.fn()}))
jest.mock('../../../shared/utils/db', () => {
  const store = {
    get: jest.fn(() =>
      Promise.reject(Object.assign(new Error(), {notFound: true}))
    ),
    put: jest.fn(() => Promise.resolve()),
  }
  return {
    requestDb: jest.fn(() => ({})),
    subDb: jest.fn(() => store),
    epochDb: jest.fn(() => ({
      put: jest.fn(() => Promise.resolve()),
      load: jest.fn(() => Promise.resolve({})),
      batchPut: jest.fn(() => Promise.resolve()),
    })),
  }
})

const {HASH_IN_MEMPOOL} = jest.requireActual('../../../shared/utils/utils')

// Lets the promises behind the machine's services settle between timer steps.
async function settle() {
  for (let i = 0; i < 20; i += 1) {
    await Promise.resolve()
  }
}

// Moves the clock 1 s at a time: a poll schedules the next one only once its answer is in.
async function advance(ms) {
  for (let elapsed = 0; elapsed < ms; elapsed += 1000) {
    jest.advanceTimersByTime(1000)

    await settle()
  }
}

// callRpc answers by method; a function answer is called with the params.
function answer(byMethod) {
  callRpc.mockImplementation((method, ...params) => {
    const value = byMethod[method]
    return typeof value === 'function'
      ? value(...params)
      : Promise.resolve(value)
  })
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.useRealTimers()
  jest.clearAllMocks()
})

describe('voting list', () => {
  function startList(identity = {epoch: 1, address: '0x1'}) {
    const onError = jest.fn()
    const service = interpret(
      votingListMachine
        .withContext({...votingListMachine.context, ...identity})
        .withConfig({
          actions: {onError, onResetLastVotingTimestamp: jest.fn()},
        }),
      {logger: () => {}}
    ).start()
    return {service, onError}
  }

  it('shows an error when the node does not answer, then loads on Try again', async () => {
    let answering = false
    answer({
      contract_oracleVotings: () =>
        answering ? Promise.resolve({}) : new Promise(() => {}),
    })
    const {service} = startList()
    await settle()
    await advance(1000)
    expect(service.state.matches('loading.late')).toBe(true)
    await advance(29 * 1000)
    expect(service.state.matches('failure.waiting')).toBe(true)
    expect(service.state.context.errorMessage).toBe(
      'The node did not answer in time'
    )

    answering = true
    service.send('RETRY')
    await settle()
    expect(service.state.matches('loaded')).toBe(true)
    service.stop()
  })

  it('starts again once the address is known, not at every render', async () => {
    const {put} = subDb()
    answer({contract_oracleVotings: () => Promise.resolve({})})
    const {service} = startList({epoch: -1, address: undefined})
    await advance(1000)
    expect(service.state.matches('loaded')).toBe(true)
    expect(put).not.toHaveBeenCalled()

    callRpc.mockClear()
    service.send('IDENTITY', {address: '0x1', epoch: 5})
    await advance(1000)
    expect(service.state.matches('loaded')).toBe(true)
    expect(callRpc.mock.calls[0]).toEqual([
      'contract_oracleVotings',
      expect.objectContaining({oracle: '0x1'}),
    ])
    expect(put).toHaveBeenCalledWith('lastVotingTimestamp', new Date(0))

    callRpc.mockClear()
    service.send('IDENTITY', {address: '0x1', epoch: 5})
    service.send('IDENTITY', {address: undefined, epoch: -1})
    await advance(1000)
    expect(callRpc).not.toHaveBeenCalled()
    service.stop()
  })

  it('starts again from the first page', async () => {
    answer({
      contract_oracleVotings: () =>
        Promise.resolve({result: [], continuationToken: 'page 2'}),
    })
    const {service} = startList({epoch: 5, address: undefined})
    await advance(1000)
    expect(service.state.context.continuationToken).toBe('page 2')

    callRpc.mockClear()
    service.send('IDENTITY', {address: '0x1', epoch: 5})
    await advance(1000)
    expect(callRpc.mock.calls[0]).toEqual([
      'contract_oracleVotings',
      expect.not.objectContaining({continuationToken: 'page 2'}),
    ])
    service.stop()
  })

  describe('the mark of a new voting', () => {
    const store = subDb()
    const read = store.get.getMockImplementation()
    const write = store.put.getMockImplementation()
    let saved

    beforeEach(() => {
      saved = {lastVotingTimestamp: '2026-12-01T00:00:00.000Z'}
      store.get.mockImplementation((key) =>
        key in saved ? Promise.resolve(saved[key]) : read(key)
      )
      store.put.mockImplementation((key, value) => {
        saved[key] = value
        return Promise.resolve()
      })
      const createTime = '2026-12-20T00:00:00.000Z'
      answer({
        contract_oracleVotings: () =>
          Promise.resolve({result: [{contractAddress: '0xnew', createTime}]}),
      })
    })

    afterEach(() => {
      store.get.mockImplementation(read)
      store.put.mockImplementation(write)
    })

    const marks = ({state}) => state.context.votings.map(({isNew}) => isNew)

    it('stays when the epoch comes after the address', async () => {
      const {service} = startList({epoch: -1, address: '0x1'})
      await advance(3000)
      expect(marks(service)).toEqual([true])
      expect(saved.lastVotingTimestamp).toBe('2026-12-20T00:00:00.000Z')

      service.send('IDENTITY', {address: '0x1', epoch: 5})
      await advance(3000)
      expect(marks(service)).toEqual([true])
      service.stop()
    })

    it('stays when the first list is cut short', async () => {
      const {service} = startList({epoch: -1, address: '0x1'})
      // It has saved what it is about to show, and shows nothing yet.
      while (saved.lastVotingTimestamp !== '2026-12-20T00:00:00.000Z')
        await Promise.resolve()
      expect(service.state.matches('loading')).toBe(true)
      service.send('IDENTITY', {address: '0x1', epoch: 5})
      await advance(3000)
      expect(marks(service)).toEqual([true])
      service.stop()
    })

    it('goes once the list was left', async () => {
      const {service} = startList()
      await advance(3000)
      service.send('FILTER', {value: VotingListFilter.All})
      await advance(3000)
      service.send('FILTER', {value: VotingListFilter.Todo})
      await advance(3000)
      expect(marks(service)).toEqual([false])
      service.stop()
    })
  })

  it('loads the tab clicked before the first list is there', async () => {
    const asked = []
    answer({
      contract_oracleVotings: (params) => {
        asked.push(JSON.stringify(params).toLowerCase())
        return Promise.resolve({result: []})
      },
    })
    const {service} = startList()
    while (!service.state.matches('loading')) await Promise.resolve()
    service.send('FILTER', {value: VotingListFilter.Closed})
    await advance(1000)
    expect(service.state.matches('loaded')).toBe(true)
    expect(service.state.context.filter).toBe(VotingListFilter.Closed)
    expect(asked.some((params) => params.includes('archive'))).toBe(true)
    service.stop()
  })

  it('takes an empty list from the node for no voting', async () => {
    answer({contract_oracleVotings: () => Promise.resolve({result: []})})
    const {service} = startList()
    await advance(1000)
    expect(service.state.matches('loaded')).toBe(true)
    expect(service.state.context.votings).toEqual([])
    service.stop()
  })

  it('asks again by itself after a failure', async () => {
    let failing = true
    answer({
      contract_oracleVotings: () =>
        failing
          ? Promise.reject(new Error('Failed to fetch'))
          : Promise.resolve({}),
    })
    const {service} = startList()
    await settle()
    expect(service.state.matches('failure.waiting')).toBe(true)
    expect(service.state.context.errorMessage).toBe('Failed to fetch')

    await advance(15 * 1000)
    expect(service.state.matches('failure.waiting')).toBe(true)

    failing = false
    await advance(15 * 1000)
    expect(service.state.matches('loaded')).toBe(true)
    service.stop()
  })
})

describe('new voting', () => {
  // Starts the form, or the review drawer and its Confirm when `confirm` is set (a state's invoke only starts on a
  // transition into it).
  function startNewVoting({confirm = false} = {}) {
    const onError = jest.fn()
    const onDone = jest.fn()
    const service = interpret(
      createNewVotingMachine(1, '0x1').withConfig({
        actions: {onError, onDone, onInvalidForm: jest.fn()},
        services: {
          estimateDeployContract: () => Promise.resolve({}),
          deployContract: () =>
            Promise.resolve({
              txHash: '0xdeploy',
              voting: {contractHash: '0xcontract'},
              from: '0x1',
              balance: 10,
            }),
        },
      }),
      {logger: () => {}}
    ).start(confirm ? {publishing: 'review'} : undefined)
    if (confirm) service.send('CONFIRM', {from: '0x1', balance: 10, stake: 1})
    return {service, onError, onDone}
  }

  it('shows an error instead of the form when the node fails, then the form on Try again', async () => {
    callRpc.mockRejectedValue(new Error('Failed to fetch'))
    fetchNetworkSize.mockResolvedValue(100)
    const {service} = startNewVoting()
    await settle()
    expect(service.state.matches('preloadFailed.waiting')).toBe(true)
    expect(service.state.context.preloadError).toBe('Failed to fetch')

    callRpc.mockResolvedValue(1)
    service.send('RETRY')
    await settle()
    expect(service.state.matches('choosingPreset')).toBe(true)
    expect(service.state.context.ownerDeposit).toBeGreaterThan(0)
    service.stop()
  })

  it('goes back to the form when the node drops the publishing transaction', async () => {
    answer({bcn_transaction: null})
    const {service, onError} = startNewVoting({confirm: true})
    await settle()
    expect(service.state.matches('publishing.deploy.deploying.mining')).toBe(
      true
    )
    await advance(20 * 1000)
    expect(onError).not.toHaveBeenCalled()
    await advance(10 * 1000)
    expect(service.state.matches('editing')).toBe(true)
    expect(onError.mock.calls[0][1].data.message).toMatch(
      'The voting is not published'
    )
    service.stop()
  })

  it('keeps a published voting pending when the node drops its start', async () => {
    answer({
      contract_estimateCall: {gasCost: '1', txFee: '1'},
      contract_call: '0xstart',
      bcn_transaction: (hash) =>
        Promise.resolve(hash === '0xdeploy' ? {blockHash: '0xblock'} : null),
    })
    const {service, onError, onDone} = startNewVoting({confirm: true})
    await settle()
    // The deploy is mined at the first poll; the start transaction is then unknown 3 times.
    await advance(10 * 1000)
    expect(service.state.matches(`publishing.${VotingStatus.Starting}`)).toBe(
      true
    )
    await advance(30 * 1000)
    expect(service.state.matches('done')).toBe(true)
    expect(service.state.context.status).toBe(VotingStatus.Pending)
    expect(onError.mock.calls[0][1].data.message).toMatch('not started')
    expect(onDone).toHaveBeenCalled()
    service.stop()
  })

  it('waits for the transaction while the node is unreachable', async () => {
    let reachable = false
    answer({
      bcn_transaction: () =>
        reachable
          ? Promise.resolve({blockHash: HASH_IN_MEMPOOL})
          : Promise.reject(new Error('Failed to fetch')),
    })
    const {service, onError} = startNewVoting({confirm: true})
    await settle()
    await advance(60 * 1000)
    reachable = true
    await advance(30 * 1000)
    expect(service.state.matches('publishing.deploy.deploying.mining')).toBe(
      true
    )
    expect(onError).not.toHaveBeenCalled()
    service.stop()
  })
})
