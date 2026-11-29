// The runs of an agent "On a calendar" (B-328), on the computer's clock: its first run (`calendar.date` and the
// schedule's `time`), then every N hours, days, weeks (on chosen days) or months, until its end. The saved values
// are checked by the main process (main/agent/calendar.js); here they are counted.
//
// A run is due when its time has come, no run of the agent began since (Run now included, as for a daily agent), and
// it is late by less than the agent's catch-up period, or, with Skip, by less than SKIP_GRACE_MS. Only the latest
// run of the calendar is ever due: a computer asleep for three weeks runs a weekly agent once, never three times.

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
/** With Skip, a run still counts as on time this long after its time (the app checks every minute, and an agent on
 * Social first waits for the scan). */
export const SKIP_GRACE_MS = 15 * 60 * 1000
/** A stamp ahead of the clock by less than this still holds (calendarDue). */
const STAMP_SLACK_MS = 5 * 60 * 1000

function parts(date, time) {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(date || '')
  const clock = /^(\d{2}):(\d{2})$/u.exec(time || '')
  if (!day || !clock) return null
  const [year, month, dayOfMonth] = day.slice(1).map(Number)
  const [hours, minutes] = clock.slice(1).map(Number)
  return {year, month: month - 1, day: dayOfMonth, hours, minutes}
}

const local = (p, days = 0) =>
  new Date(p.year, p.month, p.day + days, p.hours, p.minutes).getTime()

const daysIn = (year, month) => new Date(year, month + 1, 0).getDate()

/** The day a month's run falls on: the same date (the month's last day when shorter), or the same weekday of the
 * same week ("the third Tuesday"; a fifth one reads as the last). */
function monthDay(start, year, month, monthBy) {
  const last = daysIn(year, month)
  if (monthBy !== 'weekday') return Math.min(start.day, last)
  const weekday = new Date(start.year, start.month, start.day).getDay()
  const nth = Math.ceil(start.day / 7)
  const first = 1 + ((weekday - new Date(year, month, 1).getDay() + 7) % 7)
  let day = first + (nth - 1) * 7
  if (nth === 5 || day > last) day = first + Math.floor((last - first) / 7) * 7
  return day
}

/** The calendar as numbers, or null when it can never run (no date set). */
function plan(schedule) {
  const calendar = schedule && schedule.calendar
  const start = calendar && parts(calendar.date, schedule.time)
  if (!start) return null
  // One run has no end (its end fields are hidden, maybe left from another choice).
  const ends = calendar.unit === 'once' ? 'never' : calendar.end
  const end = ends === 'date' && parts(calendar.endDate, '00:00')
  const startDay = new Date(start.year, start.month, start.day).getDay()
  const days =
    calendar.days && calendar.days.length ? calendar.days : [startDay]
  return {
    start,
    startAt: local(start),
    unit: calendar.unit,
    every: Math.max(1, calendar.every || 1),
    // Monday first, so "every 2 weeks on Monday and Sunday" keeps both days in one week.
    offsets: days.map((day) => (day + 6) % 7).sort((a, b) => a - b),
    monday: start.day - ((startDay + 6) % 7),
    monthBy: calendar.monthBy,
    // The end day is included: runs stop at the next midnight.
    endAt: end ? local(end, 1) : Infinity,
    count: ends === 'count' ? calendar.count : Infinity,
  }
}

/** The run times of period `p` (one hour, day, week or month span of `every`), in order. */
function periodRuns(c, p) {
  const {start, every} = c
  switch (c.unit) {
    case 'once':
      return p === 0 ? [c.startAt] : []
    case 'hour':
      return [c.startAt + p * every * HOUR_MS]
    case 'day':
      return [local(start, p * every)]
    case 'week':
      return c.offsets
        .map((offset) =>
          local({...start, day: c.monday}, p * 7 * every + offset)
        )
        .filter((at) => at >= c.startAt)
    case 'month': {
      const month = start.month + p * every
      const year = start.year + Math.floor(month / 12)
      const inYear = ((month % 12) + 12) % 12
      return [
        local({
          ...start,
          year,
          month: inYear,
          day: monthDay(start, year, inYear, c.monthBy),
        }),
      ]
    }
    default:
      return []
  }
}

/** A period at or before the one holding `ms` (never after it; the clock's summer hour makes a day 23 or 25 hours). */
function periodBefore(c, ms) {
  const span = ms - c.startAt
  if (span <= 0 || c.unit === 'once') return 0
  const {every} = c
  if (c.unit === 'hour') return Math.floor(span / (every * HOUR_MS))
  if (c.unit === 'day')
    return Math.max(0, Math.floor(span / (every * DAY_MS)) - 1)
  if (c.unit === 'week')
    return Math.max(0, Math.floor(span / (every * 7 * DAY_MS)) - 1)
  const date = new Date(ms)
  const months =
    (date.getFullYear() - c.start.year) * 12 + date.getMonth() - c.start.month
  return Math.max(0, Math.floor(months / every) - 1)
}

/** The calendar's runs from period `p` on, each with its number (0 = the first run), until its end. */
function* runsFrom(c, p) {
  const perPeriod = periodRuns(c, 1).length
  const first = periodRuns(c, 0).length
  if (!perPeriod && c.unit !== 'once') return
  let period = p
  let index = period === 0 ? 0 : first + (period - 1) * perPeriod
  while (c.unit !== 'once' || period === 0) {
    // eslint-disable-next-line no-restricted-syntax
    for (const at of periodRuns(c, period)) {
      if (index >= c.count || at >= c.endAt) return
      yield {at, index}
      index += 1
    }
    period += 1
  }
}

/** The calendar's next `n` run times after `now` (ms). */
export function nextRuns(schedule, now, n = 3) {
  const c = plan(schedule)
  if (!c) return []
  const list = []
  // eslint-disable-next-line no-restricted-syntax
  for (const {at} of runsFrom(c, periodBefore(c, now))) {
    if (at > now) list.push(at)
    if (list.length >= n) break
  }
  return list
}

/** The period of the calendar's last run when it ends after a number of runs (else Infinity). */
function countPeriod(c) {
  if (c.count === Infinity) return Infinity
  const first = periodRuns(c, 0).length
  const perPeriod = periodRuns(c, 1).length || 1
  return c.count <= first
    ? 0
    : 1 + Math.floor((c.count - 1 - first) / perPeriod)
}

/** The calendar's latest run time at or before `now` (ms), or null (none yet, or no date set). */
export function latestRun(schedule, now) {
  const c = plan(schedule)
  if (!c || now < c.startAt) return null
  let latest = null
  // From no later than its last run's period: past its end, the last run is still the latest one (its catch-up).
  const from = Math.min(periodBefore(c, Math.min(now, c.endAt)), countPeriod(c))
  // eslint-disable-next-line no-restricted-syntax
  for (const {at} of runsFrom(c, from)) {
    if (at > now) break
    latest = at
  }
  return latest
}

/**
 * The run of the calendar due now (its time, ms), or null: its latest time has come after the calendar was last
 * set (`calendar.since`), no run of the agent began since (`lastRun`, ms; one after now is a clock set back, not a
 * run), and it is late by less than its catch-up hours, or with Skip by less than SKIP_GRACE_MS.
 */
export function calendarDue(schedule, now, lastRun) {
  const at = latestRun(schedule, now)
  if (at === null) return null
  const {missed, catchUpHours, since} = schedule.calendar
  // A time before the calendar was last set was never missed: picking a calendar or editing it runs nothing at once.
  // A stamp far after now is a clock set back since (fast, then set right): not read, so it holds back no run for
  // long. Within STAMP_SLACK_MS (a clock moved a few seconds), it holds.
  if (since && since <= now + STAMP_SLACK_MS && at < since) return null
  const late = missed === 'skip' ? SKIP_GRACE_MS : catchUpHours * HOUR_MS
  if (now - at > late) return null
  if (typeof lastRun === 'number' && lastRun >= at && lastRun <= now)
    return null
  return at
}

/**
 * The schedule `after` a change of `before`, stamped `now` when the change itself made a run of its calendar due:
 * a later end, more runs, a longer catch-up, a moved first day, a calendar picked. A run due before the change and
 * still due after it keeps its turn. So a change never runs the agent by itself (B-328).
 */
export function stamped(before, after, now) {
  const dueOf = (schedule) =>
    schedule && schedule.kind === 'calendar' && schedule.calendar
      ? calendarDue(schedule, now, null)
      : null
  const due = dueOf(after)
  if (due === null || due === dueOf(before)) return after
  return {...after, calendar: {...after.calendar, since: now}}
}

/** A run's time in words, in the app's language. */
export function runTime(ms, language) {
  return new Date(ms).toLocaleString(language || [], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
