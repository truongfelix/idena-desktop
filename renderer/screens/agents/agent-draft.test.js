import {asksBefore, sameSettings, toSave} from './agent-draft'

const saved = {
  id: 'a',
  name: 'A',
  enabled: true,
  hasKey: true,
  actions: {post: {level: 'ask', limit: 1}},
  schedule: {kind: 'manual', time: '09:00'},
}

describe('an agent edited on its page', () => {
  test('its switch and its key are no change of its settings, nor the order of its fields', () => {
    expect(
      sameSettings(saved, {
        ...saved,
        enabled: false,
        hasKey: false,
        actions: {post: {limit: 1, level: 'ask'}},
      })
    ).toBe(true)
    expect(sameSettings(saved, {...saved, name: 'B'})).toBe(false)
  })

  test('saved, its switch stays as it is now, and a new calendar starts from the save', () => {
    const calendar = {date: '2026-12-01', unit: 'day', every: 1, days: []}
    const now = new Date(2026, 11, 10, 9, 5).getTime()
    const edited = {
      ...saved,
      name: 'B',
      schedule: {
        kind: 'calendar',
        time: '09:00',
        calendar: {
          ...calendar,
          monthBy: 'date',
          end: 'never',
          endDate: '',
          count: 10,
          missed: 'catchUp',
          catchUpHours: 24,
          since: 0,
        },
      },
    }
    const kept = toSave(edited, {...saved, enabled: false}, now)
    expect(kept).toMatchObject({name: 'B', enabled: false})
    expect(kept).not.toHaveProperty('hasKey')
    // The run of 09:00 is five minutes old: the save does not start it.
    expect(kept.schedule.calendar.since).toBe(now)
    // Its calendar not changed: its run still comes.
    expect(toSave(edited, edited, now).schedule.calendar.since).toBe(0)
  })

  test('leaving asks, but never on the way to a validation', () => {
    const here = '/agents/view?id=a'
    expect(asksBefore('/agents', here)).toBe(true)
    expect(asksBefore('/agents/view?id=b', here)).toBe(true)
    expect(asksBefore(here, here)).toBe(false)
    expect(asksBefore('/validation', here)).toBe(false)
    expect(asksBefore('/validation/lottery', here)).toBe(false)
  })
})
