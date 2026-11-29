const os = require('os')
const path = require('path')
const fs = require('fs-extra')
const {
  internetLine,
  internetTools,
  normalizeInternet,
  normalizePage,
  pagesText,
  pagesToOpen,
} = require('./internet')
const {createAgent} = require('./agent')
const {createAgentProfiles, validationAgentSettings} = require('./profiles')
const {exportAgent, readAgentFile} = require('./agent-file')

// B-330: the pages an agent opens at each run, sent in the question (web fetch refuses a link only in the system
// text: url_not_in_prior_context, B-329's site test).

const ID = 'eeeeeeeeeeeeeeee'
const NUMBERS = 'https://www.the-numbers.com/weekend-box-office-chart'
const NETFLIX = 'https://www.netflix.com/tudum/top10'

describe('the pages to open, as saved (B-330)', () => {
  test('an https link to a named host, without its #part; anything else left out', () => {
    expect(normalizePage(` ${NUMBERS} `)).toBe(NUMBERS)
    expect(normalizePage('https://Example.com/a#top')).toBe(
      'https://example.com/a'
    )
    ;[
      'http://example.com/a',
      'example.com/a',
      'https://user:pw@example.com/',
      'https://localhost/a',
      'https://127.0.0.1/a',
      'ftp://example.com/a',
      42,
      '',
    ].forEach((value) => expect(normalizePage(value)).toBeNull())
  })

  test('each once, at most 10; absent before: none', () => {
    const many = Array.from({length: 12}, (_, i) => `https://example.com/${i}`)
    expect(
      normalizeInternet({mode: 'pages', pages: [NUMBERS, NUMBERS, ...many]})
        .pages
    ).toHaveLength(10)
    expect(normalizeInternet({mode: 'pages'}).pages).toEqual([])
    expect(normalizeInternet(undefined).pages).toEqual([])
  })

  test('opened only with Search and pages, and only inside its sites', () => {
    expect(pagesToOpen({mode: 'search', pages: [NUMBERS]})).toEqual({
      open: [],
      outside: [],
    })
    expect(pagesToOpen({mode: 'pages', pages: [NUMBERS]}).open).toEqual([
      NUMBERS,
    ])
    // Only these sites: a subdomain counts, a path must be inside the site's.
    const only = {
      mode: 'pages',
      sites: 'allow',
      list: ['the-numbers.com', 'netflix.com/tudum'],
      pages: [
        NUMBERS,
        NETFLIX,
        'https://www.netflix.com/browse',
        'https://x.org/',
      ],
    }
    expect(pagesToOpen(only)).toEqual({
      open: [NUMBERS, NETFLIX],
      outside: ['https://www.netflix.com/browse', 'https://x.org/'],
    })
    // Every site but these.
    expect(
      pagesToOpen({
        mode: 'pages',
        sites: 'block',
        list: ['netflix.com'],
        pages: [NUMBERS, NETFLIX],
      })
    ).toEqual({open: [NUMBERS], outside: [NETFLIX]})
    // A link holding an encoded slash is refused outright, in both modes.
    expect(normalizePage('https://example.com/blog%2F..%2Fprivate')).toBeNull()
    expect(normalizePage('https://example.com/private%5cdoc')).toBeNull()
    // A path with accents: typed or copied, the site matches; blocked the same way.
    ;['example.fr/café', 'example.fr/caf%C3%A9'].forEach((site) => {
      const page = 'https://example.fr/café/menu'
      expect(
        pagesToOpen({
          mode: 'pages',
          sites: 'allow',
          list: [site],
          pages: [page],
        }).open
      ).toEqual(['https://example.fr/caf%C3%A9/menu'])
      expect(
        pagesToOpen({
          mode: 'pages',
          sites: 'block',
          list: [site],
          pages: [page],
        }).open
      ).toEqual([])
    })
    // A site "netflix.com/tudum" does not take "netflix.com/tudumx".
    expect(
      pagesToOpen({
        mode: 'pages',
        sites: 'allow',
        list: ['netflix.com/tudum'],
        pages: ['https://netflix.com/tudumx'],
      }).open
    ).toEqual([])
  })

  test('web fetch may open its pages besides the ones it finds; the system text points to the list', () => {
    const internet = {mode: 'pages', pages: [NUMBERS, NETFLIX]}
    const [, fetch] = internetTools(internet, 3)
    expect(fetch).toMatchObject({name: 'web_fetch', max_uses: 5})
    expect(internetLine(internet, 3)).toContain('pages to open in this run')
    expect(internetLine({mode: 'pages'}, 3)).not.toContain(
      'pages to open in this run'
    )
    expect(pagesText([NUMBERS])).toBe(
      `Pages to open in this run with web fetch:\n- ${NUMBERS}`
    )
    expect(pagesText([])).toBe('')
  })

  test('the list travels in the agent file', () => {
    const {agent} = readAgentFile(
      exportAgent({
        name: 'Cine',
        provider: 'anthropic',
        model: 'm',
        actions: {},
        reads: {},
        events: [],
        schedule: {kind: 'manual', time: '09:00'},
        internet: {mode: 'pages', pages: [NUMBERS]},
        reportThresholds: {},
      })
    )
    // An import comes in with its internet Off (B-296), the list kept for when it is turned on.
    expect(agent.internet).toMatchObject({mode: 'off', pages: [NUMBERS]})
  })
})

describe('a run with pages to open (B-330)', () => {
  let dir
  let model
  const start = (internet) => {
    fs.writeJsonSync(path.join(dir, 'agents.json'), {
      v: 1,
      paused: false,
      agents: [
        {
          id: ID,
          name: 'Cine',
          enabled: true,
          provider: 'anthropic',
          model: 'm',
          instructions: 'Write the issue.',
          actions: {post: {level: 'ask', limit: 1}},
          internet,
        },
      ],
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
        has: () => true,
        hasAny: () => true,
        read: () => 'k',
        set: jest.fn(),
        clear: jest.fn(),
      },
      ask: model,
      now: () => new Date(2026, 11, 2, 9).getTime(),
    })
  }
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-open-pages-'))
    model = jest.fn(async () => '{"actions": []}')
  })
  afterEach(() => fs.removeSync(dir))

  test('its pages go in the question, after the text; one outside its sites is named in Activity, not sent', async () => {
    const agent = start({
      mode: 'pages',
      sites: 'allow',
      list: ['the-numbers.com'],
      pages: [NUMBERS, NETFLIX],
      perAnswer: 3,
      perDay: 10,
    })
    await agent.handle('planSocial', {agentId: ID, input: 'Social today'})
    const [, system, parts, options] = model.mock.calls[0]
    expect(parts[0].text).toBe('Social today')
    expect(parts[1]).toEqual({
      type: 'text',
      text: `Pages to open in this run with web fetch:\n- ${NUMBERS}`,
    })
    expect(system).not.toContain(NUMBERS)
    expect(options.tools[1]).toMatchObject({name: 'web_fetch', max_uses: 4})
    const activity = await agent.handle('activity', {agentId: ID})
    expect(
      activity.find(
        (line) => line.action === 'webSearch' && line.decision === 'off'
      ).detail
    ).toBe(`not opened, outside its sites: ${NETFLIX}`)
  })

  test('no tools (its searches a day used up): no pages sent, and Activity says they were not opened', async () => {
    const agent = start({mode: 'pages', pages: [NUMBERS], perDay: 0})
    await agent.handle('planSocial', {agentId: ID, input: 'x'})
    const [, , parts, options] = model.mock.calls[0]
    expect(parts).toHaveLength(1)
    expect(options.tools || []).toEqual([])
    const details = (await agent.handle('activity', {agentId: ID}))
      .filter((line) => line.action === 'webSearch')
      .map((line) => line.detail)
    expect(details).toContain(
      '1 page to open not opened: searches a day reached'
    )
  })

  test('a page outside its sites is named also when no tools go', async () => {
    const agent = start({
      mode: 'pages',
      sites: 'allow',
      list: ['example.com'],
      pages: [NETFLIX],
      perDay: 0,
    })
    await agent.handle('planSocial', {agentId: ID, input: 'x'})
    const details = (await agent.handle('activity', {agentId: ID}))
      .filter((line) => line.action === 'webSearch')
      .map((line) => line.detail)
    expect(details).toContain(`not opened, outside its sites: ${NETFLIX}`)
  })
})
