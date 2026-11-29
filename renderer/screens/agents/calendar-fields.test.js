import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {
  CalendarFields,
  dateSaver,
  dateText,
  movedTo,
  newCalendar,
  wholeDate,
  withCalendar,
} from './calendar-fields'

const schedule = (calendar) => ({
  kind: 'calendar',
  time: '18:00',
  calendar: {...newCalendar(new Date(2099, 0, 2).getTime()), ...calendar},
})
const render = (calendar) =>
  renderToStaticMarkup(
    <CalendarFields schedule={schedule(calendar)} onChange={() => {}} />
  )

describe("an agent's calendar fields (B-328)", () => {
  test('a new calendar starts today, every week on its weekday, caught up within a day', () => {
    const now = new Date(2026, 11, 4, 10, 0).getTime()
    expect(newCalendar(now)).toMatchObject({
      date: '2026-12-04',
      unit: 'week',
      every: 1,
      days: [5],
      end: 'never',
      missed: 'catchUp',
      catchUpHours: 24,
    })
    expect(newCalendar(now).since).toBe(now)
    expect(dateText(new Date(2027, 0, 9))).toBe('2027-01-09')
  })

  test('moving the first day: a single weekday follows it, other days stay, an end date before it moves to it', () => {
    const sunday = {...newCalendar(), days: [0], endDate: ''}
    // 2026-12-04 is a Friday.
    expect(movedTo(sunday, '2026-12-04')).toEqual({
      date: '2026-12-04',
      days: [5],
    })
    // Monday and Wednesday from Monday 2026-11-30, moved to a Friday: Wednesday and Friday.
    expect(
      movedTo({...sunday, date: '2026-11-30', days: [1, 3]}, '2026-12-04').days
    ).toEqual([3, 5])
    // The old first day's weekday not among its days: the days stay, the new one is added.
    expect(
      movedTo({...sunday, date: '2026-11-29', days: [1, 3]}, '2026-12-04').days
    ).toEqual([1, 3, 5])
    expect(
      movedTo({...sunday, endDate: '2026-12-01'}, '2026-12-04').endDate
    ).toBe('2026-12-04')
    expect(
      movedTo({...sunday, endDate: '2026-12-31'}, '2026-12-04')
    ).not.toHaveProperty('endDate')
  })

  test('a date field saves a moment after its last change, at once on leaving it, never a date not whole', () => {
    jest.useFakeTimers()
    try {
      const saved = []
      const resets = []
      let state = {draft: '2026-12-04', value: '2026-12-04'}
      const onSave = (date) => {
        saved.push(date)
        return date >= '2026-12-01' ? undefined : false
      }
      const saver = dateSaver(
        () => ({...state, onSave}),
        (value) => resets.push(value),
        1200
      )
      // Typed part by part: 2026-01-30, then 2026-12-30; saved once, the last one.
      state = {...state, draft: '2026-01-30'}
      saver.changed()
      jest.advanceTimersByTime(800)
      state = {...state, draft: '2026-12-30'}
      saver.changed()
      jest.advanceTimersByTime(1199)
      expect(saved).toEqual([])
      jest.advanceTimersByTime(1)
      expect(saved).toEqual(['2026-12-30'])
      // Picked, then the page left before the moment: saved on leaving.
      state = {draft: '2026-12-10', value: '2026-12-30'}
      saver.changed()
      saver.flush()
      expect(saved).toEqual(['2026-12-30', '2026-12-10'])
      jest.advanceTimersByTime(5000)
      expect(saved).toHaveLength(2)
      // Nothing waiting: leaving saves nothing; leaving the field saves at once.
      saver.flush()
      expect(saved).toHaveLength(2)
      state = {draft: '2026-12-11', value: '2026-12-10'}
      saver.save()
      expect(saved).toHaveLength(3)
      // A year being typed, or a date refused, is put back.
      state = {draft: '0202-12-04', value: '2026-12-11'}
      saver.save()
      state = {draft: '2026-11-01', value: '2026-12-11'}
      saver.save()
      expect(saved).toHaveLength(4)
      expect(resets).toEqual(['2026-12-11', '2026-12-11'])
    } finally {
      jest.useRealTimers()
    }
  })

  test('a date is saved only once whole: a year typed digit by digit gives 0002-…, 0020-… first', () => {
    expect(wholeDate('2026-12-04')).toBe(true)
    ;['0002-12-04', '0020-12-04', '0202-12-04', '', undefined].forEach((date) =>
      expect(wholeDate(date)).toBe(false)
    )
  })

  test('a change merges into the calendar, a new one when it had none', () => {
    const agent = {
      schedule: {kind: 'calendar', time: '09:00', calendar: newCalendar(1000)},
    }
    expect(
      withCalendar(agent, {every: 2}, 5000).schedule.calendar
    ).toMatchObject({every: 2, since: 1000})
    expect(
      withCalendar(
        {schedule: {kind: 'calendar', time: '09:00'}},
        {every: 3},
        5000
      ).schedule.calendar
    ).toMatchObject({every: 3, unit: 'week', since: 5000})
  })

  test("a week's last checked day cannot be unchecked; no first day says so", () => {
    const disabledBoxes = (html) =>
      (html.match(/<input[^>]*>/gu) || []).filter(
        (tag) => tag.includes('type="checkbox"') && tag.includes('disabled=""')
      ).length
    expect(disabledBoxes(render({days: [6]}))).toBe(1)
    expect(disabledBoxes(render({days: [1, 6]}))).toBe(0)
    expect(render({date: ''})).toContain('None: pick its first day')
  })

  test('every week: the interval, the weekdays, the end, the catch-up and the next three runs', () => {
    const html = render({})
    expect(html).toContain('First run on')
    expect(html).toContain('value="2099-01-02"')
    expect(html).toContain('weeks')
    expect((html.match(/type="checkbox"/gu) || []).length).toBe(7)
    expect(html).not.toContain('Which day')
    expect(html).toContain('Ends')
    expect(html).toContain('if late by less than')
    // 24 hours reads as 1 day.
    expect(html).toMatch(/aria-label="if late by less than"[^>]*value="1"/u)
    expect(html).toContain('Next runs')
    expect((html.match(/2099/gu) || []).length).toBeGreaterThanOrEqual(4)
  })

  test('every month offers the date or the weekday; once has no interval and no end', () => {
    const month = render({unit: 'month'})
    expect(month).toContain('Which day')
    expect(month).toContain('the last day of a shorter month')
    expect(month).toContain('On the first')
    expect(month).not.toContain('type="checkbox"')
    const once = render({unit: 'once'})
    expect(once).not.toContain('Ends')
    expect(once).not.toContain('>Every<')
  })

  test('the end fields follow its choice; Skip hides the catch-up period; no run left says so', () => {
    expect(render({end: 'count', count: 6})).toMatch(/value="6"/u)
    expect(render({end: 'date', endDate: '2099-03-01'})).toContain(
      'value="2099-03-01"'
    )
    expect(render({missed: 'skip'})).not.toContain('if late by less than')
    expect(render({catchUpHours: 5})).toMatch(
      /aria-label="if late by less than"[^>]*value="5"/u
    )
    expect(render({date: '2020-01-03', unit: 'once'})).toContain(
      'None: its calendar has no run left'
    )
  })
})
