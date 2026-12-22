// idena.social (https://idena.social), read from the node: posts are makePost calls of its contracts, whose JSON
// argument holds the text, and tips are sendTip (and, in v1 and v5, sendTipFromBalance) calls. The rules follow
// idena.social-ui (getNewPosterAndPost in src/logic/asyncUtils.ts, PostComponent.tsx) and the phone app
// (Social.kt); each contract version's calls are read in its own format (versions.js).

import {LIKE, MAX_INLINE_MEDIA, MAX_POST_MEDIA} from './contract'
import {parseMessageCall, publicKeyHex} from './messages'
import {v17Activity} from './v17'

const textDecoder = new TextDecoder()

function hexToText(hex) {
  const clean = String(hex || '').replace(/^0x/, '')
  const bytes = new Uint8Array(clean.length / 2)
  for (let i = 0; i < bytes.length; i += 1)
    bytes[i] = parseInt(clean.substr(i * 2, 2), 16)
  return textDecoder.decode(bytes)
}

function parseObject(hex) {
  try {
    const value = JSON.parse(hexToText(hex))
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value
      : null
  } catch {
    return null
  }
}

const text = (value) => (typeof value === 'string' ? value : '')

const CID = /^[A-Za-z0-9]{10,128}$/

/** The IPFS content id of an "ipfs://<cid>" reference, or null when it is not one of plain letters and digits. */
export function ipfsCid(ref) {
  if (typeof ref !== 'string' || !ref.startsWith('ipfs://')) return null
  const cid = ref.slice('ipfs://'.length)
  return CID.test(cid) ? cid : null
}

/**
 * The post a v1 or v5 reply answers: the web app first wrote the id as hex, the 16 bytes of a little-endian u128
 * ("0x2e00…" for 46), later as a decimal. Its media fields were never used then.
 */
function olderReplyTo(value) {
  if (!/^0x[0-9a-fA-F]+$/.test(value)) return value
  const hex = value.slice(2)
  let id = 0
  // Ids stay far below 2^53: the upper bytes are zero.
  for (let i = Math.min(hex.length, 12) - 2; i >= 0; i -= 2)
    id = id * 256 + parseInt(hex.substr(i, 2).padEnd(2, '0'), 16)
  return String(id)
}

/**
 * The post of a makePost call (bcn_contractCalls): its first argument is the JSON idena.social sends (message,
 * replyToPostId, channelId, media, mediaType). Null when it is not such JSON. `version` (versions.js) tells the
 * format; a post of an older version keeps its name.
 */
export function parsePost(
  {hash, height, timestamp, index, from, args},
  version = null
) {
  const arg = parseObject(args?.[0])
  if (!arg) return null
  const older = version?.format === 'v1'
  // v1 and v5 refuse a post without a message: such a call has no id.
  if (older && !text(arg.message)) return null
  const {media, mediaType} = arg
  const hasMedia =
    !older &&
    Array.isArray(media) &&
    media.length > 0 &&
    Array.isArray(mediaType) &&
    mediaType.length > 0
  // A media without its type is left out, as the website does; at most MAX_POST_MEDIA are read (mediaCount: all).
  const count = hasMedia ? Math.min(media.length, mediaType.length) : 0
  const items = hasMedia
    ? media.slice(0, Math.min(count, MAX_POST_MEDIA)).map((item, i) => {
        const address = text(item)
        return {
          media:
            address.startsWith('ipfs://') || address.length <= MAX_INLINE_MEDIA
              ? address
              : '',
          mediaType: text(mediaType[i]),
          ...(ipfsCid(arg.mediaCover?.[i]) ? {cover: arg.mediaCover[i]} : {}),
        }
      })
    : []
  const replyTo = text(arg.replyToPostId)
  return {
    ...(version?.prefix ? {version: version.name} : {}),
    hash,
    height,
    time: timestamp,
    index,
    author: String(from).toLowerCase(),
    message: text(arg.message),
    replyTo: older ? olderReplyTo(replyTo) : replyTo,
    channel: text(arg.channelId),
    hasMedia,
    media: items[0]?.media ?? '',
    mediaType: items[0]?.mediaType ?? '',
    // A video's still (contract.js, makePostArgument), for the lists.
    ...(items[0]?.cover ? {cover: items[0].cover} : {}),
    // The media after the first (B-311), in order; a build before it reads the first alone.
    ...(items.length > 1 ? {more: items.slice(1)} : {}),
    ...(count > MAX_POST_MEDIA ? {mediaCount: count} : {}),
  }
}

/** iDNA as a decimal text from its smallest unit (10^-18 iDNA) as plain digits, or null. */
function atomicToIdna(digits) {
  if (!/^[0-9]{1,40}$/.test(digits)) return null
  const padded = digits.padStart(19, '0')
  const whole = padded.slice(0, -18).replace(/^0+(?=.)/, '')
  const fraction = padded.slice(-18).replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole
}

/**
 * The tip of a sendTip call; the call sends `amount` iDNA. Since v11 its argument is {"postId", "tipAmount"}, the
 * tip in whole iDNA. Before, the tip was all that was sent (`sent`): v9 and v10 take {"postId"}, v1 and v5 the post
 * id as plain text. A sendTipFromBalance call of v1 or v5 (`fromBalance`) takes {"postId", "tipAmount"} in the
 * version's `balanceTips` unit; its tipAmount is kept in iDNA.
 */
export function parseTip(
  {hash, height, timestamp, index, from, amount, method, args},
  version = null
) {
  let postId
  let tipAmount = ''
  const fromBalance = method === 'sendTipFromBalance'
  if (fromBalance) {
    const arg = parseObject(args?.[0])
    if (!arg || !version?.balanceTips) return null
    postId = text(arg.postId)
    tipAmount =
      version.balanceTips === 'atomic'
        ? atomicToIdna(text(arg.tipAmount))
        : text(arg.tipAmount)
    if (tipAmount === null) return null
  } else if (version?.format === 'v1') {
    postId = hexToText(args?.[0]).trim()
    if (!/^[0-9]+$/.test(postId)) return null
  } else {
    const arg = parseObject(args?.[0])
    if (!arg) return null
    postId = text(arg.postId)
    tipAmount = text(arg.tipAmount)
  }
  const sent =
    !fromBalance && (version?.format === 'v1' || version?.format === 'v9')
  return {
    ...(version?.prefix ? {version: version.name} : {}),
    hash,
    height,
    time: timestamp,
    index,
    from: String(from).toLowerCase(),
    postId,
    tipAmount,
    amount: String(amount ?? ''),
    ...(sent ? {sent: true} : {}),
    ...(fromBalance ? {fromBalance: true} : {}),
  }
}

/**
 * The posts, tips and private messages among contract calls (bcn_contractCalls) of a contract `version` (messages:
 * the current contract and v12; contract v7's in v17.js), and the senders' public keys (`keys`, by lowercase address, from the node's
 * senderPubKey). A call the node marks as refused by the contract (`success` false) is left out: it has no post id
 * and moved no coins; its key still counts (it signed it). A node without that mark lists them all.
 */
export function callsToActivity(calls, version = null) {
  if (version?.format === 'v17') {
    const callerKeys = {}
    for (const call of calls) {
      const key = publicKeyHex(call.senderPubKey)
      if (key) callerKeys[String(call.from).toLowerCase()] = key
    }
    return {...v17Activity(calls, version.address), keys: callerKeys}
  }
  const posts = []
  const tips = []
  const messages = []
  const keys = {}
  for (const call of calls) {
    const key = publicKeyHex(call.senderPubKey)
    if (key) keys[String(call.from).toLowerCase()] = key
    // eslint-disable-next-line no-continue
    if (call.success === false) continue
    if (call.method === 'makePost') {
      const post = parsePost(call, version)
      if (post) posts.push(post)
    } else if (
      call.method === 'sendTip' ||
      call.method === 'sendTipFromBalance'
    ) {
      const tip = parseTip(call, version)
      if (tip) tips.push(tip)
    } else if (
      call.method === 'sendMessage' &&
      (!version?.prefix || version.name === 'v12')
    ) {
      const message = parseMessageCall(call)
      if (message) messages.push(message)
    }
  }
  return {posts, tips, messages, keys}
}

export const isLike = ({message, replyTo}) => message === LIKE && replyTo !== ''

// The digits the contract reads from a sendTip tipAmount: those before the first non-digit.
const LEADING_IDNA = /^[0-9]{1,15}(?![0-9])/

/** Whether the whole number `a` is at least `b` (both plain digit strings, any length). */
function atLeast(a, b) {
  const x = a.replace(/^0+(?=.)/, '')
  const y = b.replace(/^0+(?=.)/, '')
  return x.length !== y.length ? x.length > y.length : x >= y
}

/**
 * The tip in iDNA when the contract accepts it (sendTip): it reads tipAmount up to its first non-digit ("6.9"
 * pays 6, "0.5" pays 0), a whole number of at least 1 and no more than was sent; null otherwise (such a call
 * fails); what was sent beyond the tip stays in the contract. Before v11 (`sent`) the tip is what was sent, if
 * anything; from the tips balance (`fromBalance`), its tipAmount, if anything (the balance it needs is not known
 * here). A contract v7 tip (`atomic`) is the amount its event gives.
 */
export function validTipAmount({tipAmount, amount, sent, fromBalance, atomic}) {
  // Contract v7 (v17.js): the tip as its event gives it, in iDNA with decimals; the contract checked it.
  if (atomic) {
    const value = Number(tipAmount)
    return Number.isFinite(value) && value > 0 ? value : null
  }
  if (sent || fromBalance) {
    const value = Number(fromBalance ? tipAmount : amount)
    return Number.isFinite(value) && value > 0 ? value : null
  }
  const leading = LEADING_IDNA.exec(String(tipAmount))
  if (!leading || Number(leading[0]) <= 0) return null
  const paid = /^([0-9]+)(?:\.[0-9]+)?$/.exec(String(amount))
  // The sent amount covers a whole tip exactly when its whole part does.
  return paid && atLeast(paid[1], leading[0]) ? Number(leading[0]) : null
}

/**
 * The continuation token of a contract_iterateMap page, or null after the last page, where the node returns "0x"
 * (an empty token, which would start over from the first page).
 */
export const nextPageToken = (token) =>
  typeof token === 'string' && token !== '' && token !== '0x' ? token : null

/**
 * The authors of the posts from the contract map "p:" (contract_iterateMap with hex keys and values): the key is
 * the post id as a little-endian u128, the value the author's address as text.
 */
export function postAuthors(items) {
  const authors = {}
  for (const {key, value} of items || []) {
    const bytes = String(key).replace(/^0x/, '').slice(0, 16)
    let id = 0
    // Ids stay far below 2^53: the upper bytes are zero.
    for (let i = bytes.length - 2; i >= 0; i -= 2)
      id = id * 256 + parseInt(bytes.substr(i, 2), 16)
    authors[id] = hexToText(value).toLowerCase()
  }
  return authors
}
