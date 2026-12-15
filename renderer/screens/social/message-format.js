// The messages of contract v7 (v17.js) in the website's format, byte for byte: idena.social-ui v17
// src/logic/messageFormat.ts, version byte 1 (workspace notes/social-v7-mod-v3.md, section 4). The contract never reads
// a message: the second argument of sendMessage / sendPublicMessage is these bytes.
//
// Public: [1][0][the body as UTF-8 JSON, participants included].
// Private ([1][1], recipients hidden by 2-byte view tags) and clear ([1][2], their addresses in the header):
//   [1][kind][throwaway public key, 33][count, 1][clear: count x address, 20]
//   count x ([private: view tag, 2][wrapped message key, 48])[key commitment, 32][nonce, 12][AES-256-GCM body]
// Each entry's wrapping key and view tag are HKDF-SHA256 (no salt) of the ECDH secret (the 33-byte compressed point)
// between the throwaway key and the participant's compressed key. The app encrypts (it needs only public keys); the
// node opens the message key with the account's key (social_messageKey), which never leaves it.

import {secp256k1} from '@noble/curves/secp256k1.js'

export const MESSAGE_FORMAT_VERSION = 1
export const KIND_BYTES = {public: 0, private: 1, clear: 2}
export const MAX_PRIVATE_PARTICIPANTS = 100
export const MAX_PUBLIC_PARTICIPANTS = 20

const PUBLIC_KEY_BYTES = 33
const ADDRESS_BYTES = 20
const VIEW_TAG_BYTES = 2
const MESSAGE_KEY_BYTES = 32
const WRAPPED_KEY_BYTES = MESSAGE_KEY_BYTES + 16
const COMMITMENT_BYTES = 32
const NONCE_BYTES = 12
const WRAP_NONCE = new Uint8Array(NONCE_BYTES)

const encoder = new TextEncoder()
const label = (name) =>
  encoder.encode(`idena.social message v${MESSAGE_FORMAT_VERSION} ${name}`)

export const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, part) => n + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

const equal = (a, b) =>
  a.length === b.length && a.every((byte, i) => byte === b[i])

const ADDRESS = /^0x[0-9a-f]{40}$/
const isAddress = (value) => typeof value === 'string' && ADDRESS.test(value)

export const hexToBytes = (hex) => {
  const clean = String(hex ?? '').replace(/^0x/i, '')
  if (clean.length % 2 !== 0 || /[^0-9a-fA-F]/.test(clean)) return null
  return Uint8Array.from({length: clean.length / 2}, (_, i) =>
    parseInt(clean.substr(i * 2, 2), 16)
  )
}

export const bytesToHex = (bytes) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

const addressBytes = (address) => {
  if (!isAddress(address))
    throw new Error(`not a lowercase address: ${address}`)
  return hexToBytes(address)
}

/** A public key as the node or the chain gives it (hex, usually uncompressed), compressed. */
export const compressPublicKey = (pubkey) =>
  secp256k1.Point.fromHex(String(pubkey).replace(/^0x/i, '')).toBytes(true)

const subtle = () => crypto.subtle

async function hkdf(secret, info, length) {
  const key = await subtle().importKey('raw', secret, 'HKDF', false, [
    'deriveBits',
  ])
  // No salt: HKDF then uses a hash-length string of zeros (RFC 5869), as noble's hkdf with `undefined`.
  const bits = await subtle().deriveBits(
    {name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info},
    key,
    length * 8
  )
  return new Uint8Array(bits)
}

const viewTag = (secret, throwawayKey, participantKey) =>
  hkdf(secret, concat(label('view tag'), throwawayKey, participantKey), 2)

const wrappingKey = (secret, throwawayKey, participantKey, index) =>
  hkdf(
    secret,
    concat(
      label('wrapping key'),
      throwawayKey,
      participantKey,
      Uint8Array.of(index)
    ),
    MESSAGE_KEY_BYTES
  )

export const commitmentOf = (messageKey) =>
  hkdf(messageKey, label('key commitment'), COMMITMENT_BYTES)

const contentKey = (messageKey) =>
  hkdf(messageKey, label('content key'), MESSAGE_KEY_BYTES)

async function aesGcm(mode, key, nonce, data, additionalData) {
  const cryptoKey = await subtle().importKey('raw', key, 'AES-GCM', false, [
    mode,
  ])
  const params = {
    name: 'AES-GCM',
    iv: nonce,
    ...(additionalData ? {additionalData} : {}),
  }
  return new Uint8Array(
    await (mode === 'encrypt'
      ? subtle().encrypt(params, cryptoKey, data)
      : subtle().decrypt(params, cryptoKey, data))
  )
}

const random = (length) => crypto.getRandomValues(new Uint8Array(length))

/** The kind a content says it is ('public', 'private', 'clear'), or null for no format this app reads. */
export function messageKind(content) {
  if (!content || content.length < 2 || content[0] !== MESSAGE_FORMAT_VERSION)
    return null
  return (
    Object.keys(KIND_BYTES).find((kind) => KIND_BYTES[kind] === content[1]) ??
    null
  )
}

/**
 * Participants: the sender first, then each other once; a message to oneself has the sender twice and no one
 * else.
 */
export function checkParticipants(participants, sender, max) {
  if (!Array.isArray(participants)) return false
  if (participants.length < 2 || participants.length > max) return false
  if (!participants.every(isAddress) || participants[0] !== sender) return false
  const toSelf = participants.length === 2 && participants[1] === sender
  return toSelf || new Set(participants).size === participants.length
}

const optionalText = (value) => value === undefined || typeof value === 'string'

/** The body's fields of the right types, text or media; null otherwise. */
function readBody(parsed, kind) {
  const {
    text,
    textPassword,
    replyToMessageId,
    media,
    mediaType,
    mediaPassword,
  } = parsed
  if (typeof text !== 'string') return null
  if (
    ![textPassword, replyToMessageId, media, mediaType, mediaPassword].every(
      optionalText
    )
  )
    return null
  if (kind === 'public' && (textPassword || mediaPassword)) return null
  if (replyToMessageId && !/^[1-9]\d{0,18}$/.test(replyToMessageId)) return null
  if ((media && !mediaType) || (!text && !media)) return null
  return {
    text,
    ...(textPassword ? {textPassword} : {}),
    ...(replyToMessageId ? {replyToMessageId} : {}),
    ...(media ? {media, mediaType} : {}),
    ...(media && mediaPassword ? {mediaPassword} : {}),
  }
}

/** The body's keys in the website's order, empty ones left out. */
const bodyFields = (body) => ({
  text: body.text,
  ...(body.textPassword ? {textPassword: body.textPassword} : {}),
  ...(body.replyToMessageId ? {replyToMessageId: body.replyToMessageId} : {}),
  ...(body.media ? {media: body.media, mediaType: body.mediaType} : {}),
  ...(body.media && body.mediaPassword
    ? {mediaPassword: body.mediaPassword}
    : {}),
})

function parseObject(bytes) {
  try {
    const value = JSON.parse(
      new TextDecoder('utf-8', {fatal: true}).decode(bytes)
    )
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value
      : null
  } catch {
    return null
  }
}

/** A public message's content: participants (the sender first, 1 to 19 others), body. */
export function encodePublicMessage(participants, body) {
  if (
    !checkParticipants(participants, participants[0], MAX_PUBLIC_PARTICIPANTS)
  )
    throw new Error('a public message names 1 to 19 other accounts, each once')
  if (body.textPassword || body.mediaPassword)
    throw new Error('a public message is not encrypted')
  return concat(
    Uint8Array.of(MESSAGE_FORMAT_VERSION, KIND_BYTES.public),
    encoder.encode(JSON.stringify({participants, ...bodyFields(body)}))
  )
}

/** A public message sent by `sender` (lowercase): {kind, participants, body}, or null. */
export function decodePublicMessage(content, sender) {
  if (messageKind(content) !== 'public') return null
  const parsed = parseObject(content.subarray(2))
  if (
    !parsed ||
    !checkParticipants(parsed.participants, sender, MAX_PUBLIC_PARTICIPANTS)
  )
    return null
  const body = readBody(parsed, 'public')
  return body && {kind: 'public', participants: parsed.participants, body}
}

/**
 * A private ('private': recipients hidden, or 'clear': listed) message's content for `participants` ([{address,
 * pubkey}], the sender first, each with the public key their entry is wrapped for).
 */
export async function encodePrivateMessage(kind, participants, body) {
  const addresses = participants.map(({address}) => address)
  if (!checkParticipants(addresses, addresses[0], MAX_PRIVATE_PARTICIPANTS))
    throw new Error('a message has 1 to 99 recipients, each once')
  const messageKey = random(MESSAGE_KEY_BYTES)
  const nonce = random(NONCE_BYTES)
  const throwawaySecret = secp256k1.utils.randomSecretKey()
  const throwawayKey = secp256k1.getPublicKey(throwawaySecret, true)
  const entries = []
  for (let index = 0; index < participants.length; index += 1) {
    const participantKey = compressPublicKey(participants[index].pubkey)
    const secret = secp256k1.getSharedSecret(
      throwawaySecret,
      participantKey,
      true
    )
    // eslint-disable-next-line no-await-in-loop
    const wrapKey = await wrappingKey(
      secret,
      throwawayKey,
      participantKey,
      index
    )
    // eslint-disable-next-line no-await-in-loop
    const wrapped = await aesGcm('encrypt', wrapKey, WRAP_NONCE, messageKey)
    entries.push(
      kind === 'private'
        ? // eslint-disable-next-line no-await-in-loop
          concat(await viewTag(secret, throwawayKey, participantKey), wrapped)
        : wrapped
    )
  }
  const header = concat(
    Uint8Array.of(MESSAGE_FORMAT_VERSION, KIND_BYTES[kind]),
    throwawayKey,
    Uint8Array.of(participants.length),
    ...(kind === 'clear' ? addresses.map(addressBytes) : []),
    ...entries,
    await commitmentOf(messageKey),
    nonce
  )
  const plain = encoder.encode(
    JSON.stringify(
      kind === 'private'
        ? {participants: addresses, ...bodyFields(body)}
        : bodyFields(body)
    )
  )
  const ciphertext = await aesGcm(
    'encrypt',
    await contentKey(messageKey),
    nonce,
    plain,
    concat(addressBytes(addresses[0]), header)
  )
  return concat(header, ciphertext)
}

/** A private or clear message's header: {kind, count, participants (clear), bytes, nonce, ciphertext}, or null. */
export function readPrivateHeader(content) {
  const kind = messageKind(content)
  if (kind !== 'private' && kind !== 'clear') return null
  let offset = 2
  const take = (length) => {
    if (offset + length > content.length) throw new Error('truncated')
    const part = content.subarray(offset, offset + length)
    offset += length
    return part
  }
  try {
    take(PUBLIC_KEY_BYTES)
    const count = take(1)[0]
    if (count < 2 || count > MAX_PRIVATE_PARTICIPANTS) return null
    const participants =
      kind === 'clear'
        ? Array.from(
            {length: count},
            () => `0x${bytesToHex(take(ADDRESS_BYTES))}`
          )
        : null
    for (let i = 0; i < count; i += 1) {
      if (kind === 'private') take(VIEW_TAG_BYTES)
      take(WRAPPED_KEY_BYTES)
    }
    take(COMMITMENT_BYTES)
    const nonce = take(NONCE_BYTES)
    const bytes = content.subarray(0, offset)
    const ciphertext = content.subarray(offset)
    if (ciphertext.length < 18) return null
    return {kind, count, participants, bytes, nonce, ciphertext}
  } catch {
    return null
  }
}

/** The participants a clear message lists (readable without any key), or null for another message. */
export const clearParticipants = (content) =>
  readPrivateHeader(content)?.participants ?? null

/**
 * A private or clear message sent by `sender`, opened for `reader` (lowercase address) with what the node's
 * social_messageKey gave ({messageKey: hex, entries}): {kind, participants, body}, or null when it breaks any rule
 * of the format (a reader never sees a message other participants would read differently).
 */
export async function openPrivateMessage(content, sender, reader, opened) {
  const header = readPrivateHeader(content)
  if (!header || !isAddress(sender) || !isAddress(reader) || !opened)
    return null
  const messageKey = hexToBytes(opened.messageKey)
  const entries = Array.isArray(opened.entries) ? opened.entries : []
  if (!messageKey || messageKey.length !== MESSAGE_KEY_BYTES) return null
  // The node checked the commitment; checked again, it costs one hash.
  const commitmentAt = header.bytes.length - NONCE_BYTES - COMMITMENT_BYTES
  const commitment = header.bytes.subarray(
    commitmentAt,
    commitmentAt + COMMITMENT_BYTES
  )
  if (!equal(await commitmentOf(messageKey), commitment)) return null
  let plain
  try {
    plain = await aesGcm(
      'decrypt',
      await contentKey(messageKey),
      header.nonce,
      header.ciphertext,
      concat(addressBytes(sender), header.bytes)
    )
  } catch {
    return null
  }
  const parsed = parseObject(plain)
  if (!parsed) return null
  const participants = header.participants ?? parsed.participants
  if (
    !checkParticipants(participants, sender, MAX_PRIVATE_PARTICIPANTS) ||
    participants.length !== header.count
  )
    return null
  // The reader opened exactly the entries at their places in the list (the sender's own is the first).
  const places = participants.flatMap((p, i) => (p === reader ? [i] : []))
  if (
    places.length !== entries.length ||
    !entries.every((index) => participants[index] === reader)
  )
    return null
  const body = readBody(parsed, header.kind)
  return body && {kind: header.kind, participants, body}
}

/**
 * The conversation a message belongs to, in this app's form (messages.js, conversationKey: the participants sorted and
 * distinct, joined by "-"): a private one keeps the key of the conversations before contract v7, so they carry on, as
 * on the website; clear and public ones have their own, so a conversation never mixes kinds.
 */
export function conversationKeyOf(kind, participants) {
  const key = [...new Set(participants.map((p) => String(p).toLowerCase()))]
    .sort()
    .join('-')
  return kind === 'private' ? key : `${kind}:${key}`
}
