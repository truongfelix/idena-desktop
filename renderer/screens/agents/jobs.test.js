import {actionCatalog, runsLine} from './catalog'
import {calendarDue} from './calendar'
import {connectionsOf, jobHolder, jobSettings, jobsList, withJob} from './jobs'
import {agentNeeds} from './needs'

const main = require('../../../main/agent/profiles')

const t = (text, values = {}) =>
  text.replace(/\{\{(\w+)\}\}/gu, (_, name) => String(values[name]))
const catalog = actionCatalog(t)
const now = new Date(2026, 11, 24, 15, 0).getTime()
const suggestions = {flipStory: 'a story', answerFlip: 'an answer'}
const settings = (id, agents = []) =>
  jobSettings(id, {t, catalog, agents, suggestions, now})
/** The agent as the main process keeps it, with a model. */
const made = (id, agents) => ({
  ...main.normalizeAgent({
    ...settings(id, agents),
    provider: 'local',
    model: 'm',
  }),
  hasKey: false,
})
const JOBS = ['tags', 'post', 'flips', 'validation']

describe('the ready-made jobs', () => {
  test('each is offered, and needs nothing but a model; kept off', () => {
    expect(jobsList(t).map(({id}) => id)).toEqual([...JOBS, 'empty'])
    JOBS.forEach((id) => {
      expect(agentNeeds(made(id), catalog, t)).toEqual([])
      expect(made(id).enabled).toBe(false)
      expect(made(id).instructions).not.toBe('')
    })
    expect(agentNeeds(made('empty'), catalog, t)).toHaveLength(1)
  })

  test('none sends anything by itself: all that leaves the computer is asked first', () => {
    JOBS.forEach((id) => {
      const alone = catalog.filter(
        ({id: action, kind}) =>
          kind !== 'read' && made(id).actions[action]?.level === 'alone'
      )
      // The flips' steps before the sending, all on this computer.
      expect(alone.map(({id: action}) => action)).toEqual(
        id === 'flips'
          ? [
              'flipStory',
              'flipPictures',
              'flipDraft',
              'flipJudge',
              'flipDelete',
            ]
          : []
      )
    })
    expect(made('flips').actions.flipSubmit.level).toBe('ask')
  })

  test('what each reads and when it runs', () => {
    expect(made('tags')).toMatchObject({
      reads: {tags: {perDay: 5}},
      events: ['tag'],
      schedule: {kind: 'manual'},
    })
    expect(runsLine(made('tags'), t)).toBe('When it gets a post that tags it')
    expect(made('post')).toMatchObject({
      reads: {posts: {window: 'span', spanHours: 168}, own: true},
      schedule: {kind: 'calendar', calendar: {unit: 'week', every: 1}},
    })
    expect(made('flips').schedule.calendar.unit).toBe('day')
    expect(runsLine(made('validation'), t)).toBe('At each validation')
  })

  test('the run of today, its time already past, is not started by making the agent', () => {
    ;['post', 'flips'].forEach((id) =>
      expect(calendarDue(made(id).schedule, now, null)).toBeFalsy()
    )
  })

  test('the validation has one agent answering: the job is taken, what is free is given', () => {
    const answers = [
      {id: 'x', name: 'Bob', actions: {answerFlip: {level: 'ask'}}},
    ]
    expect(jobHolder('validation', answers)).toBe('Bob')
    expect(jobHolder('tags', answers)).toBe(null)
    const reports = [{id: 'x', name: 'Bob', actions: {report: {level: 'ask'}}}]
    expect(jobHolder('validation', reports)).toBe(null)
    expect(Object.keys(settings('validation', reports).actions)).toEqual([
      'answerFlip',
    ])
  })

  test('another job picked: its settings, the name and Instructions the person wrote kept', () => {
    const before = settings('tags')
    const agent = made('tags')
    const next = settings('post')
    expect(withJob(agent, next, before)).toMatchObject({
      id: agent.id,
      model: 'm',
      name: next.name,
      instructions: next.instructions,
      events: [],
    })
    expect(
      withJob({...agent, instructions: 'Mine'}, next, before)
    ).toMatchObject({name: next.name, instructions: 'Mine'})
  })

  test('the connections of the other agents, each once, the newest first, none without a model', () => {
    const one = (id, model) => ({
      id,
      provider: 'local',
      address: 'a',
      model,
      imageModel: '',
    })
    expect(
      connectionsOf([one(1, 'm'), one(2, 'n'), one(3, 'm'), one(4, '')]).map(
        ({id}) => id
      )
    ).toEqual([3, 2])
  })
})
