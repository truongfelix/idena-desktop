// How a conversation's messages are laid out: a line for each day, and the messages one person sent in a row kept
// together, with one name above and one time below.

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

/** Whether a message can be answered by name: contract v7 gives each an id, the older contracts' have none. */
export const canAnswer = ({messageId}) =>
  /^[1-9]\d{0,18}$/.test(String(messageId ?? ''))
