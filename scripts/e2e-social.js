#!/usr/bin/env node

// The Social screens in the real app (e2e-social/app.js says how it is run).

const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const {runSteps, until} = require('./e2e-social/app')
const {media} = require('./e2e-social/seed')

// The app looks for new blocks every 20 seconds away from the Social page.
const BLOCK_WAIT_MS = 45 * 1000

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
  'agents',
  'oracles/list',
  'oracles/new',
  'oracles/ads/list',
  'oracles/ads/new',
  'settings/general',
  'settings/node',
  'social',
  'social?view=settings',
  'social?view=contacts',
  'social?view=settings&tab=saved',
]

// On Linux the app opens an address with xdg-open: this one writes it down instead.
const toolsFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'idena-e2e-tools-'))
const openedFile = path.join(toolsFolder, 'opened')
fs.writeFileSync(
  path.join(toolsFolder, 'xdg-open'),
  `#!/bin/sh\necho "$1" >> '${openedFile}'\n`,
  {mode: 0o755}
)
process.env.PATH = `${toolsFolder}${path.delimiter}${process.env.PATH}`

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

  'a video plays in the feed once clicked, and stops out of view': async ({
    page,
    node,
    seed,
    open,
  }) => {
    await open('')
    const post = page.getByText('A short video')
    await post.scrollIntoViewIfNeeded()
    await page.getByLabel('Play the video').click()
    const plays = () =>
      page.evaluate(() => {
        const video = document.querySelector('video')
        return Boolean(video) && video.currentTime > 0
      })
    await until(plays, 'the video moves')
    assert(node.state.fetched.some((cid) => seed.files.clip.endsWith(cid)))
    assert(!page.url().includes('post='), 'the post itself is not opened')
    await page.evaluate(() => {
      const video = document.querySelector('video')
      video.loop = true
      video.play()
      video.style.marginTop = '5000px'
    })
    await until(
      () => page.evaluate(() => document.querySelector('video').paused),
      'the video is paused'
    )
  },

  'an address in a post opens the browser, not the post': async ({
    page,
    open,
  }) => {
    await open('')
    const link = page.getByRole('link', {name: 'idena.io/guide'})
    assert.equal(await link.getAttribute('href'), 'https://idena.io/guide')
    // Elsewhere than on Linux the browser itself would open.
    if (process.platform !== 'linux') return
    await link.click()
    await until(() => fs.existsSync(openedFile), 'the browser is asked')
    await until(
      () => fs.readFileSync(openedFile, 'utf8') === 'https://idena.io/guide\n',
      'the address is the one written'
    )
    assert(!page.url().includes('post='))
  },

  "an account's address in a post opens its profile": async ({
    page,
    open,
    people,
  }) => {
    await open('')
    const {address} = people.alice
    const link = page.locator(`button[title="${address.toLowerCase()}"]`)
    // By the name it claimed.
    await link.filter({hasText: '@alice'}).waitFor()
    await link.click()
    await page.waitForURL(new RegExp(`address=${address}`, 'i'))
    await page.getByRole('heading', {name: '@alice'}).waitFor()
  },

  'the contacts are in Social, and an invitation is sent from there': async ({
    page,
    node,
    open,
    people,
  }) => {
    const {alice, stranger} = people
    await page.evaluate(
      (receiver) =>
        window.invitesDb.addInvite({
          receiver,
          firstName: 'Ada',
          lastName: 'Lovelace',
          activated: true,
        }),
      alice.address
    )
    const identity = node.methods.dna_identity
    node.methods.dna_identity = (params) => ({
      ...identity(params),
      invites: 1,
    })
    node.methods.dna_sendInvite = () => ({
      hash: `0x${'9'.repeat(64)}`,
      receiver: stranger.address,
      key: 'the-code',
    })
    await open('?view=contacts')
    // The feed shows first, for a moment, with the same name on the posts.
    await page.getByRole('button', {name: 'Invite people'}).waitFor()
    // One name, kept in Social: moved from the invitation, and renamed from the contact.
    await page.getByRole('button', {name: 'Ada Lovelace'}).click()
    await page.getByRole('button', {name: 'Rename', exact: true}).click()
    await page.getByPlaceholder('Name', {exact: true}).fill('Countess')
    await page.getByRole('button', {name: 'Save', exact: true}).click()
    await page.getByText('@alice · Countess').first().waitFor()
    assert.equal(await page.getByText('Ada Lovelace').count(), 0)
    await page.getByRole('button', {name: 'Profile', exact: true}).click()
    await page.getByRole('heading', {name: '@alice'}).waitFor()
    await page.getByText('Countess').first().waitFor()
    const back = page.getByRole('button', {name: 'Back', exact: true})
    await back.click()
    await page.getByText('Delete contact').waitFor()
    await back.click()

    await page.getByRole('button', {name: 'Invite people'}).click()
    await page.getByLabel('Name', {exact: true}).fill('Grace')
    await page.getByRole('button', {name: 'Create invitation'}).click()
    await page.getByText('Delete contact').waitFor()
    await page.getByText('Grace').waitFor()
    // Back is the list, without the drawer.
    await back.click()
    await page.getByRole('button', {name: 'Grace'}).waitFor()
    assert.equal(await page.getByText('Create invitation').count(), 0)
    node.methods.dna_identity = identity
  },

  'the settings of Social open from the profile, and Back returns': async ({
    page,
    open,
  }) => {
    await open('?view=profile')
    await page.getByRole('button', {name: 'Social settings'}).click()
    await page.getByRole('button', {name: 'Hidden words 0'}).click()
    await page.getByPlaceholder('A word or phrase').fill('spam')
    await page.keyboard.press('Enter')
    await page.getByLabel('Remove spam').waitFor()
    await page.getByRole('button', {name: 'Back', exact: true}).click()
    await page.getByRole('button', {name: 'Hidden words 1'}).click()
    await page.getByLabel('Remove spam').click()
    await page.getByRole('button', {name: 'Back', exact: true}).click()
    await page.getByRole('button', {name: 'Export or import'}).click()
    await page.getByRole('button', {name: 'Export', exact: true}).waitFor()
    await page.getByRole('button', {name: 'Back', exact: true}).click()
    await page.getByRole('button', {name: 'Back', exact: true}).click()
    await page.getByText('(you)').waitFor()
  },

  'a post is saved, its link copied, and such a link opens it in the app':
    async ({app, page, node, open, seed}) => {
      await open(`?post=${seed.ids.named}`)
      await page.getByRole('button', {name: 'Back', exact: true}).waitFor()
      await page.getByText('Thanks @me_tester').waitFor()
      await page.getByRole('button', {name: 'Copy the link'}).click()
      await page.getByText('Copied', {exact: true}).waitFor()
      assert.equal(
        await app.evaluate(({clipboard}) => clipboard.readText()),
        `https://idena.social/post/${seed.ids.named}`
      )
      await page.getByRole('button', {name: 'Save the post'}).click()
      await page.getByRole('button', {name: 'Remove from saved'}).waitFor()
      // Kept after a reload, and opened from the profile.
      await open('?view=profile')
      await page.getByRole('button', {name: 'Saved posts'}).click()
      await page.getByText('Thanks @me_tester').click()
      await page.waitForURL(new RegExp(`post=${seed.ids.named}`))
      await page.getByRole('button', {name: 'Remove from saved'}).click()
      await page.getByRole('button', {name: 'Back', exact: true}).click()
      await page.getByText('Nothing is saved yet').waitFor()

      // The link to an answer, in a post: its thread opens, not the browser.
      const {answer, linking} = seed.ids
      await open(`?post=${linking}`)
      await page.getByRole('button', {name: 'Back', exact: true}).waitFor()
      await page.getByText(`idena.social/post/${answer}`).click()
      await page.waitForURL(new RegExp(`post=${seed.ids.mine}&focus=${answer}`))
      await page.getByText('Good answer').waitFor()
      assert.equal(node.state.unknown.size, 0)
    },

  'a draft is still there after the app starts again': async ({page, open}) => {
    const newPost = page.getByRole('button', {name: 'Post', exact: true})
    const box = page.locator('textarea')
    await open('')
    await newPost.click()
    await box.fill('Not finished')
    await page
      .locator('input[type=file][accept="image/*,video/*"]')
      .setInputFiles({
        name: 'tall.png',
        mimeType: 'image/png',
        buffer: media('tall.png'),
      })
    await page.getByText('Remove the image').waitFor()
    // Left at once: the last words are saved too.
    await box.fill('Not finished yet')
    await open('')
    await newPost.click()
    await page.getByText('This is your unfinished draft.').waitFor()
    assert.equal(await box.inputValue(), 'Not finished yet')
    await page.getByText('Remove the image').waitFor()
    await page.getByRole('button', {name: 'Discard it'}).click()
    assert.equal(await box.inputValue(), '')
    assert.equal(await page.getByText('Remove the image').count(), 0)
    await open('')
    await newPost.click()
    await box.waitFor()
    assert.equal(await page.getByText('unfinished draft').count(), 0)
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
    node,
    visit,
  }) => {
    await visit('flips/list')
    await page.getByText('No flips yet').waitFor()
    await page.getByRole('button', {name: 'New flip'}).waitFor()

    await visit('wallets')
    await page.getByText('No transactions').waitFor()

    const votings = node.methods.contract_oracleVotings
    delete node.methods.contract_oracleVotings
    await visit('oracles/list')
    await page.getByText('The votings could not be read').waitFor()
    const raw = page.getByText('contract_oracleVotings')
    assert.equal(await raw.isVisible(), false, 'the raw error is folded')
    await page.getByRole('button', {name: 'Details'}).click()
    await raw.waitFor()
    // The node answers again: an empty list is no failure.
    node.methods.contract_oracleVotings = votings
    await page.getByRole('button', {name: 'Try again'}).click()
    await page.getByText('There are no votings for you').waitFor()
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

  'a chosen language shows at once, then from the first text after a reload':
    async ({page, visit}) => {
      const language = page.locator('#language')
      const pageLanguage = () =>
        page.evaluate(() => document.documentElement.lang)
      await visit('settings/general')
      await page.getByText('My private key').waitFor()
      await language.selectOption('fr')
      await page.getByText('Ma clé privée').waitFor()
      assert.equal(await page.getByText('My private key').count(), 0)
      assert.equal(await pageLanguage(), 'fr')

      // Each text the page ever shows is looked at, from its first one.
      await page.addInitScript(() => {
        window.englishSeen = false
        new MutationObserver(() => {
          if (document.body?.textContent.includes('My private key'))
            window.englishSeen = true
        }).observe(document, {childList: true, subtree: true})
      })
      // The language's files, which come late here (its chunks have a number for a name).
      const chunks = /\/chunks\/\d+\.[\da-f]+\.js$/
      await page.route(chunks, async (route) => {
        await page.waitForTimeout(1000)
        await route.continue()
      })
      await visit('settings/general')
      await page.getByText('Ma clé privée').waitFor()
      await page.unroute(chunks)
      assert.equal(await page.evaluate(() => window.englishSeen), false)
      assert.equal(await language.inputValue(), 'fr')

      // They cannot be read: English, not an empty window.
      let refused = 0
      await page.route(chunks, (route) => {
        refused += 1
        return route.abort()
      })
      await visit('settings/general')
      await page.getByText('My private key').waitFor()
      assert.equal(refused, 2, 'the texts and the errors of one language')
      assert.equal(await pageLanguage(), 'en')
      assert(await page.evaluate(() => window.englishSeen), 'English is seen')
      await page.unroute(chunks)

      await visit('settings/general')
      await page.getByText('Ma clé privée').waitFor()
      await language.selectOption('en')
      await page.getByText('My private key').waitFor()
    },
}

runSteps('Social', steps).finally(() =>
  fs.rmSync(toolsFolder, {recursive: true, force: true})
)
