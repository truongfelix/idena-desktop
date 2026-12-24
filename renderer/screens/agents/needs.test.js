import {actionCatalog} from './catalog'
import {agentNeeds, aloneWithoutLimit} from './needs'

const main = require('../../../main/agent/profiles')

const t = (text) => text
const catalog = actionCatalog(t)
const agent = (actions, more = {}) => ({
  actions,
  reads: {posts: {window: 'day', count: 10}},
  provider: 'anthropic',
  model: 'm',
  hasKey: true,
  budgetPerDay: null,
  ...more,
})
const texts = (one) => agentNeeds(one, catalog, t).map(({text}) => text)

describe('what an agent still needs', () => {
  test('ready: something to do, to read, a model and its key', () => {
    expect(texts(agent({post: {level: 'ask'}}))).toEqual([])
  })

  test('nothing to do', () => {
    expect(texts(agent({post: {level: 'off'}}))).toEqual([
      'Give it something to do.',
    ])
  })

  test('its model, its key: not for steps the app does alone, no key on this computer', () => {
    const none = {model: '', hasKey: false}
    expect(texts(agent({post: {level: 'ask'}}, none))).toEqual([
      'Choose its model.',
      'Add the key of its service.',
    ])
    expect(
      texts(agent({post: {level: 'ask'}}, {...none, provider: 'local'}))
    ).toEqual(['Choose its model.'])
    expect(texts(agent({flipDraft: {level: 'ask'}}, none))).toEqual([])
  })

  test('a limit of iDNA a day for what it does alone, as the main process asks it', () => {
    const cases = [
      agent({post: {level: 'alone', limit: 1}}),
      agent({post: {level: 'alone', limit: 1, spendPerDay: 1}}),
      agent({post: {level: 'alone', limit: 1, spendPerDay: 0}}),
      agent({post: {level: 'alone', limit: 1}}, {budgetPerDay: 2}),
      agent(
        {post: {level: 'alone', limit: 1, spendPerDay: 1}},
        {budgetPerDay: 0}
      ),
      agent({post: {level: 'ask', limit: 1}}),
      agent({flipStory: {level: 'alone'}, flipSubmit: {level: 'alone'}}),
    ]
    expect(cases.map((one) => aloneWithoutLimit(one, catalog))).toEqual([
      ['post'],
      [],
      ['post'],
      [],
      ['post'],
      [],
      main.aloneWithoutLimit(cases[6]),
    ])
    cases.forEach((one) =>
      expect(aloneWithoutLimit(one, catalog)).toEqual(
        main.aloneWithoutLimit(one)
      )
    )
  })
})
