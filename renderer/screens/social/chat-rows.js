// How a conversation's messages are laid out: a line for each day, and the messages one person sent in a row kept
// together, with one name above and one time below.

import {LIKE} from './contract'
import {KEY_LINE, REMOVED_LINE} from './groups'

/** Messages of one person this close (seconds) are one group. */
export const GROUP_SECONDS = 5 * 60

/** The computer's day of a time in Unix seconds, to compare. */
const dayOf = (time) => new Date(time * 1000).toDateString()

export const isEventLine = ({kind}) =>
  kind === KEY_LINE || kind === REMOVED_LINE

/**
 * The rows of `messages` (oldest first): {day: time} before the first message of each day, then each message as
 * {message, isFirst, isLast}, its place among those its sender sent in a row.
 */
export function chatRows(messages) {
  const together = (a, b) =>
    Boolean(a && b) &&
    !isEventLine(a) &&
    !isEventLine(b) &&
    a.from === b.from &&
    b.time - a.time <= GROUP_SECONDS &&
    dayOf(a.time) === dayOf(b.time)
  return messages.flatMap((message, i) => {
    const before = messages[i - 1]
    const row = {
      message,
      isFirst: !together(before, message),
      isLast: !together(message, messages[i + 1]),
    }
    return before && dayOf(before.time) === dayOf(message.time)
      ? [row]
      : [{day: message.time}, row]
  })
}

/** Whether a message can be answered by name: contract v7 gives each an id, the older contracts' have none. */
export const canAnswer = ({messageId}) =>
  /^[1-9]\d{0,18}$/.test(String(messageId ?? ''))

/** Whether a message is a like, as the website sends one: an answer made of the heart alone. */
export const isMessageLike = ({text, replyToMessageId, hasMedia}) =>
  text === LIKE && Boolean(replyToMessageId) && !hasMedia

/**
 * A conversation's `messages` without the likes of those among them, and these likes: {shown, likes}, `likes` a Map
 * from a message's id (text) to who liked it, each once, in order. A like of a message not read here stays among the
 * shown.
 */
export function splitLikes(messages) {
  const ids = new Set(
    messages
      .filter((message) => canAnswer(message) && !isMessageLike(message))
      .map(({messageId}) => String(messageId))
  )
  const likes = new Map()
  const shown = messages.filter((message) => {
    if (!isMessageLike(message) || !ids.has(message.replyToMessageId))
      return true
    const who = likes.get(message.replyToMessageId) ?? []
    if (!who.includes(message.from))
      likes.set(message.replyToMessageId, [...who, message.from])
    return false
  })
  return {shown, likes}
}

/** The message `message` answers among `messages`, or null: not an answer, or one not read here. */
export function answeredMessage(messages, {replyToMessageId}) {
  if (!replyToMessageId) return null
  return (
    messages.find(
      ({messageId}) =>
        messageId !== undefined && String(messageId) === replyToMessageId
    ) ?? null
  )
}
