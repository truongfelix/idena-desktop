/* global BigInt */
// idena.social contract v7, the one website v17 brought (idena.social 6a03e92, deployed at block 11,692,747; our
// apps name a contract by the website version that brought it: "v17"). Its events hold ids only: the post id, what it
// answers and its channel come from the makePost event, its text and media from the call's argument; likes, unlikes
// and deletions are events of their own; tips are in base units (10^-18 iDNA); messages are raw bytes in the call's
// second argument (messageFormat.js). The rules follow idena.social-ui v17 (src/logic/contract.ts, contractScan.ts) and
// workspace notes/social-v7-mod-v3.md.

import {parsePost} from './calls'

const textDecoder = new TextDecoder('utf-8', {fatal: true})

/** The bytes of a 0x hex text, or null. */
export function hexBytes(hex) {
  const clean = String(hex ?? '').replace(/^0x/i, '')
  if (clean.length % 2 !== 0 || /[^0-9a-fA-F]/.test(clean)) return null
  const bytes = new Uint8Array(clean.length / 2)
  for (let i = 0; i < bytes.length; i += 1)
    bytes[i] = parseInt(clean.substr(i * 2, 2), 16)
  return bytes
}

const toHex = (bytes) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

/** An event's 20-byte address as lowercase 0x hex, or null. */
export function readAddress(hex) {
  const bytes = hexBytes(hex)
  return bytes && bytes.length === 20 ? `0x${toHex(bytes)}` : null
}

/** An event's 16-byte little-endian id as a number, or null (0, or above 2^53). */
export function readId(hex) {
  const bytes = hexBytes(hex)
  if (!bytes || bytes.length !== 16) return null
  let id = 0n
  for (let i = 15; i >= 0; i -= 1) id = id * 256n + BigInt(bytes[i])
  return id > 0n && id <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(id) : null
}

/** An event's UTF-8 text, '' for no bytes, or null when it is no UTF-8. */
export function readText(hex) {
  const bytes = hexBytes(hex)
  if (!bytes) return null
  try {
    return textDecoder.decode(bytes)
  } catch {
    return null
  }
}

/** An event's big-endian amount in base units (10^-18 iDNA) as iDNA in decimal text, or null. */
export function readIdna(hex) {
  const bytes = hexBytes(hex)
  if (!bytes || bytes.length > 32) return null
  let units = 0n
  for (const byte of bytes) units = units * 256n + BigInt(byte)
  const digits = units.toString().padStart(19, '0')
  const whole = digits.slice(0, -18).replace(/^0+(?=.)/, '')
  const fraction = digits.slice(-18).replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole
}

/** A referenced post id of a makePost event: '' for none, else the id's decimal text; null when malformed. */
const readReference = (hex) => {
  const value = readText(hex)
  if (value === '' || value === null) return value
  return /^[1-9][0-9]{0,15}$/.test(value) ? value : null
}

/** The largest message content kept (bytes): a larger one is left out. */
export const MAX_MESSAGE_CONTENT = 256 * 1024

/**
 * The activity of contract v7 calls (bcn_contractCalls asked with `events: true`), each from the contract's own events
 * of an accepted call: posts (with their `id`), tips, likes and unlikes, deletions and messages (their content as hex,
 * opened later), with `eventIndex` for the order inside a call. A call without its events list comes from a node that
 * does not return them: that throws, never read as "nothing".
 */
export function v17Activity(calls, contract) {
  const posts = []
  const tips = []
  const likes = []
  const deletes = []
  const messages = []
  const own = String(contract).toLowerCase()
  for (const call of calls) {
    if (!Array.isArray(call.events))
      throw new Error('The node does not return the events of contract calls')
    // eslint-disable-next-line no-continue
    if (call.success === false) continue
    const from = String(call.from).toLowerCase()
    const at = {
      hash: call.hash,
      height: call.height,
      time: call.timestamp,
      index: call.index,
    }
    call.events.forEach((event, eventIndex) => {
      if (String(event.contract ?? own).toLowerCase() !== own) return
      const a = event.args || []
      // The event's caller is the call's sender: a direct call (the contract refuses the others).
      const caller = readAddress(a[0])
      if (caller !== from) return
      switch (event.event) {
        case 'makePost': {
          const id = readId(a[1])
          const channel = readText(a[2])
          const replyTo = readReference(a[3])
          const post = parsePost(call)
          if (id === null || channel === null || replyTo === null || !post)
            return
          posts.push({...post, id, channel, replyTo, v17: true})
          break
        }
        case 'like':
        case 'unlike': {
          const postId = readId(a[1])
          if (postId !== null)
            likes.push({
              ...at,
              eventIndex,
              from,
              postId,
              like: event.event === 'like',
            })
          break
        }
        case 'deletePost': {
          const postId = readId(a[1])
          if (postId !== null) deletes.push({...at, eventIndex, from, postId})
          break
        }
        case 'sendTip': {
          const postId = readId(a[2])
          const tipAmount = readIdna(a[3])
          const amount = readIdna(a[4])
          if (postId !== null && tipAmount && amount)
            tips.push({
              ...at,
              from,
              postId: String(postId),
              tipAmount,
              amount,
              atomic: true,
            })
          break
        }
        case 'sendMessage':
        case 'sendPublicMessage': {
          const messageId = readId(a[1])
          const content = hexBytes(call.args?.[1])
          if (
            messageId !== null &&
            content &&
            content.length > 0 &&
            content.length <= MAX_MESSAGE_CONTENT
          )
            messages.push({
              ...at,
              from,
              messageId,
              public: event.event === 'sendPublicMessage',
              content: `0x${toHex(content)}`,
              v17: true,
            })
          break
        }
        default:
      }
    })
  }
  return {posts, tips, likes, deletes, messages}
}

const byEventOrder = (a, b) =>
  a.height - b.height || a.index - b.index || a.eventIndex - b.eventIndex

/**
 * The likes that count, by post id: each account's last like or unlike of a post (in chain order) when it is a like,
 * as {from, height, time, index, hash}.
 */
export function lastLikes(likes) {
  const last = new Map()
  for (const like of [...likes].sort(byEventOrder))
    last.set(`${like.postId}|${like.from}`, like)
  const byPost = new Map()
  for (const like of last.values()) {
    // eslint-disable-next-line no-continue
    if (!like.like) continue
    if (!byPost.has(like.postId)) byPost.set(like.postId, [])
    byPost.get(like.postId).push(like)
  }
  return byPost
}

/** The ids of the posts their own author deleted (the contract refuses anyone else; checked again here). */
export function deletedIds(deletes, posts) {
  const authors = new Map(posts.map((post) => [post.id, post.author]))
  return new Set(
    deletes
      .filter(({postId, from}) => authors.get(postId) === from)
      .map(({postId}) => postId)
  )
}
