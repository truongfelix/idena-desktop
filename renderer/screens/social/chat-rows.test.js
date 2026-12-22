import {answeredMessage, canAnswer, chatRows, splitLikes} from './chat-rows'
import {LIKE} from './contract'
import {KEY_LINE} from './groups'

const noon = new Date(2026, 5, 10, 12).getTime() / 1000
const DAY = 24 * 60 * 60
const message = (from, time, extra = {}) => ({
  hash: `${from}${time}`,
  from,
  time,
  ...extra,
})
const marks = (rows) =>
  rows.map((row) =>
    row.day ? 'day' : `${row.isFirst ? '<' : ''}${row.isLast ? '>' : ''}`
  )

describe('chatRows', () => {
  it('starts each day with a line', () => {
    const rows = chatRows([message('a', noon), message('a', noon + DAY)])
    expect(marks(rows)).toEqual(['day', '<>', 'day', '<>'])
    expect(rows[2].day).toBe(noon + DAY)
  })

  it('keeps together what one person sends in a row', () => {
    const rows = chatRows([
      message('a', noon),
      message('a', noon + 60),
      message('a', noon + 120),
      message('b', noon + 130),
      message('b', noon + 130 + 301),
    ])
    expect(marks(rows)).toEqual(['day', '<', '', '>', '<>', '<>'])
  })

  it('splits a group at a change of the group', () => {
    const rows = chatRows([
      message('a', noon),
      message('a', noon + 1, {kind: KEY_LINE}),
      message('a', noon + 2),
    ])
    expect(marks(rows)).toEqual(['day', '<>', '<>', '<>'])
  })
})

describe('answeredMessage', () => {
  const first = message('a', noon, {messageId: 12})
  const older = message('b', noon + 1)

  it('finds the message by its id', () => {
    expect(answeredMessage([older, first], {replyToMessageId: '12'})).toBe(
      first
    )
  })

  it('is null for one not read, or no answer', () => {
    expect(answeredMessage([older], {replyToMessageId: '12'})).toBeNull()
    expect(answeredMessage([older, first], {})).toBeNull()
  })
})

it('answers only the messages with an id', () => {
  expect(canAnswer({messageId: 12})).toBe(true)
  expect(canAnswer({})).toBe(false)
  expect(canAnswer({messageId: 0})).toBe(false)
})

describe('splitLikes', () => {
  const first = message('a', noon, {messageId: 12, text: 'hi'})
  const like = (from, time, id, extra = {}) =>
    message(from, time, {
      messageId: 100 + time - noon,
      text: LIKE,
      replyToMessageId: id,
      ...extra,
    })

  it('counts who liked a message once each, and leaves the likes out', () => {
    const {shown, likes} = splitLikes([
      first,
      like('b', noon + 1, '12'),
      like('c', noon + 2, '12'),
      like('b', noon + 3, '12'),
    ])
    expect(shown).toEqual([first])
    expect([...likes]).toEqual([['12', ['b', 'c']]])
  })

  it('keeps what is not the like of a message read here', () => {
    const heart = message('b', noon + 1, {messageId: 13, text: LIKE})
    const words = like('b', noon + 2, '12', {text: 'yes'})
    const picture = like('b', noon + 3, '12', {hasMedia: true})
    const unknown = like('b', noon + 4, '7')
    const ofLike = like('b', noon + 5, String(unknown.messageId))
    const all = [first, heart, words, picture, unknown, ofLike]
    expect(splitLikes(all).shown).toEqual(all)
  })
})
