import dayjs from 'dayjs'
import {VotingStatus} from '../../../shared/types'
import {
  callRpc,
  HASH_IN_MEMPOOL,
  TX_UNKNOWN_POLLS,
} from '../../../shared/utils/utils'
import {strip} from '../../../shared/utils/obj'
import {ContractRpcMode} from './types'
import {objectToHex, stripOptions} from './utils'

// The votings come from the node's own index (contract_oracleVotings and co.), which answers with the fields of
// the indexer's OracleVotingContract API that used to serve them.
export async function fetchVotings({
  all = false,
  own = false,
  oracle,
  address = oracle,
  limit = 20,
  'states[]': states,
  sortBy,
  continuationToken,
}) {
  const {result, continuationToken: nextContinuationToken} =
    (await callRpc(
      'contract_oracleVotings',
      strip(
        own
          ? {address, limit, continuationToken}
          : {
              oracle,
              all,
              states: states ? states.split(',') : undefined,
              sortBy,
              limit,
              continuationToken,
            }
      )
    )) ?? {}

  return {result, continuationToken: nextContinuationToken}
}

export async function fetchLastOpenVotings({oracle, limit = 11}) {
  const {result} = await fetchVotings({
    oracle,
    'states[]': [VotingStatus.Open].join(','),
    limit,
    sortBy: 'timestamp',
  })

  return result
}

export async function fetchContractBalanceUpdates({
  address,
  contractAddress,
  limit = 50,
}) {
  const {result} =
    (await callRpc('contract_oracleVotingBalanceUpdates', {
      address,
      contract: contractAddress,
      limit,
    })) ?? {}
  return result ?? []
}

export async function fetchVoting({id, contractHash = id, address}) {
  return callRpc('contract_oracleVoting', contractHash, address)
}

// Rejects with `message` when `promise` has not settled after `ms`: a node that does not answer ends as an error
// the page can show instead of a page that waits forever.
export function withTimeout(promise, ms, message) {
  let timeoutId
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId))
}

export const NODE_ANSWER_TIMEOUT_MS = 30 * 1000

const TX_POLL_INTERVAL_MS = 10 * 1000

/**
 * Asks the node about the transaction every 10 s. Sends `mined` once it is in a block, and `dropped` once the node
 * has not known it for 3 polls in a row (dropped from the mempool; a node restart can also lose it). A poll that
 * fails (the node unreachable for a moment) is repeated, not taken for a drop. Returns the cleanup.
 */
export function pollTransaction(
  txHash,
  send,
  {mined = 'MINED', dropped = 'TX_NULL'} = {}
) {
  let timeoutId
  let unknownPolls = 0

  const fetchStatus = async () => {
    let tx
    try {
      tx = await callRpc('bcn_transaction', txHash)
    } catch {
      timeoutId = setTimeout(fetchStatus, TX_POLL_INTERVAL_MS)
      return
    }
    if (!tx) {
      unknownPolls += 1
      if (unknownPolls >= TX_UNKNOWN_POLLS) {
        send(dropped)
        return
      }
    } else if (tx.blockHash !== HASH_IN_MEMPOOL) {
      send(mined)
      return
    } else {
      unknownPolls = 0
    }
    timeoutId = setTimeout(fetchStatus, TX_POLL_INTERVAL_MS)
  }

  timeoutId = setTimeout(fetchStatus, TX_POLL_INTERVAL_MS)

  return () => {
    clearTimeout(timeoutId)
  }
}

export const createContractCaller =
  ({from, contractHash, gasCost, txFee, amount, broadcastBlock}) =>
  (method, mode = ContractRpcMode.Call, ...args) => {
    const isCalling = mode === ContractRpcMode.Call

    const payload = strip({
      from,
      contract: contractHash,
      method,
      maxFee: isCalling ? contractMaxFee(gasCost, txFee) : null,
      amount: isCalling && method === 'sendVote' ? null : amount,
      broadcastBlock:
        isCalling && method === 'sendVote' ? broadcastBlock : null,
      args: buildDynamicArgs(args),
    })

    return callRpc(
      isCalling ? 'contract_call' : 'contract_estimateCall',
      payload
    )
  }

export const createContractReadonlyCaller =
  ({contractHash}) =>
  (method, format = 'hex', ...args) =>
    callRpc(
      'contract_readonlyCall',
      strip({
        contract: contractHash,
        method,
        format,
        args: buildDynamicArgs(args),
      })
    )

export const createContractDataReader =
  ({contractHash}) =>
  (key, format) =>
    callRpc('contract_readData', contractHash, key, format)

export function buildContractDeploymentArgs(
  {
    title,
    desc,
    startDate,
    votingDuration,
    publicVotingDuration,
    winnerThreshold = 66,
    quorum,
    committeeSize,
    votingMinPayment = 0,
    options = [],
    ownerFee = 0,
    shouldStartImmediately,
    isFreeVoting,
    isCustomOwnerAddress,
    ownerAddress,
    rewardsFund,
    adCid,
  },
  {from, stake, gasCost, txFee},
  mode = ContractRpcMode.Call
) {
  return strip({
    from,
    codeHash: '0x02',
    amount: stake,
    maxFee:
      mode === ContractRpcMode.Call ? contractMaxFee(gasCost, txFee) : null,
    args: buildDynamicArgs([
      {
        value: `0x${objectToHex({
          title,
          desc,
          options: stripOptions(options),
          adCid,
        })}`,
      },
      {
        value: dayjs(shouldStartImmediately ? Date.now() : startDate).unix(),
        format: 'uint64',
      },
      {value: votingDuration, format: 'uint64'},
      {value: publicVotingDuration, format: 'uint64'},
      {value: winnerThreshold, format: 'byte'},
      {value: quorum, format: 'byte'},
      {value: committeeSize, format: 'uint64'},
      {
        value: isFreeVoting ? 0 : votingMinPayment,
        format: 'dna',
      },
      {value: ownerFee, format: 'byte'},
      {value: rewardsFund, format: 'dna'},
      {value: isCustomOwnerAddress ? ownerAddress : null},
    ]),
  })
}

export function buildDynamicArgs(args = []) {
  return args
    .map(({format = 'hex', value}, index) => ({
      index,
      format,
      value: typeof value !== 'string' ? value?.toString() ?? null : value,
    }))
    .filter(({value = null}) => value !== null)
}

export function contractMaxFee(gasCost, txFee) {
  return Math.ceil((Number(gasCost) + Number(txFee)) * 1.1)
}
