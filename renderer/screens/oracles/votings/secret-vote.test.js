import {callRpc, HASH_IN_MEMPOOL} from '../../../shared/utils/utils'
import {
  keepSecretVote,
  sendKeptSecretVotes,
  sendSecretVote,
} from './secret-vote'
import {createViewVotingMachine} from './view-voting-machine'

const mockSaved = {}
let mockWriteError = null

jest.mock('../../../shared/utils/utils', () => ({
  ...jest.requireActual('../../../shared/utils/utils'),
  callRpc: jest.fn(),
}))
jest.mock('../../../shared/utils/db', () => ({
  requestDb: jest.fn(),
  epochDb: jest.fn(),
  subDb: (_, name) => ({
    get: async (key) => {
      if (name + key in mockSaved) return mockSaved[name + key]
      throw Object.assign(new Error(), {notFound: true})
    },
    put: async (key, value) => {
      if (mockWriteError) throw mockWriteError
      mockSaved[name + key] = value
    },
  }),
}))

const vote = {
  contractHash: '0xVoting',
  from: '0x1',
  epoch: 7,
  option: 1,
  broadcastBlock: 500,
  gasCost: 1,
  txFee: 1,
}

let node

const calls = (method) =>
  callRpc.mock.calls
    .filter(
      ([name, params]) => name === 'contract_call' && params.method === method
    )
    .map(([, params]) => params)

const kept = () => Object.keys(mockSaved.secretVotesunsent ?? {})

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  node = {state: 'Open', tx: null, failing: null}
  callRpc.mockImplementation(async (method, params) => {
    if (method === 'contract_oracleVoting') return {state: node.state}
    if (method === 'bcn_transaction') return node.tx
    if (method === 'dna_sign') return `signed ${params}`
    if (method === 'contract_call') {
      if (params.method === node.failing) throw new Error('no answer')
      return `0x${params.method}`
    }
    if (method === 'contract_readonlyCall')
      return params.method === 'voteBlock' ? '500' : '0xhash'
    if (method === 'contract_readData') return '3'
    return {gasCost: '1', txFee: '1'}
  })
})

afterEach(() => {
  mockWriteError = null
  delete mockSaved.secretVotesunsent
  jest.restoreAllMocks()
  callRpc.mockReset()
})

describe('a vote', () => {
  const send = () =>
    createViewVotingMachine('0xVoting', 7, '0x1').options.services.vote(
      {contractHash: '0xVoting', selectedOption: 1, epoch: 7},
      {from: '0x1'}
    )

  it('sends both transactions, and keeps nothing', async () => {
    expect(await send()).toBe('0xsendVoteProof')
    expect(calls('sendVoteProof')).toHaveLength(1)
    expect(calls('sendVote')).toHaveLength(1)
    expect(kept()).toEqual([])
  })

  it('pays nothing when the secret one cannot be kept', async () => {
    mockWriteError = new Error('disk full')
    await expect(send()).rejects.toThrow('disk full')
    expect(calls('sendVoteProof')).toHaveLength(0)

    // The next one is.
    mockWriteError = null
    expect(await send()).toBe('0xsendVoteProof')
    expect(calls('sendVote')).toHaveLength(1)
  })

  it('is on its way once its proof is sent, and completed later', async () => {
    node.failing = 'sendVote'
    expect(await send()).toBe('0xsendVoteProof')
    expect(kept()).toEqual(['0xvoting-0x1'])

    node.failing = null
    node.tx = {blockHash: '0xblock'}
    callRpc.mockClear()
    await sendKeptSecretVotes('0x1')
    expect(calls('sendVoteProof')).toHaveLength(0)
    const [secret, ...more] = calls('sendVote')
    expect(more).toEqual([])
    expect(secret.broadcastBlock).toBe(500)
    expect(secret.args.map(({value}) => value)).toEqual([
      '1',
      'signed salt-0xVoting-7',
    ])
    expect(kept()).toEqual([])
  })
})

describe('a secret vote left behind', () => {
  it('waits for its proof to be in a block', async () => {
    await keepSecretVote({...vote, proofHash: '0xproof'})
    node.tx = {blockHash: HASH_IN_MEMPOOL}
    await sendKeptSecretVotes('0x1')
    expect(calls('sendVote')).toHaveLength(0)

    // Also when the counting has begun.
    node.state = 'Counting'
    node.tx = {blockHash: '0xblock'}
    await sendKeptSecretVotes('0x1')
    expect(calls('sendVote')).toHaveLength(1)
  })

  it('is sent when the app closed before it had the hash of the proof', async () => {
    await keepSecretVote(vote)
    await sendKeptSecretVotes('0x1')
    expect(calls('sendVote')).toHaveLength(0)
    node.state = 'Voted'
    await sendKeptSecretVotes('0x1')
    expect(calls('sendVote')).toHaveLength(1)
  })

  it('stays when another account votes in the same voting', async () => {
    node.state = 'Voted'
    await keepSecretVote(vote)
    await sendSecretVote({...vote, from: '0x2'})
    expect(kept()).toEqual(['0xvoting-0x1'])
    await sendKeptSecretVotes('0x1')
    expect(calls('sendVote').map(({from}) => from)).toEqual(['0x2', '0x1'])
    expect(kept()).toEqual([])
  })

  it('takes the place of the one kept under its voting alone', async () => {
    mockSaved.secretVotesunsent = {'0xvoting': vote}
    await keepSecretVote({...vote, option: 0})
    expect(kept()).toEqual(['0xvoting-0x1'])
  })

  it('is forgotten when it was kept under its voting alone', async () => {
    node.state = 'Voted'
    mockSaved.secretVotesunsent = {'0xvoting': vote}
    await sendKeptSecretVotes('0x1')
    expect(calls('sendVote')).toHaveLength(1)
    expect(kept()).toEqual([])
  })

  it('is not sent for another address, nor after the voting', async () => {
    node.state = 'Voted'
    await keepSecretVote(vote)
    await sendKeptSecretVotes('0x2')
    expect(kept()).toEqual(['0xvoting-0x1'])
    node.state = 'Archive'
    await sendKeptSecretVotes('0x1')
    expect(kept()).toEqual([])
    expect(calls('sendVote')).toHaveLength(0)
  })

  it('is sent once when asked twice at the same time', async () => {
    await Promise.all([sendSecretVote(vote), sendSecretVote(vote)])
    expect(calls('sendVote')).toHaveLength(1)
  })
})
