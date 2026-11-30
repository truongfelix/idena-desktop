import {
  actionLine,
  flipsWithoutModel,
  hoursOf,
  readLines,
  verdictOf,
} from './try-run'

const t = (text, values = {}) =>
  text.replace(/\{\{(\w+)\}\}/gu, (_, name) => String(values[name]))

// Try a run (B-336): the app's check before the model is asked.
describe('Try a run', () => {
  const found = (more = {}) => ({
    result: 'check',
    asks: true,
    read: {post: 12, answer: 0, tag: 1, like: 0, tip: 0, chat: 0},
    own: 3,
    characters: 4000,
    actions: [{action: 'post', decision: 'alone', reason: 'within the limit'}],
    ...more,
  })

  test('asked and able to act: the model will be asked', () => {
    expect(verdictOf(found(), false)).toEqual({
      asks: true,
      can: true,
      why: null,
    })
  })

  test('nothing to read: not asked, whatever its actions', () => {
    expect(verdictOf(found({asks: false}), false)).toMatchObject({
      asks: false,
      why: 'nothing',
    })
  })

  test('every action Off or past its limit: blocked, unless a practice (To approve)', () => {
    const past = found({
      actions: [
        {action: 'post', decision: 'ask', reason: 'above the limit'},
        {action: 'like', decision: 'off', reason: 'action off'},
      ],
    })
    expect(verdictOf(past, false)).toEqual({
      asks: true,
      can: false,
      why: 'blocked',
    })
    expect(verdictOf(past, true)).toEqual({asks: true, can: true, why: null})
    // Off stays Off in a practice.
    const off = found({
      actions: [{action: 'post', decision: 'off', reason: 'action off'}],
    })
    expect(verdictOf(off, true)).toMatchObject({can: false, why: 'blocked'})
    // Ask me is an action it can do: it waits in To approve.
    const ask = found({
      actions: [{action: 'post', decision: 'ask', reason: 'asks first'}],
    })
    expect(verdictOf(ask, false)).toMatchObject({can: true})
  })

  test('no verdict before a check, or after one that failed', () => {
    expect(verdictOf(null, false)).toBe(null)
    expect(verdictOf({result: 'failed', detail: 'x'}, false)).toBe(null)
  })

  test('what it reads, only the kinds it gets', () => {
    expect(readLines(found(), t)).toEqual([
      '12 posts',
      '1 posts that tag it',
      '3 of its own last posts',
    ])
    expect(readLines(found({read: {}, own: 0}), t)).toEqual([])
  })

  test('each action as it stands now', () => {
    expect(actionLine({decision: 'alone'}, false, t)).toBe('Alone')
    expect(actionLine({decision: 'ask', reason: 'asks first'}, false, t)).toBe(
      'Ask me'
    )
    expect(
      actionLine({decision: 'ask', reason: 'above the limit'}, false, t)
    ).toBe('not today: above the limit')
    expect(actionLine({decision: 'alone'}, true, t)).toBe(
      'to To approve (practice)'
    )
    expect(actionLine({decision: 'off', reason: 'action off'}, true, t)).toBe(
      'Off (action off)'
    )
  })

  test('the hours read again: empty is none, 1 to 24, else wrong', () => {
    expect(hoursOf('')).toBe(0)
    expect(hoursOf('0')).toBe(0)
    expect(hoursOf('00')).toBe(0)
    expect(hoursOf('6')).toBe(6)
    expect(hoursOf('24')).toBe(24)
    expect(hoursOf('25')).toBe(null)
    expect(hoursOf('x')).toBe(null)
  })

  test("an agent's Flips steps run without the model only when its Social part would ask nothing", () => {
    const base = {onSocial: true, practice: false, flips: true}
    const nothing = {asks: false, can: true, why: 'nothing'}
    const blocked = {asks: true, can: false, why: 'blocked'}
    expect(flipsWithoutModel({...base, verdict: nothing, found: found()})).toBe(
      true
    )
    // A check that failed: its Flips steps still run.
    expect(
      flipsWithoutModel({...base, verdict: null, found: {result: 'failed'}})
    ).toBe(true)
    // Every Social action blocked: the model would be asked for nothing.
    expect(flipsWithoutModel({...base, verdict: blocked, found: found()})).toBe(
      false
    )
    expect(flipsWithoutModel({...base, practice: true, verdict: nothing})).toBe(
      false
    )
    expect(flipsWithoutModel({...base, flips: false, verdict: nothing})).toBe(
      false
    )
    expect(
      flipsWithoutModel({...base, verdict: null, found: {result: 'running'}})
    ).toBe(false)
  })
})
