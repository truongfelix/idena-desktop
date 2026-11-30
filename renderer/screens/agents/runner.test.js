import {
  afterEventRun,
  afterHourlyRun,
  eventsAllowed,
  eventsRead,
  afterRun,
  afterScheduledRun,
  calendarRunDue,
  dailyDue,
  hourlyDue,
  isSocialAgent,
  runAgentNow,
  runDue,
  socialState,
  todayAt,
  bothRuns,
  flipsReady,
} from './runner'
import {runSocialAgent} from './social/run'
import {failedLine} from './try-run'
import {runFlipsAgent} from './flips/run'

jest.mock('../social/provider', () => ({useSocial: () => null}))
jest.mock('./social/run', () => ({
  ...jest.requireActual('./social/run'),
  runSocialAgent: jest.fn(),
}))
jest.mock('./flips/run', () => ({
  ...jest.requireActual('./flips/run'),
  runFlipsAgent: jest.fn(),
}))

const DAY = 'Sat Nov 14 2026'
const NOW = 1000000

describe("the agents' runs in the window", () => {
  test('due once a day; a failed run is tried again after 15 minutes, three times at most', () => {
    expect(runDue(undefined, DAY, NOW)).toBe(true)
    let state = afterRun(undefined, DAY, NOW, 'failed')
    expect(runDue(state, DAY, NOW + 60 * 1000)).toBe(false)
    expect(runDue(state, DAY, NOW + 15 * 60 * 1000)).toBe(true)
    state = afterRun(state, DAY, NOW, 'failed')
    state = afterRun(state, DAY, NOW, 'failed')
    expect(runDue(state, DAY, NOW + 3600 * 1000)).toBe(false)
    expect(runDue(state, 'Sun Nov 15 2026', NOW)).toBe(true)
  })

  test('a run that posted, waits or skipped is done for the day', () => {
    for (const result of ['posted', 'ask', 'skipped', 'done today', 'off'])
      expect(
        runDue(afterRun(undefined, DAY, NOW, result), DAY, NOW + 3600 * 1000)
      ).toBe(false)
  })

  test('an hourly agent runs again an hour after a run, 15 minutes after a failed one', () => {
    expect(hourlyDue(undefined, NOW)).toBe(true)
    const done = afterHourlyRun(NOW, 'done')
    expect(hourlyDue(done, NOW + 59 * 60 * 1000)).toBe(false)
    expect(hourlyDue(done, NOW + 60 * 60 * 1000)).toBe(true)
    expect(hourlyDue(afterHourlyRun(NOW, 'failed'), NOW + 15 * 60 * 1000)).toBe(
      true
    )
  })

  test('a Social agent: a Social action not Off', () => {
    const with_ = (actions) => ({actions})
    expect(isSocialAgent(with_({reply: {level: 'ask'}}))).toBe(true)
    expect(isSocialAgent(with_({post: {level: 'alone'}}))).toBe(true)
    expect(isSocialAgent(with_({reply: {level: 'off'}}))).toBe(false)
    expect(isSocialAgent(with_({answerFlip: {level: 'alone'}}))).toBe(false)
  })

  test('a Social run is sent the names claimed in profiles, never the private names given here', () => {
    const state = socialState({
      feed: [],
      me: '0x1',
      profiles: {},
      people: {
        '0xb': {address: '0xb', name: 'Mum', blocked: true},
      },
      names: {'0xb': '@bob · Mum'},
    })
    expect(state.names).toEqual({})
    expect([...state.blocked]).toEqual(['0xb'])
  })

  test('an event runs it only for what it reads, and stops for the day after 3 failed event runs', () => {
    const agent = (reads) => ({
      reads,
      events: ['like', 'tip', 'message'],
    })
    expect(eventsRead(agent({notifications: true, messages: false}))).toEqual([
      'like',
      'tip',
    ])
    expect(eventsRead(agent({notifications: false, messages: true}))).toEqual([
      'message',
    ])
    let fails
    expect(eventsAllowed(fails, DAY)).toBe(true)
    fails = afterEventRun(fails, DAY, 'done')
    fails = afterEventRun(fails, DAY, 'failed')
    fails = afterEventRun(fails, DAY, 'failed')
    expect(eventsAllowed(fails, DAY)).toBe(true)
    fails = afterEventRun(fails, DAY, 'failed')
    expect(eventsAllowed(fails, DAY)).toBe(false)
    expect(eventsAllowed(fails, 'Sun Nov 15 2026')).toBe(true)
  })

  test('a daily agent runs once a day: a run since its time, before a restart or by Run now, counts (B-274)', () => {
    const daily = {kind: 'daily', time: '09:00'}
    const nine = todayAt(daily, new Date(2026, 10, 16, 12, 0).getTime())
    const noon = nine + 3 * 3600 * 1000
    expect(new Date(nine).getHours()).toBe(9)
    // Never ran, or last ran yesterday or this morning before 09:00: it runs.
    expect(dailyDue(daily, noon, null)).toBe(true)
    expect(dailyDue(daily, noon, nine - 24 * 3600 * 1000)).toBe(true)
    expect(dailyDue(daily, noon, nine - 60 * 1000)).toBe(true)
    // Ran after 09:00 today (the app since restarted, or Run now at 10:00): not again.
    expect(dailyDue(daily, noon, nine)).toBe(false)
    expect(dailyDue(daily, noon, nine + 3600 * 1000)).toBe(false)
    // Before its time: never.
    expect(dailyDue(daily, nine - 60 * 1000, null)).toBe(false)
    // A saved time after now (a clock set ahead once) is not a run.
    expect(dailyDue(daily, noon, noon + 24 * 3600 * 1000)).toBe(true)
  })
})

test('an agent made hourly after a daily or calendar run in this window is due (B-328 review)', () => {
  expect(hourlyDue({day: '1764000000000', done: true, tries: 0}, NOW)).toBe(
    true
  )
  expect(hourlyDue({nextAt: NOW + 1}, NOW)).toBe(false)
})

describe('an agent on a calendar in the window (B-328)', () => {
  const HOUR = 3600 * 1000
  const friday = new Date(2026, 11, 4, 18, 0).getTime()
  const weekly = (id, calendar = {}) => ({
    id,
    schedule: {
      kind: 'calendar',
      time: '18:00',
      calendar: {
        date: '2026-12-04',
        unit: 'week',
        every: 1,
        days: [5],
        monthBy: 'date',
        end: 'never',
        endDate: '',
        count: 10,
        missed: 'catchUp',
        catchUpHours: 24,
        ...calendar,
      },
    },
  })

  test('a weekly agent on Friday 18:00 runs once that Friday, a failed run again after 15 minutes', async () => {
    const agent = weekly('c000000000000001')
    let last = null
    const lastRun = jest.fn(async () => last)
    expect(await calendarRunDue(agent, friday - 60 * 1000, lastRun)).toBe(false)
    // Before its time the main process is not asked.
    expect(lastRun).not.toHaveBeenCalled()
    expect(await calendarRunDue(agent, friday, lastRun)).toBe(true)
    afterScheduledRun(agent, 'Fri Dec 04 2026', friday, 'failed')
    expect(await calendarRunDue(agent, friday + 60 * 1000, lastRun)).toBe(false)
    expect(await calendarRunDue(agent, friday + 15 * 60 * 1000, lastRun)).toBe(
      true
    )
    afterScheduledRun(agent, 'Fri Dec 04 2026', friday + 15 * 60 * 1000, 'done')
    last = friday + 15 * 60 * 1000
    expect(await calendarRunDue(agent, friday + 2 * HOUR, lastRun)).toBe(false)
    // The next Friday, its next run.
    expect(await calendarRunDue(agent, friday + 7 * 24 * HOUR, lastRun)).toBe(
      true
    )
  })

  test('after a restart, a run begun since its time counts; a missed one runs inside its catch-up period only', async () => {
    // A new window (a restart): the main process kept a run of 18:05.
    const ranBefore = weekly('c000000000000002')
    const kept = jest.fn(async () => friday + 5 * 60 * 1000)
    expect(await calendarRunDue(ranBefore, friday + HOUR, kept)).toBe(false)
    // Done for this run of its calendar in this window: not asked again.
    expect(await calendarRunDue(ranBefore, friday + 2 * HOUR, kept)).toBe(false)
    expect(kept).toHaveBeenCalledTimes(1)
    // The app opened Saturday at 12:00 (18 h late, less than a day): it runs; Sunday at 19:00 (25 h): it waits.
    const never = async () => null
    expect(
      await calendarRunDue(
        weekly('c000000000000003'),
        friday + 18 * HOUR,
        never
      )
    ).toBe(true)
    expect(
      await calendarRunDue(
        weekly('c000000000000004'),
        friday + 25 * HOUR,
        never
      )
    ).toBe(false)
    // With Skip, 20 minutes late is too late.
    expect(
      await calendarRunDue(
        weekly('c000000000000005', {missed: 'skip'}),
        friday + 20 * 60 * 1000,
        never
      )
    ).toBe(false)
    // Its last run unknown (the main process did not answer): not run, a question is billed.
    expect(
      await calendarRunDue(weekly('c000000000000006'), friday + HOUR, () =>
        Promise.reject(new Error('no answer'))
      )
    ).toBe(false)
  })
})

describe('one run (B-274, B-273)', () => {
  const agent = {
    id: 'aaaaaaaaaaaaaaaa',
    enabled: true,
    actions: {post: {level: 'alone'}},
    schedule: {kind: 'daily', time: '09:00'},
  }
  const social = {feed: [], me: '0x1', profiles: {}, people: {}}
  const t = (text, values = {}) =>
    text.replace(/\{\{(\w+)\}\}/gu, (_, name) => String(values[name]))
  let calls
  beforeEach(() => {
    calls = []
    global.ipcRenderer = {
      invoke: jest.fn(async (channel, command, data) => {
        calls.push([command, data])
        return null
      }),
    }
  })
  afterEach(() => {
    delete global.ipcRenderer
  })

  test("the run is told what started it; a daily agent's run that read counts from its start, a failed one not", async () => {
    let started
    runSocialAgent.mockImplementationOnce(async (_, __, deps) => {
      started = deps.why
      return {result: 'done', detail: ''}
    })
    const before = Date.now()
    await runAgentNow(agent, social, t)
    expect(started).toBe('now')
    // Its first and last lines in Activity (B-336), then its start kept.
    expect(calls).toEqual([
      ['runStarted', {agentId: agent.id, why: 'now'}],
      ['runEnded', {agentId: agent.id, result: 'done', detail: ''}],
      ['setLastRun', {agentId: agent.id, at: expect.any(Number)}],
    ])
    expect(calls[2][1].at).toBeGreaterThanOrEqual(before)
    calls = []
    runSocialAgent.mockResolvedValueOnce({result: 'nothing new', detail: ''})
    await runAgentNow(agent, social, t, 'daily')
    expect(calls.map(([command]) => command)).toEqual([
      'runStarted',
      'runEnded',
      'setLastRun',
    ])
    calls = []
    // A run that threw: failed, its reason in its last line, its start not kept.
    // Electron's wrapping taken off (B-273).
    runSocialAgent.mockRejectedValueOnce(
      new Error(
        "Error invoking remote method 'agent': Error: the answer was cut short"
      )
    )
    await expect(runAgentNow(agent, social, t, 'event')).resolves.toEqual({
      result: 'failed',
      detail: 'the answer was cut short',
    })
    expect(calls).toEqual([
      ['runStarted', {agentId: agent.id, why: 'event'}],
      [
        'runEnded',
        {
          agentId: agent.id,
          result: 'failed',
          detail: 'the answer was cut short',
        },
      ],
    ])
    calls = []
    // A practice is not its run (B-336): its start not kept.
    runSocialAgent.mockResolvedValueOnce({result: 'done', detail: ''})
    await runAgentNow(agent, social, t, 'try', {practice: true})
    expect(calls.map(([command]) => command)).toEqual([
      'runStarted',
      'runEnded',
    ])
    calls = []
    // An hourly agent never reads it: nothing written.
    runSocialAgent.mockResolvedValueOnce({result: 'done', detail: ''})
    await runAgentNow(
      {...agent, schedule: {kind: 'hourly'}},
      social,
      t,
      'hourly'
    )
    expect(calls.map(([command]) => command)).toEqual([
      'runStarted',
      'runEnded',
    ])
    calls = []
    // An agent on a calendar keeps it, as a daily one (B-328).
    runSocialAgent.mockResolvedValueOnce({result: 'done', detail: ''})
    await runAgentNow(
      {...agent, schedule: {kind: 'calendar', time: '18:00'}},
      social,
      t,
      'calendar'
    )
    expect(calls.map(([command]) => command)).toEqual([
      'runStarted',
      'runEnded',
      'setLastRun',
    ])
  })

  test('a practice runs the Social part only: its Flips steps never run (B-336)', async () => {
    const both = {
      ...agent,
      actions: {post: {level: 'alone'}, flipStory: {level: 'alone'}},
    }
    runFlipsAgent.mockResolvedValue({result: 'done', detail: 'flips'})
    runSocialAgent.mockResolvedValue({result: 'done', detail: 'social'})
    await expect(
      runAgentNow(both, social, t, 'try', {practice: true})
    ).resolves.toEqual({result: 'done', detail: 'social'})
    expect(runFlipsAgent).not.toHaveBeenCalled()
    await expect(runAgentNow(both, social, t, 'try')).resolves.toEqual({
      result: 'done',
      detail: 'social · flips',
    })
    expect(runFlipsAgent).toHaveBeenCalledTimes(1)
    // Its Flips steps alone: no Social part.
    runSocialAgent.mockClear()
    await expect(
      runAgentNow(both, social, t, 'try', {onlyFlips: true})
    ).resolves.toEqual({result: 'done', detail: 'flips'})
    expect(runSocialAgent).not.toHaveBeenCalled()
  })

  test("the message after a failed Run now holds the reason alone, without Electron's wrapping", () => {
    const error = new Error(
      "Error invoking remote method 'agent': Error: the answer was cut short (the longest answer is 50 tokens)"
    )
    expect(failedLine(error, t)).toBe(
      'It failed: the answer was cut short (the longest answer is 50 tokens)'
    )
  })
})

// B-258: a Flips run reads the identity and the epoch: before they come, it is not run (it would find nothing to do,
// and an hourly agent would then wait an hour).
describe('a Flips run waits for the identity and the epoch', () => {
  test('ready only with both', () => {
    const identity = {address: '0x1', state: 'Human'}
    const epoch = {currentPeriod: 'None'}
    expect(flipsReady({identity, epoch})).toBe(true)
    expect(flipsReady({identity: null, epoch})).toBe(false)
    expect(flipsReady({identity: {}, epoch})).toBe(false)
    expect(flipsReady({identity, epoch: null})).toBe(false)
  })

  test('two areas run: a failure first, else what they did', () => {
    const done = (detail) => ({result: 'done', detail})
    expect(bothRuns(done('a'), done('b'))).toEqual(done('a · b'))
    expect(bothRuns({result: 'failed', detail: 'x'}, done('b'))).toEqual({
      result: 'failed',
      detail: 'x',
    })
    expect(bothRuns(null, {result: 'nothing new', detail: ''})).toEqual({
      result: 'nothing new',
      detail: '',
    })
    expect(bothRuns(null, null)).toEqual({result: 'off', detail: ''})
  })
})
