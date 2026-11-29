// An agent's calendar (B-328): when an agent "On a calendar" runs, set as one sets a meeting. Its first run (a date;
// the time is the schedule's `time`), how it repeats, when it ends, and what a run missed while the app was closed
// does. This file only keeps the saved values valid; the runs are counted in the window
// (renderer/screens/agents/calendar.js).

/** How it repeats: once (its first run only), every N hours, days, weeks (on chosen days) or months. */
const UNITS = ['once', 'hour', 'day', 'week', 'month']
/** A month's run: on the same date (the 31st: the month's last day when shorter), or "the first Monday". */
const MONTH_BY = ['date', 'weekday']
/** When it ends: never, after a date (that day included), or after N runs of its calendar. */
const ENDS = ['never', 'date', 'count']
/** A run missed (the app closed, the computer asleep): run it when the app opens if it is late by less than its
 * catch-up hours, or skip it (it then runs only close to its time). */
const MISSED = ['catchUp', 'skip']

const MAX_EVERY = 999
const MAX_COUNT = 9999
const MAX_CATCH_UP_HOURS = 24 * 366
const DEFAULT_CATCH_UP_HOURS = 24
const DEFAULT_COUNT = 10

/** A date as the date field writes it (YYYY-MM-DD, a real day), or ''. */
function normalizeDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(
    typeof value === 'string' ? value : ''
  )
  if (!match) return ''
  const [year, month, day] = match.slice(1).map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? value
    : ''
}

/** A whole number from `min` to `max` (a number written as text too), or the fallback. */
function wholeNumber(value, min, max, fallback) {
  const n = Number(value)
  return (typeof value === 'number' || typeof value === 'string') &&
    Number.isInteger(n) &&
    n >= min &&
    n <= max
    ? n
    : fallback
}

/** The days of the week (0 = Sunday … 6 = Saturday), each once, in order. */
function normalizeDays(value) {
  return Array.isArray(value)
    ? [
        ...new Set(
          value.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
        ),
      ].sort((a, b) => a - b)
    : []
}

/**
 * The saved calendar, every field known and valid. A date left empty is "not set": such a calendar never runs (the
 * page fills today's date when the person picks it).
 */
function normalizeCalendar(value) {
  const saved = value && typeof value === 'object' ? value : {}
  return {
    date: normalizeDate(saved.date),
    unit: UNITS.includes(saved.unit) ? saved.unit : 'week',
    every: wholeNumber(saved.every, 1, MAX_EVERY, 1),
    days: normalizeDays(saved.days),
    monthBy: MONTH_BY.includes(saved.monthBy) ? saved.monthBy : 'date',
    end: ENDS.includes(saved.end) ? saved.end : 'never',
    endDate: normalizeDate(saved.endDate),
    count: wholeNumber(saved.count, 1, MAX_COUNT, DEFAULT_COUNT),
    missed: MISSED.includes(saved.missed) ? saved.missed : 'catchUp',
    catchUpHours: wholeNumber(
      saved.catchUpHours,
      1,
      MAX_CATCH_UP_HOURS,
      DEFAULT_CATCH_UP_HOURS
    ),
    // When the person last changed it (ms): a run whose time is before it was never missed, so never caught up.
    since:
      Number.isSafeInteger(saved.since) && saved.since > 0 ? saved.since : 0,
  }
}

module.exports = {
  ENDS,
  MAX_CATCH_UP_HOURS,
  MAX_COUNT,
  MAX_EVERY,
  MISSED,
  MONTH_BY,
  UNITS,
  normalizeCalendar,
}
