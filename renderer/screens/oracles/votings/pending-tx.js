// The transaction sent last for each voting, kept on this computer until a block holds it: after a restart the app
// waits for it again, and does not offer, or send, the same one twice.
import {callRpc, HASH_IN_MEMPOOL} from '../../../shared/utils/utils'
import {requestDb, subDb} from '../../../shared/utils/db'
import {withNodeTimeout} from './machine-helpers'

const pendingDb = () =>
  subDb(requestDb(), 'pendingVotingTxs', {valueEncoding: 'json'})

/**
 * `status` is what the transaction does: VotingStatus.Starting, Prolonging... Never throws: the transaction is sent
 * already, and an error here would read as a failed one.
 */
export async function savePendingTx(contract, {txHash, status}) {
  try {
    await pendingDb().put(contract.toLowerCase(), {txHash, status})
  } catch (error) {
    console.error('The pending transaction could not be kept', error)
  }
}

/**
 * The voting's transaction still waiting for a block, {txHash, status}, or null. With `orMined`, also the one a block
 * has held since the app last looked, told once: what is on screen can be older than that block. Not one the contract
 * refused there: it did nothing, and is to be sent again.
 */
export async function findPendingTx(contract, {orMined = false} = {}) {
  const db = pendingDb()
  const key = contract.toLowerCase()

  let pending
  try {
    pending = await db.get(key)
  } catch (error) {
    if (error.notFound) return null
    throw error
  }

  let tx
  let receipt
  try {
    tx = await withNodeTimeout(callRpc('bcn_transaction', pending.txHash))
    if (tx && orMined && tx.blockHash !== HASH_IN_MEMPOOL)
      receipt = await withNodeTimeout(callRpc('bcn_txReceipt', pending.txHash))
  } catch {
    // The node does not say: better wait for it than send it twice.
    return pending
  }
  if (tx?.blockHash === HASH_IN_MEMPOOL) return pending

  await db.del(key)
  return tx && orMined && receipt?.success !== false ? pending : null
}

/** The `voting` as the node gives it, or in the middle of its pending transaction (`isResumed`: sent earlier). */
export async function withPendingTx(voting) {
  const pending = await findPendingTx(voting.id)
  return pending
    ? {
        ...voting,
        ...pending,
        prevStatus: voting.status,
        miningStatus: 'mining',
        isResumed: true,
      }
    : {...voting, miningStatus: null, isResumed: false}
}
