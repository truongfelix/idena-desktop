/* global BigInt */
import {PostTarget, SocialCall} from '../../social/contract'
import {idKey} from '../../social/feed'
import {findPublicKey} from '../../social/messages'
import {encodePrivateMessage} from '../../social/message-format'
import {ownPublicKey} from '../../social/own-key'
import {nodeMessages, socialRpc} from '../../social/node'
import {
  estimateCall,
  fromWei,
  prepareCall,
  prepareDraft,
  sendPrepared,
  toWei,
  waitForBlock,
} from '../../social/posting'
import {callHeightsOf} from '../../social/scan'

// The Social actions of an agent (B-239, B-240), with the Social screen's own code (posting.js, messages.js): the
// node's key signs each one, as for the person's own click. Each action is first prepared (its call and the most it
// may cost), then sent; the To approve item keeps what it acts on (`target`) and its text (`body`), so an approved
// one is prepared again from them.

const MINED_WITHIN_MS = 10 * 60 * 1000

/** The most a prepared call may cost, in iDNA: its max fee, its files' fees twice, and the amount it sends. */
export function mostCost(pending) {
  const files = pending.files.reduce(
    (sum, file) => sum + file.fee * BigInt(2),
    BigInt(0)
  )
  const most = pending.fee.maxFee + files + toWei(pending.socialCall.amount)
  return Number(fromWei(most, 6, true))
}

/**
 * The public key of each of `others` (lowercase), from what the Social scan knows (`social`: its cache and the
 * shared message codes) or the node; throws for one that has none (it never signed anything).
 */
export async function publicKeysOf(others, social, node = nodeMessages()) {
  const keys = []
  for (const address of others) {
    // eslint-disable-next-line no-await-in-loop
    const key = await findPublicKey(address, {
      identityKey: node.identityKey,
      scannedKeys: social.cache?.keys || {},
      callHeights: social.cache ? callHeightsOf(social.cache, address) : [],
      keysAt: node.keysAt,
      sharedKeys: social.chatStore?.sharedKeys || {},
    })
    if (!key) throw new Error(`no message key for ${address}`)
    keys.push(key)
  }
  return keys
}

/** The node of the post, reply or comment `postId` in `feed`, or null when the feed does not hold it. */
function nodeOfPost(feed, postId) {
  const key = idKey(postId)
  const stack = [...feed]
  while (stack.length > 0) {
    const node = stack.pop()
    if (idKey(node.id) === key) return node
    stack.push(...(node.replies || []))
  }
  return null
}

/**
 * One action prepared: `item` is {action, body, target, amount} as To approve keeps it. Returns the pending call
 * (posting.js) to send. Throws the reason it cannot be done (the contract's, the node's, a missing key).
 */
export async function prepareSocialAction(
  item,
  social,
  {call = socialRpc, node} = {}
) {
  const {action, body, target, amount} = item
  // An action kept in To approve names a post by its number: the post with that number now must still be the one it
  // was proposed on (the contract changed on 2026-12-12 and its numbers start again), and not deleted since. A post
  // the feed does not hold (still loading, scan off) is left to the contract, as before.
  const shown =
    (action === 'like' || action === 'tip' || action === 'reply') &&
    target?.author
      ? nodeOfPost(social?.feed || [], target.postId)
      : null
  if (shown && shown.call?.author !== target.author)
    throw new Error('the post is no longer the one proposed')
  if (shown?.call?.deleted) throw new Error('the post was deleted')
  switch (action) {
    case 'post':
      return prepareDraft(call, {text: body, target: PostTarget.newPost()})
    case 'reply':
      if (!target?.postTarget) throw new Error('nothing to answer')
      return prepareDraft(call, {text: body, target: target.postTarget})
    case 'like':
      // Contract v7: a like is its own call on the post id, no longer a "❤️" reply.
      if (!(typeof target?.postId === 'number'))
        throw new Error('nothing to like')
      return prepareCall(call, SocialCall.like(target.postId))
    case 'tip':
      if (!(typeof target?.postId === 'number')) throw new Error('no post')
      if (!(Number.isInteger(amount) && amount >= 1))
        throw new Error('no amount')
      return prepareCall(call, SocialCall.tip(target.postId, amount))
    case 'message': {
      const others = Array.isArray(target?.others) ? target.others : []
      if (others.length !== 1) throw new Error('no one to write to')
      const from = String(await call('dna_getCoinbaseAddr')).toLowerCase()
      if (others[0] === from) throw new Error('its own account')
      const messages = node || nodeMessages(call)
      const keys = await publicKeysOf(others, social, messages)
      // Contract v7: a private message in the website's format (message-format.js), the account's entry first.
      const ownKey = await ownPublicKey(from, call)
      if (!ownKey) throw new Error('the node did not give the account key')
      const content = await encodePrivateMessage(
        'private',
        [
          {address: from, pubkey: ownKey},
          ...others.map((address, i) => ({address, pubkey: keys[i]})),
        ],
        {text: body}
      )
      const socialCall = SocialCall.message(content)
      const fee = await estimateCall(call, from, socialCall)
      return {from, socialCall, fee, files: []}
    }
    default:
      throw new Error(`no Social action ${action}`)
  }
}

/**
 * Sends a prepared action and waits for its block: a line for the Activity. Throws when it was refused (`sent`:
 * false, nothing spent) or not in a block in time (`sent`: true, it may still be).
 */
export async function sendSocialAction(
  pending,
  {call = socialRpc, pause, now = Date.now} = {}
) {
  const hash = await sendPrepared(call, pending)
  const sentError = (message) => Object.assign(new Error(message), {sent: true})
  const until = now() + MINED_WITHIN_MS
  const mined = await waitForBlock(call, hash, {
    pause:
      pause ||
      ((ms) =>
        new Promise((resolve) => {
          setTimeout(resolve, ms)
        })),
    isStopped: () => now() > until,
  })
  if (mined.result === 'dropped') throw new Error('the node dropped it')
  if (mined.result !== 'mined')
    throw Object.assign(sentError(`not in a block yet (${hash})`), {
      unconfirmed: true,
    })
  if (mined.error) throw sentError(mined.error)
  return `block ${mined.height}`
}

/** The executors of To approve for the Social actions (pending-api.js), over the Social state `getSocial()`. */
export function socialExecutors(getSocial, deps = {}) {
  const run = async (item) =>
    sendSocialAction(await prepareSocialAction(item, getSocial(), deps), deps)
  return {post: run, reply: run, like: run, tip: run, message: run}
}
