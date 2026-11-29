import {
  SKIP_GRACE_MS,
  calendarDue,
  latestRun,
  nextRuns,
  stamped,
} from './calendar'

// The computer's clock: Paris, so the summer hour (2027-03-28) and its end (2026-10-25) are inside the tests.
process.env.TZ = 'Europe/Paris'

const HOUR = 3600 * 1000
const at = (y, m, d, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime()
const text = (ms) => {
  const date = new Date(ms)
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function schedule(calendar, time = '18:00') {
  return {
    kind: 'calendar',
    time,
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
  }
}

describe('the runs of a calendar (B-328)', () => {
  test('every week on Friday at 18:00, from Friday 2026-12-04', () => {
    expect(nextRuns(schedule({}), at(2026, 11, 29), 3).map(text)).toEqual([
      '2026-12-04 18:00',
      '2026-12-11 18:00',
      '2026-12-18 18:00',
    ])
    // Its own time is not "next": the next one is.
    expect(nextRuns(schedule({}), at(2026, 12, 4, 18), 1).map(text)).toEqual([
      '2026-12-11 18:00',
    ])
    expect(latestRun(schedule({}), at(2026, 12, 4, 17, 59))).toBeNull()
    expect(text(latestRun(schedule({}), at(2026, 12, 4, 18)))).toBe(
      '2026-12-04 18:00'
    )
    expect(text(latestRun(schedule({}), at(2026, 12, 10, 23)))).toBe(
      '2026-12-04 18:00'
    )
    // A year later, the same weekday and hour.
    expect(text(latestRun(schedule({}), at(2027, 12, 4, 12)))).toBe(
      '2027-12-03 18:00'
    )
  })

  test('every 2 weeks on Monday and Sunday: the days of one week go together, none before the first day', () => {
    // 2026-12-02 is a Wednesday: its Monday is past, its Sunday (12-06) is the first run.
    const two = schedule({date: '2026-12-02', every: 2, days: [0, 1]}, '09:00')
    expect(nextRuns(two, at(2026, 12, 1), 5).map(text)).toEqual([
      '2026-12-06 09:00',
      '2026-12-14 09:00',
      '2026-12-20 09:00',
      '2026-12-28 09:00',
      '2027-01-03 09:00',
    ])
  })

  test('the time of day holds across the summer hour, in both directions', () => {
    const daily = schedule({date: '2027-03-26', unit: 'day'}, '09:00')
    expect(nextRuns(daily, at(2027, 3, 26), 4).map(text)).toEqual([
      '2027-03-26 09:00',
      '2027-03-27 09:00',
      '2027-03-28 09:00',
      '2027-03-29 09:00',
    ])
    expect(text(latestRun(daily, at(2027, 3, 29, 8, 59)))).toBe(
      '2027-03-28 09:00'
    )
    const autumn = schedule({date: '2026-10-23', unit: 'day'}, '09:00')
    expect(text(latestRun(autumn, at(2026, 10, 26, 9)))).toBe(
      '2026-10-26 09:00'
    )
  })

  test('every 3 hours counts real hours from the first run', () => {
    const hours = schedule(
      {date: '2026-12-04', unit: 'hour', every: 3},
      '22:00'
    )
    expect(nextRuns(hours, at(2026, 12, 4, 21), 3).map(text)).toEqual([
      '2026-12-04 22:00',
      '2026-12-05 01:00',
      '2026-12-05 04:00',
    ])
    expect(text(latestRun(hours, at(2026, 12, 9, 12)))).toBe('2026-12-09 10:00')
  })

  test('every month on the 31st: the last day of a shorter month', () => {
    const month = schedule({date: '2027-01-31', unit: 'month'}, '08:00')
    expect(nextRuns(month, at(2027, 1, 1), 4).map(text)).toEqual([
      '2027-01-31 08:00',
      '2027-02-28 08:00',
      '2027-03-31 08:00',
      '2027-04-30 08:00',
    ])
  })

  test('every month on its weekday: "the first Monday", and a fifth one as the last', () => {
    // 2026-12-07 is the first Monday of December.
    const first = schedule(
      {date: '2026-12-07', unit: 'month', monthBy: 'weekday'},
      '10:00'
    )
    expect(nextRuns(first, at(2026, 12, 1), 3).map(text)).toEqual([
      '2026-12-07 10:00',
      '2027-01-04 10:00',
      '2027-02-01 10:00',
    ])
    // 2026-12-29 is the fifth Tuesday of December: in January, the last Tuesday (the 26th).
    const last = schedule(
      {date: '2026-12-29', unit: 'month', monthBy: 'weekday'},
      '10:00'
    )
    expect(nextRuns(last, at(2026, 12, 1), 3).map(text)).toEqual([
      '2026-12-29 10:00',
      '2027-01-26 10:00',
      '2027-02-23 10:00',
    ])
    // Every 2 months across a year.
    const two = schedule(
      {date: '2026-11-10', unit: 'month', every: 2, monthBy: 'date'},
      '10:00'
    )
    expect(nextRuns(two, at(2026, 11, 29), 2).map(text)).toEqual([
      '2027-01-10 10:00',
      '2027-03-10 10:00',
    ])
  })

  test('it ends on a date (that day included) or after a number of runs', () => {
    const until = schedule({end: 'date', endDate: '2026-12-18'})
    expect(nextRuns(until, at(2026, 11, 29), 5).map(text)).toEqual([
      '2026-12-04 18:00',
      '2026-12-11 18:00',
      '2026-12-18 18:00',
    ])
    const three = schedule({end: 'count', count: 3, days: [2, 5]})
    // From Friday 12-04: Friday, Tuesday, Friday.
    expect(nextRuns(three, at(2026, 11, 29), 5).map(text)).toEqual([
      '2026-12-04 18:00',
      '2026-12-08 18:00',
      '2026-12-11 18:00',
    ])
    // Counted from the first run, also when the question starts later.
    expect(nextRuns(three, at(2026, 12, 9), 5).map(text)).toEqual([
      '2026-12-11 18:00',
    ])
    expect(text(latestRun(three, at(2027, 6, 1)))).toBe('2026-12-11 18:00')
  })

  test('past its end, its last run is still the latest: caught up in its period, then never again', () => {
    const until = schedule({end: 'date', endDate: '2026-12-18'})
    expect(text(latestRun(until, at(2027, 6, 1)))).toBe('2026-12-18 18:00')
    const last = at(2026, 12, 18, 18)
    expect(calendarDue(until, last + 2 * HOUR, null)).toBe(last)
    expect(calendarDue(until, last + 30 * HOUR, null)).toBeNull()
    expect(calendarDue(until, at(2026, 12, 25, 18, 30), null)).toBeNull()
    const two = schedule({end: 'count', count: 2})
    expect(text(latestRun(two, at(2027, 6, 1)))).toBe('2026-12-11 18:00')
    expect(calendarDue(two, at(2026, 12, 18, 18, 30), null)).toBeNull()
  })

  test('one run has no end: end fields left from another choice are not read', () => {
    const once = schedule({unit: 'once', end: 'date', endDate: '2026-12-01'})
    expect(nextRuns(once, at(2026, 11, 29), 3).map(text)).toEqual([
      '2026-12-04 18:00',
    ])
    expect(
      nextRuns(
        schedule({unit: 'once', end: 'count', count: 1}),
        at(2026, 11, 29)
      )
    ).toHaveLength(1)
  })

  test('once: one run at its time, none after', () => {
    const once = schedule({unit: 'once'})
    expect(nextRuns(once, at(2026, 11, 29), 3).map(text)).toEqual([
      '2026-12-04 18:00',
    ])
    expect(nextRuns(once, at(2026, 12, 5), 3)).toEqual([])
    expect(text(latestRun(once, at(2027, 1, 1)))).toBe('2026-12-04 18:00')
  })

  test('no date set: it never runs', () => {
    expect(nextRuns(schedule({date: ''}), at(2026, 11, 29))).toEqual([])
    expect(latestRun(schedule({date: ''}), at(2027, 1, 1))).toBeNull()
    expect(calendarDue(schedule({date: ''}), at(2027, 1, 1), null)).toBeNull()
  })
})

describe('a calendar run due, missed or skipped (B-328)', () => {
  const friday = at(2026, 12, 4, 18)

  test('due once at its time: a run begun since it (Run now, before a restart) counts', () => {
    const weekly = schedule({})
    expect(calendarDue(weekly, friday - 60 * 1000, null)).toBeNull()
    expect(calendarDue(weekly, friday, null)).toBe(friday)
    expect(calendarDue(weekly, friday + HOUR, friday - 7 * 24 * HOUR)).toBe(
      friday
    )
    expect(calendarDue(weekly, friday + HOUR, friday + 60 * 1000)).toBeNull()
    // A run begun before its time is not its run; one after now is a clock set back, not a run.
    expect(calendarDue(weekly, friday + HOUR, friday - 60 * 1000)).toBe(friday)
    expect(calendarDue(weekly, friday + HOUR, friday + 2 * HOUR)).toBe(friday)
  })

  test('missed: caught up while late by less than its period, then left for the next run', () => {
    const weekly = schedule({catchUpHours: 24})
    expect(calendarDue(weekly, friday + 23 * HOUR, null)).toBe(friday)
    expect(calendarDue(weekly, friday + 24 * HOUR, null)).toBe(friday)
    expect(calendarDue(weekly, friday + 25 * HOUR, null)).toBeNull()
    const week = schedule({catchUpHours: 3 * 24})
    expect(calendarDue(week, friday + 70 * HOUR, null)).toBe(friday)
    // Three weeks asleep: only the latest run, once.
    expect(calendarDue(week, friday + 21 * 24 * HOUR + HOUR, null)).toBe(
      friday + 21 * 24 * HOUR
    )
  })

  test('a time before the calendar was last set was never missed: setting it runs nothing at once', () => {
    // Set at 15:00 on Friday for a weekly 09:00 run from today: 09:00 is not due, next Friday's is.
    const set = schedule({since: at(2026, 12, 4, 15)}, '09:00')
    expect(calendarDue(set, at(2026, 12, 4, 15, 1), null)).toBeNull()
    expect(calendarDue(set, at(2026, 12, 11, 9), null)).toBe(
      at(2026, 12, 11, 9)
    )
    // A stamp after now (the clock set back since): not read.
    const ahead = schedule({since: at(2026, 12, 20)}, '09:00')
    expect(calendarDue(ahead, at(2026, 12, 11, 9, 30), null)).toBe(
      at(2026, 12, 11, 9)
    )
    // Just under 5 minutes ahead it holds; just over, it is a clock set back and not read.
    const edge = at(2026, 12, 4, 15)
    const under = schedule({since: edge + 5 * 60 * 1000 - 1000}, '09:00')
    expect(calendarDue(under, edge, null)).toBeNull()
    const over = schedule({since: edge + 5 * 60 * 1000 + 1000}, '09:00')
    expect(calendarDue(over, edge, null)).toBe(at(2026, 12, 4, 9))
    // A few seconds ahead (the clock moved back a little): it holds.
    const close = schedule({since: at(2026, 12, 4, 15, 0) + 2000}, '09:00')
    expect(calendarDue(close, at(2026, 12, 4, 15), null)).toBeNull()
    // Set before its time: due at its time.
    const early = schedule({since: at(2026, 12, 4, 8)}, '09:00')
    expect(calendarDue(early, at(2026, 12, 4, 9), null)).toBe(
      at(2026, 12, 4, 9)
    )
  })

  test('a change never runs the agent by itself; a run due before it keeps its turn', () => {
    const weekly = schedule({since: friday - 24 * HOUR})
    // At 18:03 the person raises the catch-up: the 18:00 run was due and still is (not stamped).
    const longer = {...weekly, calendar: {...weekly.calendar, catchUpHours: 48}}
    const kept = stamped(weekly, longer, friday + 3 * 60 * 1000)
    expect(kept).toBe(longer)
    expect(calendarDue(kept, friday + 4 * 60 * 1000, null)).toBe(friday)
    // A daily calendar ended after 3 runs, the 4th day missed; on day 5 at 08:00 its runs go up to 10: day 4's 09:00
    // would be due by the change alone, so it is stamped and not run; day 5's runs.
    const ended = schedule(
      {date: '2026-12-01', unit: 'day', end: 'count', count: 3, since: 1},
      '09:00'
    )
    const more = {...ended, calendar: {...ended.calendar, count: 10}}
    const day5 = at(2026, 12, 5, 8)
    const after = stamped(ended, more, day5)
    expect(after.calendar.since).toBe(day5)
    expect(calendarDue(after, day5 + 60 * 1000, null)).toBeNull()
    expect(calendarDue(after, at(2026, 12, 5, 9), null)).toBe(
      at(2026, 12, 5, 9)
    )
    // A run 30 h late, left by a catch-up of 24 h, stays left when the catch-up goes up to 48 h.
    const late = {...weekly, calendar: {...weekly.calendar, catchUpHours: 48}}
    expect(stamped(weekly, late, friday + 30 * HOUR).calendar.since).toBe(
      friday + 30 * HOUR
    )
    // Picking the calendar (from daily) at 19:00 on Friday: 18:00 is not run.
    const picked = stamped(
      {kind: 'daily', time: '18:00'},
      weekly,
      friday + HOUR
    )
    expect(calendarDue(picked, friday + HOUR + 60 * 1000, null)).toBeNull()
    // A change that makes nothing due is left as it is.
    const quiet = {...weekly, calendar: {...weekly.calendar, missed: 'skip'}}
    expect(stamped(weekly, quiet, friday - HOUR)).toBe(quiet)
  })

  test('skip: it runs only close to its time', () => {
    const skip = schedule({missed: 'skip', catchUpHours: 72})
    expect(calendarDue(skip, friday + SKIP_GRACE_MS, null)).toBe(friday)
    expect(calendarDue(skip, friday + SKIP_GRACE_MS + 1, null)).toBeNull()
    expect(calendarDue(skip, friday + 2 * HOUR, null)).toBeNull()
  })
})
