const {normalizeCalendar} = require('./calendar')
const {asCalendar, normalizeAgent} = require('./profiles')

/** Today on the computer's clock, as the date field writes it. */
const today = () => {
  const date = new Date()
  const two = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(
    date.getDate()
  )}`
}

const DEFAULTS = {
  date: '',
  unit: 'week',
  every: 1,
  days: [],
  monthBy: 'date',
  end: 'never',
  endDate: '',
  count: 10,
  missed: 'catchUp',
  catchUpHours: 24,
  since: 0,
}

describe("an agent's calendar as saved (B-328)", () => {
  test('nothing saved: the defaults, with no date (it never runs)', () => {
    expect(normalizeCalendar(undefined)).toEqual(DEFAULTS)
    expect(normalizeCalendar('weekly')).toEqual(DEFAULTS)
  })

  test('valid values are kept as they are', () => {
    const calendar = {
      date: '2026-12-04',
      unit: 'month',
      every: 2,
      days: [1, 5],
      monthBy: 'weekday',
      end: 'count',
      endDate: '2027-02-28',
      count: 6,
      missed: 'skip',
      catchUpHours: 72,
      since: 1764000000000,
    }
    expect(normalizeCalendar(calendar)).toEqual(calendar)
  })

  test('a value out of its range or of the wrong kind falls back to its default', () => {
    expect(
      normalizeCalendar({
        date: '2026-02-30',
        unit: 'year',
        every: 0,
        days: [5, 5, 9, -1, 'mon', 1.5, 0],
        monthBy: 'last',
        end: 'soon',
        endDate: '04/12/2026',
        count: 1.5,
        missed: 'later',
        catchUpHours: 24 * 400,
        since: -5,
      })
    ).toEqual({...DEFAULTS, days: [0, 5]})
    // A number written as text is a number.
    expect(normalizeCalendar({every: '3', count: '4'})).toMatchObject({
      every: 3,
      count: 4,
    })
  })

  test("in an agent: kept with the kind 'calendar', and kept when another kind is picked; absent before", () => {
    const calendar = {...DEFAULTS, date: '2026-12-04', days: [5]}
    expect(
      normalizeAgent({schedule: {kind: 'calendar', time: '18:00', calendar}})
        .schedule
    ).toEqual({kind: 'calendar', time: '18:00', calendar})
    // Every day, saved before B-336: a calendar from today, its other settings kept.
    expect(
      normalizeAgent({schedule: {kind: 'daily', time: '18:00', calendar}})
        .schedule
    ).toEqual({
      kind: 'calendar',
      time: '18:00',
      calendar: {...calendar, date: today(), unit: 'day'},
    })
    // The calendar kind with nothing set: the defaults, no date.
    expect(
      normalizeAgent({schedule: {kind: 'calendar', time: '18:00'}}).schedule
    ).toEqual({kind: 'calendar', time: '18:00', calendar: DEFAULTS})
    // An agent saved before: as it was, no calendar part.
    expect(
      normalizeAgent({schedule: {kind: 'validation', time: '07:30'}}).schedule
    ).toEqual({kind: 'validation', time: '07:30'})
  })

  test('every hour and every day, saved before B-336: the same runs on a calendar from the day read', () => {
    // 2026-12-04 10:25 on the computer's clock.
    const now = new Date(2026, 11, 4, 10, 25).getTime()
    expect(asCalendar({kind: 'daily', time: '18:00'}, now)).toEqual({
      kind: 'calendar',
      time: '18:00',
      calendar: {...DEFAULTS, date: '2026-12-04', unit: 'day'},
    })
    // Every hour: at each o'clock from midnight.
    expect(asCalendar({kind: 'hourly', time: '18:00'}, now)).toEqual({
      kind: 'calendar',
      time: '00:00',
      calendar: {...DEFAULTS, date: '2026-12-04', unit: 'hour'},
    })
    // A calendar it had kept (picked before, then Every day): its end and stamp give way, its catch-up stays.
    expect(
      asCalendar(
        {
          kind: 'daily',
          time: '07:30',
          calendar: {
            ...DEFAULTS,
            date: '2026-01-01',
            unit: 'month',
            every: 3,
            end: 'count',
            missed: 'skip',
            catchUpHours: 5,
            since: 99,
          },
        },
        now
      ).calendar
    ).toEqual({
      ...DEFAULTS,
      date: '2026-12-04',
      unit: 'day',
      catchUpHours: 5,
    })
  })
})
