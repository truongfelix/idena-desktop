#!/usr/bin/env node

// Takes the README's pictures (.github/screenshots) from the built app and the stand-in node of the end-to-end tests:
// npm run build && npm run screenshots (on Linux without a screen, under xvfb-run). The people and posts are made up.

const fs = require('fs')
const path = require('path')
const {runSteps} = require('./e2e-social/app')

const root = path.resolve(__dirname, '..')
const folder = path.join(root, '.github', 'screenshots')
const WINDOW = {width: 1180, height: 760}

const picture = (name) =>
  fs.readFileSync(path.join(root, 'renderer/public/static/flips', name))

/** The feed: these posts in place of the tests' own, the first one the newest. */
function writePosts({seed, node, people}) {
  const [model] = seed.db.cacheV17.posts
  const {me_tester: me, mira, leo, sana} = people
  // `answers`: the number, here, of the post it answers.
  const posts = [
    [me, 'Validated again, six in a row. See you at the next one!', 7200],
    [
      leo,
      'My first flip with the new editor: a cat, some flowers, a happy end.',
      5400,
      '8-thumbs-up/3.jpg',
    ],
    [sana, 'The cat is perfect. Is it yours?', 5000, null, 2],
    [
      mira,
      'Congratulations! Same here, with my sister this time.',
      3600,
      null,
      1,
    ],
    [
      mira,
      'Firewood for the winter is in. The node runs in the same shed, and keeps it warm.',
      900,
      '6-unrelated-stories/1.jpg',
    ],
  ]
  const {time, height} = model
  const now = Math.floor(Date.now() / 1000)
  seed.db.cacheV17.posts = posts.map(
    ([author, message, ago, file, answers], i) => {
      const {media, mediaType, cover, more, ...post} = model
      return {
        ...post,
        id: i + 1,
        hash: `0x${String(i + 1).padStart(64, 'e')}`,
        time: now - ago,
        height: height + Math.round((now - ago - time) / 20),
        author: author.address,
        message,
        replyTo: answers ? String(answers) : '',
        hasMedia: Boolean(file),
        media: file ? node.addFile(picture(file.replace('', ''))) : '',
        mediaType: file ? 'image/jpeg' : '',
      }
    }
  )
  const [mailbox] = Object.keys(seed.db).filter((key) =>
    key.startsWith('messages-')
  )
  seed.db[mailbox].messages = []
}

function addVotings({node, people}) {
  node.addVoting({
    contractAddress: '0x5c1f03b2e97d48a6c0d1b7f4839e2a65d0c7be14',
    title: 'Did it rain in Lisbon on 20 December 2026?',
    desc: 'Answer with the record of the national weather service for that day.',
    options: ['Yes', 'No'],
    author: people.leo.address,
    voteProofsCount: 41,
    votesCount: 41,
  })
  node.addVoting({
    contractAddress: '0xe80a47d95b3c16f2a4d7096be1583cf2947ad60b',
    title: 'Which topic should the next community call start with?',
    desc: 'A poll: every answer is paid the same.',
    options: ['Flips', 'Nodes at home', 'Idena Social'],
    author: people.mira.address,
    voteProofsCount: 17,
    votesCount: 17,
    winnerThreshold: 100,
  })
}

const EPOCH = 161

/** The last validations of the account, newest first: the points of each and what it earned. */
const history = (address) => ({
  address,
  own: true,
  epoch: EPOCH,
  ceremoniesComplete: true,
  scores: [],
  epochs: [
    [6, '58.4'],
    [5.5, '55.1'],
    [6, '57.9'],
    [5, '49.6'],
  ].map(([point, earned], i) => ({
    epoch: EPOCH - 1 - i,
    ceremony: {
      height: 11880000 - i * 60000,
      time: Math.floor(Date.now() / 1000) - (10 + i * 14) * 86400,
    },
    validated: true,
    summary: {
      epoch: EPOCH - 1 - i,
      validationFailed: false,
      participated: true,
      prevState: 'Human',
      state: 'Human',
      missed: false,
      madeFlips: 3,
      shortAnswers: {point, flipsCount: 6},
      rewards: {staking: {earned, missed: '0'}},
    },
    transactions: {sent: 6, flips: 3, shortAnswers: true, longAnswers: true},
  })),
})

function prepare(context) {
  const {node, people} = context
  people.me_tester.name = 'nora'
  writePosts(context)
  addVotings(context)
  const {dna_identity: identity, dna_getBalance: balance} = node.methods
  node.methods.dna_identity = (params) => ({
    ...identity(params),
    stake: '1250',
    age: 64,
    online: true,
  })
  node.methods.dna_getBalance = () => ({
    ...balance(),
    balance: '842.5',
    stake: '1250',
  })
  node.methods.dna_identityHistory = ([address]) => history(address)
  // What the yearly return of the stake is worked out from: large stakes, so that the picture promises nothing.
  node.methods.dna_identities = () =>
    Array.from({length: 900}, (_, i) => ({
      address: `0x${String(i).padStart(40, '1')}`,
      state: 'Human',
      stake: String(100000 + i * 1000),
      online: i % 3 === 0,
      delegatee: null,
    }))
  node.methods.bcn_blockAt = ([height]) => ({
    height,
    timestamp: Math.floor(Date.now() / 1000) - (node.state.head - height) * 20,
    isEmpty: false,
  })
  node.methods.net_peers = () => Array.from({length: 11}, () => ({}))
}

const SCREENS = {
  home: 'home',
  social: 'social',
  oracles: 'oracles/list',
}

runSteps(
  'Screenshots:',
  {
    'the pictures are taken': async ({page, visit}) => {
      fs.mkdirSync(folder, {recursive: true})
      const session = await page.context().newCDPSession(page)
      await session.send('Emulation.setDeviceMetricsOverride', {
        ...WINDOW,
        deviceScaleFactor: 2,
        mobile: false,
      })
      // The home page's first questions, answered once.
      await visit('home')
      // eslint-disable-next-line no-await-in-loop
      for (const name of ['Not now', 'Later', 'Close'])
        await page.getByRole('button', {name, exact: true}).click()
      for (const colorScheme of ['light', 'dark']) {
        // eslint-disable-next-line no-await-in-loop
        await page.emulateMedia({colorScheme})
        for (const [name, screen] of Object.entries(SCREENS)) {
          // eslint-disable-next-line no-await-in-loop
          await visit(screen)
          // The pictures and names come after the page.
          // eslint-disable-next-line no-await-in-loop
          await page.waitForTimeout(2500)
          const {data} =
            // eslint-disable-next-line no-await-in-loop
            await session.send('Page.captureScreenshot', {
              format: 'webp',
              quality: 90,
            })
          fs.writeFileSync(
            path.join(folder, `${name}-${colorScheme}.webp`),
            Buffer.from(data, 'base64')
          )
        }
      }
    },
  },
  {more: ['mira', 'leo', 'sana'], prepare}
)
