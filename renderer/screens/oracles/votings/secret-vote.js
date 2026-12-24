// A vote is two transactions: its proof, with the deposit, then the secret vote, without which the first counts for
// nothing. The secret one is kept on this computer until the node has it: when the app is closed between the two, or
// the second one fails, the app sends it by itself.
import React from 'react'
import {
  areSameCaseInsensitive,
  callRpc,
  HASH_IN_MEMPOOL,
} from '../../../shared/utils/utils'
import {requestDb, subDb} from '../../../shared/utils/db'
import {VotingStatus} from '../../../shared/types'
import {createContractCaller, fetchVoting} from './contract-calls'
import {withNodeTimeout} from './machine-helpers'
import {eitherStatus} from './utils'

const RETRY_INTERVAL_MS = 60 * 1000

const KEY = 'unsent'

const votesDb = () => subDb(requestDb(), 'secretVotes', {valueEncoding: 'json'})

async function readVotes() {
  try {
    return await votesDb().get(KEY)
  } catch (error) {
    if (error.notFound) return {}
    throw error
  }
}

let lastChange = Promise.resolve()

// One change at a time: each writes the whole list. Rejects when it is not written.
function changeVotes(change) {
  const changed = lastChange.then(async () =>
    votesDb().put(KEY, change(await readVotes()))
  )
  lastChange = changed.catch(() => {})
  return changed
}

// Two accounts of this computer can vote in the same voting.
const voteKey = ({contractHash, from}) =>
  `${contractHash}-${from}`.toLowerCase()

// Found by what they are: the first ones kept were under their voting alone.
const without = (votes, vote) =>
  Object.fromEntries(
    Object.entries(votes).filter(([, one]) => voteKey(one) !== voteKey(vote))
  )

/**
 * Keeps what the secret vote needs: {contractHash, from, epoch, option, broadcastBlock, gasCost, txFee} and, once it
 * is sent, the `proofHash`. Rejects when it is not kept: nothing is to be paid then.
 */
export const keepSecretVote = (vote) =>
  changeVotes((votes) => ({...without(votes, vote), [voteKey(vote)]: vote}))

const forgetSecretVote = (vote) =>
  changeVotes((votes) => without(votes, vote)).catch((error) => {
    console.error('The secret vote could not be forgotten', error)
  })

export const voteSalt = ({contractHash, epoch}) =>
  callRpc('dna_sign', `salt-${contractHash}-${epoch}`)

const sending = new Map()

/** Sends the secret vote, once also when asked twice at the same time, and forgets it. */
export function sendSecretVote(vote) {
  const key = voteKey(vote)
  if (!sending.has(key)) {
    const send = async () => {
      const salt = await voteSalt(vote)
      await createContractCaller(vote)(
        'sendVote',
        undefined,
        {value: vote.option.toString(), format: 'byte'},
        {value: salt}
      )
      await forgetSecretVote(vote)
    }
    sending.set(
      key,
      send().finally(() => sending.delete(key))
    )
  }
  return sending.get(key)
}

async function isInBlock(hash) {
  const tx = hash && (await withNodeTimeout(callRpc('bcn_transaction', hash)))
  return Boolean(tx) && tx.blockHash !== HASH_IN_MEMPOOL
}

/** Sends the secret votes of `address` that are still here and whose proof is in a block. */
export async function sendKeptSecretVotes(address) {
  const votes = Object.values(await readVotes()).filter(({from}) =>
    areSameCaseInsensitive(from, address)
  )
  for (const vote of votes) {
    try {
      const {state: status} = await withNodeTimeout(
        fetchVoting({id: vote.contractHash, address})
      )
      if (
        eitherStatus(VotingStatus.Archived, VotingStatus.Terminated)({status})
      ) {
        await forgetSecretVote(vote)
      } else if (
        // The node says "Voted" once it has the proof, until the counting.
        eitherStatus(VotingStatus.Voted)({status}) ||
        (await isInBlock(vote.proofHash))
      ) {
        await sendSecretVote(vote)
      }
    } catch (error) {
      console.error('The secret vote is not sent yet', error)
    }
  }
}

/** Sends the secret votes left behind, at the start of the app and then every minute. */
export function useKeptSecretVotes(address) {
  React.useEffect(() => {
    if (!address) return
    const send = () => sendKeptSecretVotes(address).catch(console.error)
    send()
    const intervalId = setInterval(send, RETRY_INTERVAL_MS)
    return () => clearInterval(intervalId)
  }, [address])
}
