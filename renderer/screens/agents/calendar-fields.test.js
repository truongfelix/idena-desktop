import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {CalendarFields, dateText, newCalendar} from './calendar-fields'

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
    expect(dateText(new Date(2027, 0, 9))).toBe('2027-01-09')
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
