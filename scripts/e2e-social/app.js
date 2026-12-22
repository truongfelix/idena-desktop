// The real app for the end-to-end tests: its built interface in Electron, driven by Playwright against a stand-in node
// (node.js), with a Social scan already saved (seed.js). Run after `npm run build`; on Linux without a screen, under
// xvfb-run. A failed step leaves a picture of the window in IDENA_E2E_SHOTS, when given.

const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const electronPath = require('electron')
const {_electron: electron} = require('playwright-core')
const {createNode, makeAccounts} = require('./node')
const {CONTRACT, HEAD, socialSeed} = require('./seed')

const root = path.resolve(__dirname, '..', '..')
const WAIT_MS = 10 * 1000

/** Waits until `check` gives something true. */
async function until(check, what, limit = WAIT_MS) {
  const end = Date.now() + limit
  while (Date.now() < end) {
    // eslint-disable-next-line no-await-in-loop
    if (await check()) return
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => {
      setTimeout(resolve, 100)
    })
  }
  throw new Error(`waited in vain: ${what}`)
}

/**
 * Runs the `steps` ({what must work: how it is checked}) in their order, in the app started for them: `title` names
 * them in what is printed. A step gets {app, page, node, seed, people, folder, open, visit, chatWith}. `more` adds
 * accounts by name, `prepare({seed, node, people})` changes the saved data before the app reads it.
 */
async function runSteps(title, steps, {more = [], prepare = () => {}} = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'idena-e2e-'))
  const people = await makeAccounts([
    'me_tester',
    'alice',
    'bob',
    'stranger',
    ...more,
  ])
  const me = people.me_tester
  const node = createNode({
    me,
    accounts: people,
    contract: CONTRACT,
    head: HEAD,
  })
  const seed = socialSeed({me, ...people}, node)
  prepare({seed, node, people})
  const url = await node.listen()
  let app = null
  let failed = null
  try {
    app = await electron.launch({
      executablePath: electronPath,
      cwd: root,
      args: [
        // Chromium's sandbox does not run as root (a container).
        ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
        '.',
        `--user-data-dir=${folder}`,
      ],
      env: {...process.env, NODE_ENV: 'e2e', IDENA_E2E: '1', NODE_MOCK: url},
    })
    // A hidden window moves old saved data first (main/renderer-storage-migration.js), then closes.
    const mainWindow = () =>
      app.windows().find((window) => window.url().endsWith('/home'))
    await until(mainWindow, 'the main window', 30 * 1000)
    const page = mainWindow()
    page.setDefaultTimeout(WAIT_MS)
    const errors = []
    page.on('pageerror', (error) =>
      errors.push(error.stack || `${error.name}: ${error.message}`)
    )
    const ready = () =>
      page.waitForFunction(
        () => document.documentElement.dataset.idenaRendererReady === 'true'
      )
    await ready()

    // The node stays silent until the saved data is there: the app must not scan before it.
    const problems = await page.evaluate(async (entries) => {
      const social = {
        name: 'db',
        prefixes: [{name: 'social', options: {valueEncoding: 'json'}}],
      }
      const answers = []
      // eslint-disable-next-line no-await-in-loop
      for (const [key, value] of entries)
        answers.push(await window.database.put(social, key, value))
      return answers.filter(({ok}) => !ok)
    }, Object.entries(seed.db))
    assert.deepEqual(problems, [], 'the saved data is written')
    node.state.online = true

    // The app may be changing its page by itself (after a post is sent), which stops this move: it is asked again.
    const goTo = async (address) => {
      await page.goto(address).catch((error) => {
        if (!/ERR_ABORTED/.test(error.message)) throw error
        return page.goto(address)
      })
      await ready()
    }

    const origin = page.url().replace(/\/home$/, '')
    const context = {
      app,
      page,
      node,
      seed,
      people,
      folder,
      open: async (query) => {
        await goTo(`${origin}/social${query}`)
      },
      visit: async (screen) => {
        await goTo(`${origin}/${screen}`)
      },
      chatWith: (other) =>
        `?chat=${[me.address, other.address].sort().join('-')}`,
    }
    for (const [name, step] of Object.entries(steps)) {
      failed = name
      const started = Date.now()
      // eslint-disable-next-line no-await-in-loop
      await step(context)
      assert.equal(errors.join('\n'), '')
      console.log(`✓ ${name} (${((Date.now() - started) / 1000).toFixed(1)} s)`)
    }
    failed = null
    console.log(`${title} end-to-end tests passed.`)
  } catch (error) {
    console.error(`✗ ${failed ?? 'the app starts'}\n${error.stack}`)
    if (node.state.unknown.size > 0)
      console.error('Unknown node methods:', [...node.state.unknown].join(', '))
    const shots = process.env.IDENA_E2E_SHOTS
    if (shots && app) {
      fs.mkdirSync(shots, {recursive: true})
      await app
        .windows()[0]
        ?.screenshot({path: path.join(shots, 'failed.png')})
        .catch(() => {})
    }
    process.exitCode = 1
  } finally {
    // Closing the window only hides it: the app is told to end.
    if (app) {
      // Asked for now: Playwright does not give it once the app has ended.
      const child = app.process()
      const ended = new Promise((resolve) => {
        child.once('exit', resolve)
        setTimeout(resolve, 3000)
      })
      // It may end before it answers.
      app.evaluate(({app: running}) => running.exit(0)).catch(() => {})
      await ended
      child.kill('SIGKILL')
    }
    node.close()
    try {
      fs.rmSync(folder, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 100,
      })
    } catch (error) {
      // A helper process of the app may still be ending: the system clears its temporary folder.
      console.warn(`The test's folder stays: ${error.message}`)
    }
  }
}

module.exports = {runSteps, until, WAIT_MS}
