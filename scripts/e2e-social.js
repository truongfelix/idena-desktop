#!/usr/bin/env node

// The Social screens in the real app: its built interface in Electron, driven by Playwright against a stand-in node
// (e2e-social/node.js), with a scan already saved (e2e-social/seed.js). Run after `npm run build`; on Linux without a
// screen, under xvfb-run. A failed step leaves a picture of the window in IDENA_E2E_SHOTS, when given.

const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const electronPath = require('electron')
const {_electron: electron} = require('playwright-core')
const {createNode, makeAccounts} = require('./e2e-social/node')
const {CONTRACT, HEAD, media, socialSeed} = require('./e2e-social/seed')

const root = path.resolve(__dirname, '..')
const WAIT_MS = 10 * 1000
// The app looks for new blocks every 20 seconds away from the Social page.
const BLOCK_WAIT_MS = 45 * 1000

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

// What a screen reader needs to say what is on a screen: a name for each control, and the page's title and language.
const NAME_RULES = [
  'aria-allowed-attr',
  'button-name',
  'document-title',
  'html-has-lang',
  'image-alt',
  'input-button-name',
  'label',
  'link-name',
  'select-name',
]
const SCREENS = [
  'home',
  'wallets',
  'flips/list',
  'contacts',
  'agents',
  'oracles/list',
  'adn/list',
  'adn/new',
  'settings/general',
  'settings/node',
  'social',
]

/** Each step: what must work, and how it is checked, in this order. */
const steps = {
  'the feed shows a gallery, and a video by its cover alone': async ({
    page,
    node,
    seed,
    open,
  }) => {
    await open('')
    await page.getByText('Three pictures').waitFor()
    await until(
      async () => (await page.getByLabel('Open the picture').count()) === 3,
      'the three pictures'
    )
    await page.getByText('A short video').scrollIntoViewIfNeeded()
    await until(
      () => node.state.fetched.some((cid) => seed.files.cover.endsWith(cid)),
      'the cover is fetched'
    )
    assert(
      !node.state.fetched.some((cid) => seed.files.clip.endsWith(cid)),
      'the video itself is not fetched in the feed'
    )
  },

  'a picture opens over the window, moves with the arrows and is saved':
    async ({app, page, folder}) => {
      const saved = path.join(folder, 'saved.png')
      await app.evaluate(({session}, file) => {
        session.defaultSession.once('will-download', (_event, item) =>
          item.setSavePath(file)
        )
      }, saved)
      await page.getByLabel('Open the picture').first().click()
      await page.getByText('1 / 3').waitFor()
      await page.keyboard.press('ArrowRight')
      await page.getByText('2 / 3').waitFor()
      await page.getByLabel('Save the picture').click()
      await until(
        () =>
          fs.existsSync(saved) &&
          fs.readFileSync(saved).equals(media('tall.png')),
        'the saved file is the picture'
      )
      await page.keyboard.press('Escape')
      await page.getByText('2 / 3').waitFor({state: 'detached'})
    },

  'a video plays in its thread': async ({page, open, seed}) => {
    await open(`?post=${seed.ids.video}`)
    await page.getByLabel('Play the video').click()
    await until(
      () =>
        page.evaluate(() => document.querySelector('video').currentTime > 0),
      'the video moves'
    )
  },

  'a mention is a notification, with its own switch': async ({page, open}) => {
    await open('?view=notifications')
    await page.getByText('mentioned you').waitFor()
    // The answer that also names the account stays an answer.
    assert.equal(await page.getByText('mentioned you').count(), 1)
    await page.getByText('replied to your post').waitFor()
    await page.getByRole('button', {name: 'Mentions', exact: true}).waitFor()
    await page.getByText('mentioned you').click()
    await page.waitForURL(/post=/)
  },

  'a mention in a new block is announced': async ({
    page,
    node,
    open,
    people,
  }) => {
    await open('')
    await page.getByText('Three pictures').waitFor()
    const notice = page.getByText('@bob mentioned you', {exact: true})
    assert.equal(await notice.count(), 0, 'nothing is announced before it')
    node.minePost({
      id: 900,
      author: people.bob,
      message: 'Is @me_tester around?',
    })
    await notice.waitFor({timeout: BLOCK_WAIT_MS})
    await page.getByText('Is @me_tester around?').waitFor()
  },

  'a private picture is opened with its password': async ({
    page,
    open,
    chatWith,
    people,
  }) => {
    await open(chatWith(people.alice))
    await page.getByText('Here it is').waitFor()
    await until(
      () =>
        page.evaluate(() =>
          Array.from(document.querySelectorAll('[data-message] img')).some(
            ({naturalWidth, naturalHeight}) =>
              naturalWidth === 300 && naturalHeight === 500
          )
        ),
      'the picture is drawn'
    )
  },

  'a like shows on its message, and one is sent as the website does': async ({
    page,
    node,
    open,
    chatWith,
    people,
  }) => {
    const row = (words) =>
      page.locator('[data-message]').filter({hasText: words})
    await row('Do you have the picture?')
      .getByLabel('Liked by @alice')
      .waitFor()
    // Not a message of its own.
    assert.equal(await page.locator('[data-message]').count(), 2)

    // In a public conversation, where what is sent can be read here.
    await open(chatWith(people.alice).replace('chat=', 'chat=public:'))
    const message = row('Hello everyone')
    await message.hover()
    await message.getByRole('button', {name: 'Like', exact: true}).click()
    await page
      .getByRole('dialog')
      .getByRole('button', {name: 'Send', exact: true})
      .click()
    await message.getByLabel('Liked by You').waitFor()
    assert.equal(
      await message.getByRole('button', {name: 'Like', exact: true}).count(),
      0,
      'it is not liked twice'
    )
    const {args} = node.state.sent.find(({method}) => /message/i.test(method))
    const content = args
      .map(({value}) => Buffer.from(String(value).slice(2), 'hex'))
      .find((bytes) => bytes.includes('replyToMessageId'))
    assert(
      content.includes('"text":"❤️","replyToMessageId":"5"'),
      'the heart alone, answering the message'
    )
    await open(chatWith(people.alice))
  },

  'typing @ offers names, and a private message is sent sealed': async ({
    page,
    node,
  }) => {
    const box = page.locator('textarea')
    await box.pressSequentially('hello @bo')
    await page.getByRole('option').filter({hasText: '@bob'}).waitFor()
    await page.keyboard.press('Enter')
    assert.equal(await box.inputValue(), 'hello @bob ')
    await page.getByRole('button', {name: 'Send', exact: true}).click()
    await page
      .getByRole('dialog')
      .getByRole('button', {name: 'Send', exact: true})
      .click()
    await until(
      () => node.state.sent.some(({method}) => method === 'sendMessage'),
      'the message is sent'
    )
    const {args} = node.state.sent.find(({method}) => method === 'sendMessage')
    assert(
      !Buffer.from(args[1].value.slice(2), 'hex').includes('hello'),
      'the text is not readable in the call'
    )
  },

  "a stranger's sound is fetched only after a click": async ({
    page,
    node,
    open,
    chatWith,
    people,
  }) => {
    await open(chatWith(people.stranger))
    const ask = page.getByText('A sound. Click to show it.')
    await ask.waitFor()
    const before = node.state.fetched.length
    await ask.click()
    await page.getByLabel('Play', {exact: true}).waitFor()
    assert(node.state.fetched.length > before)
  },

  'a video and a dropped picture are posted, the video with a cover': async ({
    page,
    node,
    open,
  }) => {
    await open('')
    await page.getByRole('button', {name: 'Post', exact: true}).click()
    const box = page.locator('textarea')
    await box.fill('From the test')
    await page
      .locator('input[type=file][accept="image/*,video/*"]')
      .setInputFiles({
        name: 'clip.webm',
        mimeType: 'video/webm',
        buffer: media('clip.webm'),
      })
    await page.getByText('Cover in the feed').waitFor()
    await box.evaluate((element, base64) => {
      const data = new DataTransfer()
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
      data.items.add(new File([bytes], 'tall.png', {type: 'image/png'}))
      element.dispatchEvent(
        new DragEvent('drop', {
          dataTransfer: data,
          bubbles: true,
          cancelable: true,
        })
      )
    }, media('tall.png').toString('base64'))
    await page.getByText('Remove the image').waitFor()
    await page.getByRole('button', {name: 'Post', exact: true}).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByText("Storing the video's cover").waitFor()
    await dialog.getByRole('button', {name: 'Send', exact: true}).click()
    await until(
      () => node.state.sent.some(({method}) => method === 'makePost'),
      'the post is sent'
    )
    const {args} = node.state.sent.find(({method}) => method === 'makePost')
    const post = JSON.parse(args[0].value)
    assert.equal(post.message, 'From the test')
    assert.deepEqual(post.mediaType, ['video/webm', 'image/webp'])
    assert.match(post.mediaCover[0], /^ipfs:\/\/bafkrei/)
    assert.equal(post.mediaCover[1], '')
    // The video, its cover and the picture.
    assert.equal(node.state.stored.length, 3)
  },

  'an empty page says what it is for, a failed one says so plainly': async ({
    page,
    visit,
  }) => {
    await visit('flips/list')
    await page.getByText('No flips yet').waitFor()
    await page.getByRole('button', {name: 'New flip'}).waitFor()

    await visit('wallets')
    await page.getByText('No transactions').waitFor()

    // The stand-in node has no votings method.
    await visit('oracles/list')
    await page.getByText('The votings could not be read').waitFor()
    const raw = page.getByText('contract_oracleVotings')
    assert.equal(await raw.isVisible(), false, 'the raw error is folded')
    await page.getByRole('button', {name: 'Details'}).click()
    await raw.waitFor()
  },

  'each control of each screen has a name': async ({page, visit}) => {
    const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
    for (const screen of SCREENS) {
      await visit(screen)
      await page.locator('a[href="/settings/general"]').first().waitFor()
      // My Idena may greet with a dialog: what is under it is hidden from screen readers while it is open.
      if (screen === 'home') {
        await page.getByRole('dialog').waitFor()
        await page.keyboard.press('Escape')
        await page.getByRole('dialog').waitFor({state: 'detached'})
      }
      await page.evaluate(axe)
      const found = await page.evaluate(
        async (values) =>
          (
            await window.axe.run(document, {runOnly: {type: 'rule', values}})
          ).violations.flatMap(({id, nodes}) =>
            nodes.map(({html}) => `${id}: ${html}`)
          ),
        NAME_RULES
      )
      assert.deepEqual(found, [], `controls without a name on ${screen}`)
    }
  },
}

async function main() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'idena-e2e-social-'))
  const people = await makeAccounts(['me_tester', 'alice', 'bob', 'stranger'])
  const me = people.me_tester
  const node = createNode({
    me,
    accounts: people,
    contract: CONTRACT,
    head: HEAD,
  })
  const seed = socialSeed({me, ...people}, node)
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
    console.log('Social end-to-end tests passed.')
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

main()
