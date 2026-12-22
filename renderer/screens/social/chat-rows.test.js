import {answeredMessage, canAnswer, chatRows} from './chat-rows'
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
