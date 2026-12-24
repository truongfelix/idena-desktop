import {interpret} from 'xstate'
import {callRpc, HASH_IN_MEMPOOL} from '../../../shared/utils/utils'
import {VotingStatus} from '../../../shared/types'
import {findPendingTx, savePendingTx} from './pending-tx'
import {createViewVotingMachine} from './view-voting-machine'
import {votingMachine} from './voting-card-machine'

const mockSaved = {}

jest.mock('../../../shared/utils/utils', () => ({
  ...jest.requireActual('../../../shared/utils/utils'),
  callRpc: jest.fn(),
}))
jest.mock('../../../shared/api/dna', () => ({
  fetchNetworkSize: jest.fn(() => Promise.resolve(100)),
}))
jest.mock('../../../shared/utils/db', () => {
  const notFound = () =>
    Promise.reject(Object.assign(new Error(), {notFound: true}))
  const store = (name) => ({
    get: async (key) => mockSaved[name + key] ?? notFound(),
    load: async (key) => mockSaved[name + key] ?? notFound(),
    put: async (key, value) => {
      const id = value ? key : key.id
      mockSaved[name + id] = {...mockSaved[name + id], ...(value ?? key)}
    },
    del: async (key) => {
      delete mockSaved[name + key]
    },
  })
  return {
    requestDb: jest.fn(),
    subDb: (_, name) => store(name),
    epochDb: store,
  }
})

const VOTING = '0xvoting'

/** The node: `tx` is its answer about any transaction, `state` the voting's on the chain. */
function nodeSays({tx, state = 'Pending', receipt = {success: true}}) {
  callRpc.mockImplementation(async (method) => {
    if (method === 'bcn_transaction') {
      if (tx instanceof Error) throw tx
      return tx
    }
    if (method === 'bcn_txReceipt') return receipt
    if (method === 'contract_oracleVoting')
      return {contractAddress: VOTING, state, fact: {}}
    if (method === 'dna_sendTransaction') return '0xfund'
    return {}
  })
}

const inMempool = {blockHash: HASH_IN_MEMPOOL}
const inBlock = {blockHash: '0xblock'}

const sent = (method) =>
  callRpc.mock.calls.filter(([called]) => called === method)

afterEach(() => {
  Object.keys(mockSaved).forEach((key) => delete mockSaved[key])
  jest.clearAllMocks()
})

describe('the pending transaction of a voting', () => {
  const start = {txHash: '0xstart', status: VotingStatus.Starting}

  it('is found until a block holds it', async () => {
    expect(await findPendingTx(VOTING)).toBeNull()
    await savePendingTx('0xVOTING', start)
    nodeSays({tx: inMempool})
    expect(await findPendingTx(VOTING)).toEqual(start)
    nodeSays({tx: inBlock})
    expect(await findPendingTx(VOTING)).toBeNull()
    nodeSays({tx: inMempool})
    expect(await findPendingTx(VOTING)).toBeNull()
  })

  it('is told once more when it was just mined', async () => {
    await savePendingTx(VOTING, start)
    nodeSays({tx: inBlock})
    expect(await findPendingTx(VOTING, {orMined: true})).toEqual(start)
    expect(await findPendingTx(VOTING, {orMined: true})).toBeNull()
  })

  it('is not told when the contract refused it in its block', async () => {
    await savePendingTx(VOTING, start)
    nodeSays({tx: inBlock, receipt: {success: false}})
    expect(await findPendingTx(VOTING, {orMined: true})).toBeNull()
  })

  it('is forgotten when the node dropped it, kept when the node does not answer', async () => {
    await savePendingTx(VOTING, start)
    nodeSays({tx: new Error('Failed to fetch')})
    expect(await findPendingTx(VOTING)).toEqual(start)
    nodeSays({tx: null})
    expect(await findPendingTx(VOTING, {orMined: true})).toBeNull()
  })
})

describe('the card of a voting in the list', () => {
  it.each([
    [VotingStatus.Voting, VotingStatus.Voted],
    [VotingStatus.Finishing, VotingStatus.Archived],
    [VotingStatus.Terminating, VotingStatus.Terminated],
  ])('shows what was sent once it is mined: %s', async (status, next) => {
    nodeSays({tx: inMempool})
    const service = interpret(
      votingMachine.withContext({
        id: VOTING,
        status,
        miningStatus: 'mining',
        txHash: '0xsent',
      }),
      {logger: () => {}}
    ).start()
    expect(service.state.matches(`mining.${status}.mining`)).toBe(true)
    service.send('MINED')
    expect(service.state.context.status).toBe(next)
    expect(mockSaved[`votings${VOTING}`].status).toBe(next)
    service.stop()
  })
})

describe('a voting opened again', () => {
  const settle = () =>
    new Promise((resolve) => {
      setTimeout(resolve, 20)
    })

  async function open() {
    const service = interpret(
      createViewVotingMachine(VOTING, 1, '0x1').withConfig({
        actions: {onError: jest.fn()},
      }),
      {logger: () => {}}
    ).start()
    service.send('RELOAD', {id: VOTING, epoch: 1, address: '0x1'})
    await settle()
    return service
  }

  it.each([
    [VotingStatus.Starting, 'Pending', 'open'],
    [VotingStatus.Funding, 'Open', 'open'],
    [VotingStatus.Voting, 'Open', 'voted'],
    [VotingStatus.Prolonging, 'CanBeProlonged', 'open'],
    [VotingStatus.Finishing, 'Counting', 'archive'],
    [VotingStatus.Terminating, 'Archive', 'terminated'],
  ])('waits for what was sent: %s', async (status, state, next) => {
    await savePendingTx(VOTING, {txHash: '0xsent', status})
    nodeSays({tx: inMempool, state})
    const service = await open()
    expect(service.state.matches(`mining.${status}.mining`)).toBe(true)
    expect(service.state.context.txHash).toBe('0xsent')
    expect(service.state.context.isResumed).toBe(true)

    // Once in a block, it goes on from there.
    service.send('MINED')
    expect(service.state.value).toEqual({
      idle: next === 'pending' ? {pending: 'idle'} : next,
    })
    expect(service.state.context).toMatchObject({
      status: expect.stringMatching(new RegExp(`^${next}$`, 'i')),
      miningStatus: null,
      isResumed: false,
    })
    service.stop()
  })

  it('is as the node says once the transaction is in a block, and sends the next action', async () => {
    await savePendingTx(VOTING, {
      txHash: '0xvote',
      status: VotingStatus.Voting,
    })
    // What an earlier version left behind.
    mockSaved[`votings${VOTING}`] = {miningStatus: 'mining', txHash: '0xvote'}
    nodeSays({tx: inBlock, state: 'Open'})
    const service = await open()
    expect(service.state.value).toEqual({idle: VotingStatus.Open})

    service.send('ADD_FUND')
    service.send('ADD_FUND', {amount: 5, from: '0x1'})
    await settle()
    expect(sent('dna_sendTransaction')).toHaveLength(1)
    expect(service.state.context.isResumed).toBe(false)
    expect(service.state.context.txHash).toBe('0xfund')
    expect(mockSaved[`pendingVotingTxs${VOTING}`]).toEqual({
      txHash: '0xfund',
      status: VotingStatus.Funding,
    })
    service.stop()
  })
})
