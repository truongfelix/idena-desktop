import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {
  ActivitySection,
  activityText,
  formatTime,
  groupActivity,
  runBlocks,
} from './activity-section'

const t = (text, values = {}) =>
  text.replace(/\{\{(\w+)\}\}/gu, (_, name) => String(values[name]))

describe('the Activity list (B-252)', () => {
  test('the same line in a row shows once, with its count and the newest time', () => {
    const saved = (at) => ({at, action: 'settings', decision: 'saved'})
    const rows = groupActivity(
      [
        saved(50),
        saved(40),
        saved(30),
        {at: 20, action: 'key', decision: 'saved'},
        saved(10),
      ],
      t
    )
    expect(rows).toEqual([
      {at: 50, text: 'Settings saved', how: '', count: 3},
      {at: 20, text: 'Key saved', how: '', count: 1},
      {at: 10, text: 'Settings saved', how: '', count: 1},
    ])
  })

  test('two answers of different flips stay apart; the same text decided otherwise too', () => {
    const rows = groupActivity(
      [
        {at: 3, action: 'answerFlip', decision: 'alone', detail: 'left'},
        {at: 2, action: 'answerFlip', decision: 'alone', detail: 'right'},
        {at: 1, action: 'answerFlip', decision: 'alone', detail: 'right'},
      ],
      t
    )
    expect(rows.map((r) => [r.text, r.count])).toEqual([
      ['Answered a flip: left', 1],
      ['Answered a flip: right', 2],
    ])
  })

  test('the hour alone today, the date too before', () => {
    const now = new Date(2026, 10, 15, 14, 0).getTime()
    const today = formatTime(new Date(2026, 10, 15, 11, 48).getTime(), now)
    const before = formatTime(new Date(2026, 10, 14, 11, 48).getTime(), now)
    expect(before.length).toBeGreaterThan(today.length)
    expect(before).toContain(today)
  })
})

describe('what started a Social run (B-274)', () => {
  test('each kind in words, and two runs in a row stay two lines apart from their failures', () => {
    expect(activityText({action: 'run', decision: 'now'}, t)).toBe(
      'Run now: a run started by you'
    )
    expect(activityText({action: 'run', decision: 'daily'}, t)).toBe(
      'Daily run: its time of the day came'
    )
    expect(activityText({action: 'run', decision: 'hourly'}, t)).toBe(
      'Hourly run'
    )
    expect(activityText({action: 'run', decision: 'event'}, t)).toBe(
      'Run on an event: a like, an answer, a tip or a message'
    )
    expect(activityText({action: 'run', decision: 'weekly'}, t)).toBe(
      'run weekly'
    )
    const failed = {action: 'social', decision: 'failed', detail: 'cut short'}
    const rows = groupActivity(
      [
        {at: 4, ...failed},
        {at: 3, action: 'run', decision: 'daily'},
        {at: 2, ...failed},
        {at: 1, action: 'run', decision: 'now'},
      ],
      t
    )
    expect(rows.map((row) => row.count)).toEqual([1, 1, 1, 1])
  })
})

// B-336: Activity by run, every line whole.
describe('Activity by run (B-336)', () => {
  // Newest first, as the log comes.
  const log = [
    {at: 9, action: 'settings', decision: 'saved'},
    {
      at: 8,
      action: 'runEnd',
      decision: 'done',
      detail: 'The model proposed nothing.',
    },
    {
      at: 7,
      action: 'model',
      decision: 'asked',
      detail: 'm · 10 tokens in, 2 out',
    },
    {at: 6, action: 'webSearch', decision: 'off', detail: 'no searches left'},
    {at: 5, action: 'run', decision: 'calendar'},
    {at: 4, action: 'runEnd', decision: 'failed', detail: 'cut short'},
    {at: 3, action: 'run', decision: 'try'},
    {at: 2, action: 'key', decision: 'saved'},
    {at: 1, action: 'runEnd', decision: 'done', detail: 'its start is gone'},
  ]

  test("each run's lines in one block between its first and last line; the others as lines", () => {
    const blocks = runBlocks(log, t)
    expect(blocks.map(({kind, at}) => [kind, at])).toEqual([
      ['row', 9],
      ['run', 5],
      ['run', 3],
      ['row', 2],
      ['row', 1],
    ])
    expect(blocks[1].end.detail).toBe('The model proposed nothing.')
    expect(blocks[1].rows.map((row) => row.text)).toEqual([
      'Asked the model: m · 10 tokens in, 2 out',
      'webSearch: refused (no searches left)',
    ])
    expect(blocks[2].rows).toEqual([])
    expect(blocks[4].text).toBe('its start is gone')
    // A run whose last line never came, the next run started: no end, not running.
    const cut = runBlocks(
      [
        {at: 3, action: 'run', decision: 'calendar'},
        {at: 2, action: 'model', decision: 'asked', detail: 'x'},
        {at: 1, action: 'run', decision: 'event'},
      ],
      t
    )
    expect(cut.map((block) => block.end)).toEqual([null, {decision: 'unknown'}])
    // The person's lines meanwhile stay apart, after the run's block.
    const approved = runBlocks(
      [
        {at: 5, action: 'runEnd', decision: 'done', detail: 'ok'},
        {at: 4, action: 'model', decision: 'asked', detail: 'x'},
        {at: 3, action: 'tip', decision: 'approved', detail: ''},
        {at: 2, action: 'settings', decision: 'saved'},
        {at: 1, action: 'run', decision: 'calendar'},
      ],
      t
    )
    expect(approved.map(({kind, at}) => [kind, at])).toEqual([
      ['row', 3],
      ['row', 2],
      ['run', 1],
    ])
    expect(approved[2].rows).toHaveLength(1)
    // A run with no last line yet goes on.
    const going = runBlocks(
      [{at: 2, action: 'model', decision: 'asked', detail: 'x'}, log[4]],
      t
    )
    expect(going).toHaveLength(1)
    expect(going[0]).toMatchObject({kind: 'run', end: null})
  })

  test('the lines it writes in words', () => {
    expect(activityText({action: 'run', decision: 'try'}, t)).toBe(
      'Try a run: started by you'
    )
    expect(
      activityText({action: 'model', decision: 'asked', detail: 'm · 1'}, t)
    ).toBe('Asked the model: m · 1')
  })

  test('a long line shows whole, with Copy; the newest run open', () => {
    const long = `could not open router.com: ${'x'.repeat(300)} END`
    const html = renderToStaticMarkup(
      <ActivitySection
        activity={[
          {at: 3, action: 'runEnd', decision: 'failed', detail: long},
          {at: 2, action: 'webSearch', decision: 'off', detail: long},
          {at: 1, action: 'run', decision: 'now'},
        ]}
      />
    )
    // No translation here: the texts as written; the run's last line gets Copy.
    expect(html).not.toContain('text-overflow:ellipsis')
    expect(html).toContain('>Copy<')
    expect(html).toContain('aria-expanded="true"')
    expect(html).toContain('FAILED')
  })
})
