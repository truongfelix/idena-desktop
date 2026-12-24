import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {
  ScheduleSection,
  eventsOffered,
  presetCalendar,
  presetOf,
} from './page-sections'

// B-276: When it runs offers only the events the agent reads, none when it reads none.
describe('the events the agent page offers', () => {
  const names = {
    like: 'a like',
    answer: 'an answer',
    tip: 'a tip',
    message: 'a private message',
    tag: 'a post that tags it',
  }
  const ids = (reads) => eventsOffered({reads}, names).map(([id]) => id)

  test('none for an agent that reads none of them', () => {
    expect(ids({})).toEqual([])
    expect(ids({posts: {window: 'day'}, own: true})).toEqual([])
  })

  test('only those it reads', () => {
    expect(ids({notifications: true})).toEqual(['like', 'answer', 'tip'])
    expect(ids({messages: true})).toEqual(['message'])
    expect(ids({tags: {perDay: 5}})).toEqual(['tag'])
    expect(eventsOffered({reads: {messages: true}}, names)).toEqual([
      ['message', 'a private message'],
    ])
  })
})

// B-336: three ways to run; every hour, day, week or month is a calendar's preset.
describe('when it runs (B-336)', () => {
  const calendar = {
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
    since: 0,
  }

  test('a preset sets its unit, once, from the first day: a week on its weekday, a month on its date', () => {
    // 2026-12-04 is a Friday.
    expect(presetCalendar({...calendar, days: [1, 3]}, 'week')).toEqual({
      unit: 'week',
      every: 1,
      days: [5],
    })
    expect(presetCalendar({...calendar, monthBy: 'weekday'}, 'month')).toEqual({
      unit: 'month',
      every: 1,
      monthBy: 'date',
    })
    expect(presetCalendar(calendar, 'hour')).toEqual({unit: 'hour', every: 1})
    expect(presetCalendar(calendar, 'day')).toEqual({unit: 'day', every: 1})
  })

  test('the preset a calendar matches, none for another one', () => {
    expect(presetOf(calendar)).toBe('week')
    expect(presetOf({...calendar, unit: 'hour'})).toBe('hour')
    expect(presetOf({...calendar, unit: 'month'})).toBe('month')
    expect(presetOf({...calendar, every: 2})).toBe(null)
    expect(presetOf({...calendar, days: [1, 5]})).toBe(null)
    expect(presetOf({...calendar, unit: 'once'})).toBe(null)
    expect(presetOf(undefined)).toBe(null)
  })

  const agent = (schedule) => ({
    id: 'a',
    name: 'Weekly news',
    actions: {
      post: {level: 'alone', limit: 1},
      readPosts: {level: 'alone', window: 'span', count: 10, spanHours: 168},
    },
    reads: {
      posts: {window: 'span', count: 10, spanHours: 168},
      own: false,
      notifications: false,
      messages: false,
      tags: null,
    },
    events: [],
    schedule,
  })
  const render = (schedule) =>
    renderToStaticMarkup(
      <ScheduleSection agent={agent(schedule)} onChange={() => {}} />
    )

  test('two choices, the presets only on a calendar, and the agent in short', () => {
    const html = render({kind: 'calendar', time: '18:00', calendar})
    expect(html).toContain('On a calendar')
    // It runs nothing outside the validation: not offered.
    expect(html).not.toContain('At each validation')
    expect(html).toContain('Only when I ask')
    expect(html).not.toContain('Every day at')
    expect(html).toMatch(/aria-pressed="true"[^>]*>On a calendar</u)
    expect(html).toMatch(/aria-pressed="true"[^>]*>Every week</u)
    // The test has no translation: the texts as written.
    expect(html).toContain('The posts of the last {{n}} days, at each run')
    expect(html).toContain('Post on Social (Alone)')
    const manual = render({kind: 'manual', time: '18:00'})
    expect(manual).toMatch(/aria-pressed="true"[^>]*>Only when I ask</u)
    expect(manual).not.toContain('Every week')
    expect(manual).toContain('When I ask')
    // Kept from an older build, it runs as when asked.
    expect(render({kind: 'validation', time: '18:00'})).toMatch(
      /aria-pressed="true"[^>]*>Only when I ask</u
    )
  })

  test('nothing to set for an agent of the validation alone', () => {
    const html = renderToStaticMarkup(
      <ScheduleSection
        agent={{
          ...agent({kind: 'manual', time: '18:00'}),
          actions: {answerFlip: {level: 'alone'}},
        }}
        onChange={() => {}}
      />
    )
    expect(html).toContain('It answers at each validation')
    expect(html).not.toContain('Only when I ask')
  })
})
