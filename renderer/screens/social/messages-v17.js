// Contract v7's messages (v17.js) for the account: public ones read as they are, clear ones only when the account is
// listed, private ones opened by the node (social_messageKey: the message key, the account's key never leaving the
// node), then checked and read here (message-format.js). Each becomes a message of the store as messages.js keeps
// them, with its `kind` and the website's fields.

import {
  clearParticipants,
  decodePublicMessage,
  hexToBytes,
  messageKind,
  openPrivateMessage,
} from './message-format'

/** The messages the node opens at once (one batch of social_messageKey calls). */
export const OPEN_BATCH = 40

/** A decoded message ({kind, participants, body}) of `call` as the store keeps it. */
export const storedMessage = (call, {kind, participants, body}) => ({
  hash: call.hash,
  height: call.height,
  time: call.time,
  index: call.index,
  from: call.from,
  participants,
  text: body.text,
  textPassword: body.textPassword ?? '',
  hasMedia: Boolean(body.media),
  isReply: Boolean(body.replyToMessageId),
  kind,
  messageId: call.messageId,
  ...(body.replyToMessageId ? {replyToMessageId: body.replyToMessageId} : {}),
  ...(body.media
    ? {
        media: body.media,
        mediaType: body.mediaType,
        ...(body.mediaPassword ? {mediaPassword: body.mediaPassword} : {}),
      }
    : {}),
})

/**
 * `store` with the v7 message calls of `calls` not tried yet read as `me` (lowercase) reads them; `openKeys(calls)`
 * asks the node for their message keys (a batch: for each call null, or {messageKey, entries}). A call is tried once:
 * one that is not for the account, or breaks the format, is never asked again.
 */
export async function readV17Messages(store, calls, me, openKeys) {
  const tried = new Set(store.tried)
  const known = new Set(store.messages.map(({hash}) => hash))
  const todo = calls.filter(({hash}) => !tried.has(hash) && !known.has(hash))
  if (todo.length === 0) return store
  const found = []
  const toOpen = []
  for (const call of todo) {
    const content = hexToBytes(call.content)
    const kind = content && messageKind(content)
    if (kind === 'public') {
      const decoded = decodePublicMessage(content, call.from)
      if (decoded?.participants.includes(me))
        found.push(storedMessage(call, decoded))
    } else if (kind === 'private' && call.public !== true) {
      toOpen.push({call, content})
    } else if (kind === 'clear' && call.public !== true) {
      // A clear message lists its participants: no node call for the others.
      if (clearParticipants(content)?.includes(me)) toOpen.push({call, content})
    }
  }
  for (let i = 0; i < toOpen.length; i += OPEN_BATCH) {
    const chunk = toOpen.slice(i, i + OPEN_BATCH)
    // eslint-disable-next-line no-await-in-loop
    const answers = await openKeys(chunk.map(({call}) => call))
    for (let j = 0; j < chunk.length; j += 1) {
      const answer = answers?.[j]
      if (answer) {
        const {call, content} = chunk[j]
        // eslint-disable-next-line no-await-in-loop
        const decoded = await openPrivateMessage(content, call.from, me, answer)
        if (decoded) found.push(storedMessage(call, decoded))
      }
    }
  }
  return {
    ...store,
    tried: [...tried, ...todo.map(({hash}) => hash)],
    messages: store.messages.concat(found),
  }
}
