import {getRpcParams} from '../../shared/api/api-client'
import {callsToActivity, nextPageToken, postAuthors} from './calls'
import {CURRENT_VERSION, versionAt} from './versions'

/** The node drops a request after a minute (its HTTP write timeout): the app gives up a little later. */
const RPC_TIMEOUT = 70 * 1000

/**
 * The blocks one call of bcn_contractCalls reads: the node reads 8 bodies at once, each up to 30 s when it
 * fetches it from its peers, so one round stays within the node's minute.
 */
export const BLOCKS_PER_CALL = 8

/**
 * The blocks one bcn_blocksWithAddress call checks: the node reads each block's header, thousands a second
 * from flash storage but about a hundred from a cold hard disk. It starts small, doubles while calls are quick
 * and halves when they are slow or fail.
 */
export const FIRST_BATCH = 2000
export const MIN_BATCH = 250
export const MAX_BATCH = 10000
const QUICK_SECONDS = 10
const SLOW_SECONDS = 30

/** A node RPC call with a timeout; throws the node's error message. */
export async function socialRpc(method, params = [], timeout = RPC_TIMEOUT) {
  const {url, key} = getRpcParams()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {Accept: 'application/json', 'Content-Type': 'application/json'},
      body: JSON.stringify({method, params, id: 1, key}),
      signal: controller.signal,
    })
    const {result, error} = await response.json()
    if (error) throw new Error(error.message)
    return result
  } catch (error) {
    if (!controller.signal.aborted) throw error
    const timedOut = new Error(
      `${method}: no answer within ${timeout / 1000} s`
    )
    timedOut.timeout = true
    throw timedOut
  } finally {
    clearTimeout(timer)
  }
}

/** Whether an RPC error says that the node lacks the method (an older or official node). */
export const isMissingMethod = (error) =>
  /does not exist|not available/i.test(String(error?.message))

/**
 * Whether `error` means that the node lacks the method for good: a node that starts answers "does not exist" to
 * every method at first, so it lacks one only when it answers another (dna_version).
 */
export async function lacksMethod(error, call = socialRpc) {
  if (!isMissingMethod(error)) return false
  try {
    await call('dna_version')
    return true
  } catch {
    return false
  }
}

/**
 * Several calls of one node RPC method in one request (a JSON-RPC batch), one params list each: their results in
 * the same order. Throws when one of them failed.
 */
export async function socialRpcBatch(
  method,
  paramsList,
  timeout = RPC_TIMEOUT
) {
  const answers = await socialRpcSettled(method, paramsList, timeout)
  // A call that failed fails them all: what it asked is asked again later, never taken for "nothing".
  const failed = answers.find((answer) => answer.error)
  if (failed) throw failed.error
  return answers.map((answer) => answer.result)
}

/** The largest batch one request carries: a longer list goes in several requests, one after the other. */
const SETTLED_BATCH = 200

/**
 * Several calls of one node RPC method (JSON-RPC batches), one params list each: for each, in the same order,
 * {result} or {error} (an Error with the node's message). Throws only when a request itself fails.
 */
export async function socialRpcSettled(
  method,
  paramsList,
  timeout = RPC_TIMEOUT
) {
  const answers = []
  for (let i = 0; i < paramsList.length; i += SETTLED_BATCH)
    // eslint-disable-next-line no-await-in-loop
    answers.push(
      ...(await rpcBatchRequest(
        method,
        paramsList.slice(i, i + SETTLED_BATCH),
        timeout
      ))
    )
  return answers
}

async function rpcBatchRequest(method, paramsList, timeout) {
  if (paramsList.length === 0) return []
  const {url, key} = getRpcParams()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {Accept: 'application/json', 'Content-Type': 'application/json'},
      body: JSON.stringify(
        paramsList.map((params, id) => ({
          jsonrpc: '2.0',
          id,
          method,
          params,
          key,
        }))
      ),
      signal: controller.signal,
    })
    const answers = await response.json()
    if (!Array.isArray(answers))
      throw new Error(
        answers?.error?.message || `${method}: not a batch answer`
      )
    const byId = new Map(answers.map((answer) => [answer.id, answer]))
    return paramsList.map((_, id) => {
      const answer = byId.get(id)
      if (!answer)
        return {error: new Error(`${method}: no answer in the batch`)}
      if (answer.error)
        return {error: new Error(answer.error.message || `${method}: failed`)}
      return {result: answer.result ?? null}
    })
  } catch (error) {
    if (!controller.signal.aborted) throw error
    const timedOut = new Error(
      `${method}: no answer within ${timeout / 1000} s`
    )
    timedOut.timeout = true
    throw timedOut
  } finally {
    clearTimeout(timer)
  }
}

/**
 * The private messages through the node's key, which never leaves it (idena-go's social namespace): `decrypt`
 * tries a list of message calls ({indexes, message} or null each), `encrypt` gives the parts of a plain message for
 * the node's account then each public key (hex), `identityKey` an address's identity key (dna_identity, "" when
 * none), `keysAt` the callers' keys of one block's contract calls.
 */
export function nodeMessages(call = socialRpc, batch = socialRpcBatch) {
  return {
    decrypt: (calls) =>
      batch(
        'social_decrypt',
        calls.map(({parts}) => [{parts}])
      ),

    // Contract v7's messages (messages-v17.js): each one's message key, opened with the node's key.
    messageKey: (calls) =>
      batch(
        'social_messageKey',
        calls.map(({content}) => [{content}])
      ),

    encrypt: (publicKeys, message) =>
      call(
        'social_encrypt',
        [{publicKeys: publicKeys.map((key) => `0x${key}`), message}],
        30 * 1000
      ),

    identityKey: async (address) =>
      String((await call('dna_identity', [address]))?.pubkey ?? ''),

    keysAt: async (height) =>
      callsToActivity(
        (await call('bcn_contractCalls', [
          {
            contract: (versionAt(height) || CURRENT_VERSION).address,
            heights: [height],
          },
        ])) || []
      ).keys,
  }
}

/** The bcn_contractCalls option that asks for the events: contract v7's calls are read from them (v17.js). */
const withEvents = (version) => (version.format === 'v17' ? {events: true} : {})

/**
 * idena.social through the app's node: bcn_blocksWithAddress picks the blocks with a call of a contract version
 * (versions.js; the current one by default) from their headers, bcn_contractCalls reads those calls (sender,
 * method, argument) from the bodies. `call` makes an RPC call; `now` gives the time in ms.
 */
export function nodeSocialSource(call = socialRpc, now = () => Date.now()) {
  let batch = FIRST_BATCH
  return {
    batchSize: () => batch,

    head: async () => (await call('bcn_lastBlock')).height,

    async calls(from, to, version = CURRENT_VERSION) {
      const started = now()
      let heights
      try {
        heights = await call('bcn_blocksWithAddress', [
          {address: version.address, from, to},
        ])
      } catch (error) {
        if (!isMissingMethod(error))
          batch = Math.max(Math.floor(batch / 2), MIN_BATCH)
        throw error
      }
      const seconds = (now() - started) / 1000
      if (seconds < QUICK_SECONDS) batch = Math.min(batch * 2, MAX_BATCH)
      else if (seconds > SLOW_SECONDS)
        batch = Math.max(Math.floor(batch / 2), MIN_BATCH)

      const found = []
      for (let i = 0; i < (heights || []).length; i += BLOCKS_PER_CALL) {
        // eslint-disable-next-line no-await-in-loop
        const calls = await call('bcn_contractCalls', [
          {
            contract: version.address,
            heights: heights.slice(i, i + BLOCKS_PER_CALL),
            ...withEvents(version),
          },
        ])
        found.push(...(calls || []))
      }
      return callsToActivity(found, version)
    },

    // The calls of a few blocks (at most BLOCKS_PER_CALL) of one contract version, in one read: the batch size stays.
    async callsAt(heights, version = CURRENT_VERSION) {
      const calls = await call('bcn_contractCalls', [
        {contract: version.address, heights, ...withEvents(version)},
      ])
      return callsToActivity(calls || [], version)
    },

    async authors(version = CURRENT_VERSION) {
      // Contract v7's posts carry their ids in their events: its "p:" map is not read.
      if (version.format === 'v17') return {}
      const authors = {}
      const seen = new Set()
      let token = null
      do {
        // eslint-disable-next-line no-await-in-loop
        const page = await call('contract_iterateMap', [
          version.address,
          'p:',
          token,
          'hex',
          'hex',
          100,
        ])
        Object.assign(authors, postAuthors(page?.items))
        token = nextPageToken(page?.continuationToken)
        // A token seen before would start the same pages again.
        if (token !== null && seen.has(token))
          throw new Error('contract_iterateMap repeats its pages')
        if (token !== null) seen.add(token)
      } while (token !== null)
      return authors
    },
  }
}
