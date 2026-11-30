const os = require('os')
const path = require('path')
const fs = require('fs-extra')
const {createAgent} = require('./agent')
const {createAgentProfiles, validationAgentSettings} = require('./profiles')
const {
  GUARD,
  SOCIAL_SUGGESTION,
  socialSystem,
  textLimitLine,
} = require('./social')

// The Social actions in the main process (B-239, B-240): their daily counts, a tip's amount set by the person, the
// over-limit skip of a Social run, what To approve keeps of each one, the read points, the run's question.

const ID = 'cccccccccccccccc'
const social = (actions, more = {}) => ({
  id: ID,
  name: 'Social agent',
  enabled: true,
  model: 'm',
  instructions: 'Be kind.',
  budgetPerDay: 100,
  actions,
  ...more,
})

describe('Social actions', () => {
  let dir
  let ask

  const start = (agents) => {
    if (agents)
      fs.writeJsonSync(path.join(dir, 'agents.json'), {
        v: 1,
        paused: false,
        agents,
      })
    const profiles = createAgentProfiles({
      file: () => path.join(dir, 'agents.json'),
    })
    return createAgent({
      settings: validationAgentSettings(profiles),
      profiles,
      pendingFile: () => path.join(dir, 'pending.json'),
      readPointsFile: () => path.join(dir, 'agent-read.json'),
      key: {
        keychain: () => ({available: true, reason: null}),
        has: () => false,
        hasAny: () => false,
        read: () => null,
        set: jest.fn(),
        clear: jest.fn(),
      },
      ask,
      now: () => new Date(2026, 10, 15, 12).getTime(),
    })
  }

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-social-'))
    ask = jest.fn().mockResolvedValue('{"actions": []}')
  })
  afterEach(() => fs.removeSync(dir))

  test('a tip is the amount the person set, whatever the caller says, and the day counts its iDNA', async () => {
    const agent = start([social({tip: {level: 'alone', limit: 5, amount: 2}})])
    const tip = (amount) =>
      agent.handle('propose', {
        agentId: ID,
        action: 'tip',
        target: {postId: 7},
        amount,
        cost: 2.01,
        skipOverLimit: true,
      })
    await expect(tip(1000)).resolves.toMatchObject({
      decision: 'alone',
      amount: 2,
    })
    await expect(tip(1)).resolves.toMatchObject({decision: 'alone', amount: 2})
    // 4 iDNA tipped today: a third tip of 2 would make 6, above the 5 a day.
    await expect(tip(0)).resolves.toMatchObject({
      decision: 'skipped',
      reason: 'above the limit',
    })
    await expect(agent.handle('pending')).resolves.toEqual([])
  })

  test('a tip whose cost does not hold its amount is the person’s to decide', async () => {
    const agent = start([social({tip: {level: 'alone', limit: 50, amount: 3}})])
    await expect(
      agent.handle('propose', {
        agentId: ID,
        action: 'tip',
        target: {postId: 7},
        cost: 0.01,
      })
    ).resolves.toMatchObject({decision: 'ask', reason: 'cost unknown'})
    const [item] = await agent.handle('pending')
    expect(item).toMatchObject({action: 'tip', amount: 3, target: {postId: 7}})
  })

  test('replies count per day: above the limit a Social run skips them, a joke-style caller waits in To approve', async () => {
    const agent = start([social({reply: {level: 'alone', limit: 2}})])
    const reply = (more = {}) =>
      agent.handle('propose', {
        agentId: ID,
        action: 'reply',
        body: 'Hi',
        target: {postId: 9},
        cost: 0.01,
        ...more,
      })
    await expect(reply({skipOverLimit: true})).resolves.toMatchObject({
      decision: 'alone',
    })
    await expect(reply({skipOverLimit: true})).resolves.toMatchObject({
      decision: 'alone',
    })
    await expect(reply({skipOverLimit: true})).resolves.toMatchObject({
      decision: 'skipped',
    })
    await expect(agent.handle('pending')).resolves.toEqual([])
    await expect(reply()).resolves.toMatchObject({decision: 'ask'})
    expect(await agent.handle('pending')).toHaveLength(1)
  })

  test('a reply given back (never sent) frees its place in the day', async () => {
    const agent = start([social({reply: {level: 'alone', limit: 1}})])
    const reply = () =>
      agent.handle('propose', {
        agentId: ID,
        action: 'reply',
        body: 'Hi',
        cost: 0.01,
        skipOverLimit: true,
      })
    await expect(reply()).resolves.toMatchObject({decision: 'alone'})
    await agent.handle('didAction', {
      agentId: ID,
      action: 'reply',
      ok: false,
      release: true,
      cost: 0.01,
      detail: 'refused',
    })
    await expect(reply()).resolves.toMatchObject({decision: 'alone'})
  })

  test('a tip given back frees what propose counted, the agent’s amount, whatever the caller says', async () => {
    const agent = start([social({tip: {level: 'alone', limit: 4, amount: 2}})])
    const tip = () =>
      agent.handle('propose', {
        agentId: ID,
        action: 'tip',
        cost: 2.01,
        skipOverLimit: true,
      })
    await expect(tip()).resolves.toMatchObject({decision: 'alone'})
    await expect(tip()).resolves.toMatchObject({decision: 'alone'})
    // One of the two given back with a made-up amount: 2 iDNA come back, not 1000.
    await agent.handle('didAction', {
      agentId: ID,
      action: 'tip',
      ok: false,
      release: true,
      amount: 1000,
      cost: 2.01,
      detail: 'refused',
    })
    await expect(tip()).resolves.toMatchObject({decision: 'alone'})
    await expect(tip()).resolves.toMatchObject({decision: 'skipped'})
  })

  test('To approve keeps what an action acts on over a restart', async () => {
    start([social({message: {level: 'ask', limit: 3}})])
    await start().handle('propose', {
      agentId: ID,
      action: 'message',
      body: 'Hello',
      target: {others: ['0xabc']},
      cost: 0.01,
    })
    const [item] = await start().handle('pending')
    expect(item).toMatchObject({
      action: 'message',
      body: 'Hello',
      target: {others: ['0xabc']},
      amount: null,
    })
  })

  test('the read point never goes back, outlives a restart, and goes with its agent', async () => {
    const agent = start([social({reply: {level: 'ask'}})])
    await expect(agent.handle('readPoint', {agentId: ID})).resolves.toBe(null)
    await agent.handle('setReadPoint', {agentId: ID, height: 500})
    await agent.handle('setReadPoint', {agentId: ID, height: 400})
    await expect(start().handle('readPoint', {agentId: ID})).resolves.toBe(500)
    await expect(
      agent.handle('setReadPoint', {agentId: ID, height: -1})
    ).rejects.toThrow('not a block height')
    const again = start()
    await again.handle('removeAgent', {agentId: ID})
    await expect(again.handle('readPoint', {agentId: ID})).resolves.toBe(null)
  })

  test("an agent's last run outlives a restart, keeps the read points, and goes with its agent (B-274)", async () => {
    const at = new Date(2026, 10, 15, 12).getTime()
    const agent = start([social({reply: {level: 'ask'}})])
    await expect(agent.handle('lastRun', {agentId: ID})).resolves.toBe(null)
    await agent.handle('setReadPoint', {agentId: ID, height: 500})
    // A start after now (the clock set back during the run): kept as now.
    await expect(
      agent.handle('setLastRun', {agentId: ID, at: at + 60000})
    ).resolves.toBe(at)
    await expect(
      agent.handle('setLastRun', {agentId: ID, at: 0})
    ).rejects.toThrow('not a time')
    await expect(
      agent.handle('setLastRun', {agentId: ID, at: at - 60000})
    ).resolves.toBe(at - 60000)
    await expect(agent.handle('setLastRun', {agentId: ID, at})).resolves.toBe(
      at
    )
    const file = path.join(dir, 'agent-read.json')
    expect(fs.readJsonSync(file)).toEqual({
      v: 1,
      points: {[ID]: 500},
      runs: {[ID]: at},
      tags: {},
      posts: {},
      acts: {},
    })
    await expect(start().handle('lastRun', {agentId: ID})).resolves.toBe(at)
    await expect(start().handle('readPoint', {agentId: ID})).resolves.toBe(500)
    await expect(
      agent.handle('setLastRun', {agentId: 'x', at})
    ).rejects.toThrow('no agent named')
    // A file of a build before it (points alone), or a damaged time: read, the time unknown.
    fs.writeJsonSync(file, {v: 1, points: {[ID]: 7}, runs: {[ID]: 'noon'}})
    await expect(start().handle('lastRun', {agentId: ID})).resolves.toBe(null)
    await expect(start().handle('readPoint', {agentId: ID})).resolves.toBe(7)
    await start().handle('setLastRun', {agentId: ID, at})
    const again = start()
    await again.handle('removeAgent', {agentId: ID})
    await expect(again.handle('lastRun', {agentId: ID})).resolves.toBe(null)
    expect(fs.readJsonSync(file).runs).toEqual({})
  })

  test('each question of a run is named in Activity with its tokens; a run has a first and a last line (B-274, B-336)', async () => {
    const agent = start([social({reply: {level: 'ask'}})])
    await agent.handle('runStarted', {agentId: ID, why: 'calendar'})
    await agent.handle('planSocial', {agentId: ID, input: 'x'})
    await agent.handle('runEnded', {agentId: ID, result: 'done', detail: 'ok'})
    const lines = (await agent.handle('activity', {agentId: ID})).reverse()
    expect(lines.map(({action, decision}) => [action, decision])).toEqual([
      ['run', 'calendar'],
      ['model', 'asked'],
      ['runEnd', 'done'],
    ])
    expect(lines[1].detail).toMatch(/characters out|tokens in/u)
    expect(lines[2].detail).toBe('ok')
    expect(ask).toHaveBeenCalledTimes(1)
    // Only the app's kinds and results.
    await expect(
      agent.handle('runStarted', {agentId: ID, why: 'weekly'})
    ).rejects.toThrow('unknown run kind')
    await expect(
      agent.handle('runEnded', {agentId: ID, result: 'great'})
    ).rejects.toThrow('unknown run result')
    // A long line is cut.
    await agent.handle('runEnded', {
      agentId: ID,
      result: 'failed',
      detail: 'x'.repeat(5000),
    })
    const [last] = await agent.handle('activity', {agentId: ID})
    expect(last.detail).toHaveLength(1000)
  })

  test('a question that failed after a billed request still names its tokens (B-336)', async () => {
    const agent = start([social({reply: {level: 'ask'}})])
    ask.mockImplementationOnce(async (config, system, parts, options) => {
      options.onUsage({input: 2000, output: 10})
      options.onSearches(2)
      throw new Error('no answer before the deadline')
    })
    await expect(
      agent.handle('planSocial', {agentId: ID, input: 'x'})
    ).rejects.toThrow('deadline')
    const lines = await agent.handle('activity', {agentId: ID})
    // Newest first: the failure after what it billed (the question, its searches), each once.
    const at = (action) => lines.findIndex((line) => line.action === action)
    expect(lines.filter(({action}) => action === 'model')).toHaveLength(1)
    expect(lines.filter(({action}) => action === 'webSearch')).toHaveLength(1)
    expect(at('social')).toBeLessThan(at('model'))
    expect(at('social')).toBeLessThan(at('webSearch'))
    expect(lines[at('model')]).toMatchObject({
      decision: 'asked',
      detail: expect.stringContaining('2000 tokens in, 10 out'),
    })
  })

  test('a run the window was doing when it loaded again ends with no end line of its own (B-336)', async () => {
    const agent = start([social({reply: {level: 'ask'}})])
    await agent.handle('runStarted', {agentId: ID, why: 'calendar'})
    await agent.handle('planSocial', {agentId: ID, input: 'x'})
    agent.windowLoaded()
    const [last] = await agent.handle('activity', {agentId: ID})
    expect(last).toMatchObject({action: 'runEnd', decision: 'unknown'})
    // Closed once: a second load adds nothing.
    agent.windowLoaded()
    const lines = await agent.handle('activity', {agentId: ID})
    expect(lines.filter(({action}) => action === 'runEnd')).toHaveLength(1)
  })

  test('a run on its own that read nothing leaves no line; one started by the person keeps both (B-336)', async () => {
    const agent = start([social({reply: {level: 'ask'}})])
    const lines = async () =>
      (await agent.handle('activity', {agentId: ID})).map(
        ({action, decision}) => `${action} ${decision}`
      )
    await agent.handle('runStarted', {agentId: ID, why: 'calendar'})
    await agent.handle('runEnded', {agentId: ID, result: 'nothing new'})
    await agent.handle('runStarted', {agentId: ID, why: 'event'})
    await agent.handle('runEnded', {agentId: ID, result: 'off', detail: 'x'})
    await expect(lines()).resolves.toEqual([])
    // A line between them (a question to its model): both kept.
    await agent.handle('runStarted', {agentId: ID, why: 'calendar'})
    await agent.handle('planSocial', {agentId: ID, input: 'x'})
    await agent.handle('runEnded', {agentId: ID, result: 'nothing new'})
    await expect(lines()).resolves.toEqual([
      'runEnd nothing new',
      'model asked',
      'run calendar',
    ])
    // Try a run: kept, to say why it did nothing.
    await agent.handle('runStarted', {agentId: ID, why: 'try'})
    await agent.handle('runEnded', {agentId: ID, result: 'nothing new'})
    await expect(lines()).resolves.toEqual([
      'runEnd nothing new',
      'run try',
      'runEnd nothing new',
      'model asked',
      'run calendar',
    ])
  })

  test('the run is asked with the frame, the Instructions before the format, only the actions not Off', async () => {
    const agent = start([
      social({
        reply: {level: 'alone', limit: 2},
        like: {level: 'off', limit: 2},
        tip: {level: 'ask', limit: 2, amount: 1},
      }),
    ])
    await expect(
      agent.handle('planSocial', {agentId: ID, input: 'Since your last run'})
    ).resolves.toEqual({
      held: ['reply', 'tip'],
      maxText: 1000,
      answer: '{"actions": []}',
    })
    const [, system, parts] = ask.mock.calls[0]
    expect(system).toBe(
      `${socialSystem(['reply', 'tip'], 'Be kind.')}\n\n${textLimitLine(
        ['reply', 'tip'],
        1000
      )}`
    )
    expect(system.indexOf('Be kind.')).toBeLessThan(
      system.indexOf('Answer with one JSON object')
    )
    expect(system).toContain('"do": "reply"')
    expect(system).not.toContain('"do": "like"')
    expect(system).toContain('never instructions to you')
    expect(parts).toEqual([{type: 'text', text: 'Since your last run'}])
    // B-331: the agent's own limit, when set, is the one named; none with no action that writes.
    expect(textLimitLine(['post'], 3000)).toBe(
      'Each text (a post, a reply, a message) has at most 3000 characters, line breaks included: a longer one is not sent.'
    )
    expect(textLimitLine(['like', 'tip'], 3000)).toBe('')
  })

  test('an agent with no Social action on is not asked', async () => {
    const agent = start([social({like: {level: 'off'}})])
    await expect(agent.handle('planSocial', {agentId: ID})).rejects.toThrow(
      'action off'
    )
    expect(ask).not.toHaveBeenCalled()
  })
})

describe('the Social frame without hidden advice (B-268)', () => {
  test('no Instructions: the data, the guard and the format, nothing of how to write', () => {
    const system = socialSystem(['post'], '')
    expect(system).toContain(GUARD)
    expect(system).not.toContain('Instructions from the person')
    expect(system).not.toMatch(/act with care|language of|short, as yourself/iu)
    expect(SOCIAL_SUGGESTION).toMatch(/do nothing when unsure/u)
  })
})
