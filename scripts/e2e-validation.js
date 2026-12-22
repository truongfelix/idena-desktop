#!/usr/bin/env node

// A validation in the real app (e2e-social/app.js says how it is run), from the node calling the short session to the
// results: the flips are shown as the node gives them, and the answers it gets are the person's.

const assert = require('assert')
const fs = require('fs')
const {encode} = require('rlp')
const {runSteps, until} = require('./e2e-social/app')

const LEFT = 1
const RIGHT = 2
const SHORT_SESSION_S = 120
const [REPORTED, GRADE_D, GRADE_A] = [1, 2, 5]

/** A blank picture `width` pixels wide: the width tells the pictures apart on the screen. */
function picture(width) {
  const height = 30
  const row = Math.ceil((width * 3) / 4) * 4
  const bytes = Buffer.alloc(54 + row * height, 0xaa)
  bytes.fill(0, 0, 54)
  bytes.write('BM')
  bytes.writeUInt32LE(bytes.length, 2)
  bytes.writeUInt32LE(54, 10)
  bytes.writeUInt32LE(40, 14)
  bytes.writeInt32LE(width, 18)
  bytes.writeInt32LE(height, 22)
  bytes.writeUInt16LE(1, 26)
  bytes.writeUInt16LE(24, 28)
  return bytes
}

/** The flips of a session, each with its own pictures and its own two orders. */
const makeFlips = (session, count, firstWidth) =>
  Array.from({length: count}, (_, i) => ({
    hash: `bafkreie2e${session}${i}`,
    widths: [0, 1, 2, 3].map((j) => firstWidth + i * 10 + j),
    orders:
      i % 2 === 0
        ? [
            [2, 0, 3, 1],
            [0, 1, 2, 3],
          ]
        : [
            [1, 3, 0, 2],
            [3, 2, 1, 0],
          ],
  }))

const asHex = (value) => `0x${encode(value).toString('hex')}`

/** A flip as flip_get gives it: two pictures for everyone, two and the orders for the validators. */
const flipAnswer = ({widths, orders}) => ({
  publicHex: asHex([widths.slice(0, 2).map(picture)]),
  privateHex: asHex([widths.slice(2).map(picture), orders]),
})

/** Gives the stand-in node a validation: `short` has one extra flip at its end. Returns what the app submits. */
function startValidation(node, {epoch, short, long, startedAt = Date.now()}) {
  const flips = new Map([...short, ...long].map((flip) => [flip.hash, flip]))
  const answers = {short: [], long: []}
  const submit = (session, digit) => (params) => {
    answers[session].push(params[0])
    return {txHash: `0x${digit.repeat(64)}`}
  }
  Object.assign(node.methods, {
    flip_shortHashes: () =>
      short.map(({hash}, i) => ({
        hash,
        ready: true,
        available: true,
        extra: i === short.length - 1,
      })),
    flip_longHashes: () =>
      long.map(({hash}) => ({hash, ready: true, available: true})),
    flip_get: ([hash]) => flipAnswer(flips.get(hash)),
    flip_words: () => ({words: [1, 2]}),
    bcn_keyWord: ([index]) => ({Name: `Word${index}`, Desc: 'A word'}),
    flip_submitShortAnswers: submit('short', 'a'),
    flip_submitLongAnswers: submit('long', 'b'),
  })
  node.state.epoch = {
    ...node.state.epoch,
    epoch,
    currentPeriod: 'ShortSession',
    nextValidation: new Date(startedAt).toISOString(),
  }
  return answers
}

/** The two stories on the screen, left then right: the widths of their pictures from the top, and where to click. */
const readStories = (page) =>
  page.evaluate(() => {
    const columns = new Map()
    for (const image of document.querySelectorAll('img[src^="blob:"]')) {
      const box = image.getBoundingClientRect()
      // Not the small pictures at the bottom.
      if (box.height > 60) {
        const story = columns.get(box.left) ?? {widths: [], x: 0, y: 0}
        story.widths.push(image.naturalWidth)
        story.x = box.left + box.width / 2
        story.y = box.top + box.height / 2
        columns.set(box.left, story)
      }
    }
    return [...columns.entries()]
      .sort(([a], [b]) => a - b)
      .map(([, story]) => story)
  })

/** Waits for `flip` on the screen, its stories on their sides, and picks one. */
async function answer(page, flip, side) {
  const expected = flip.orders.map((order) => order.map((i) => flip.widths[i]))
  let stories
  await until(
    async () => {
      stories = await readStories(page)
      return (
        JSON.stringify(stories.map(({widths}) => widths)) ===
        JSON.stringify(expected)
      )
    },
    `the stories of ${flip.hash}, each on its side`,
    20 * 1000
  )
  const {x, y} = stories[side - 1]
  await page.mouse.click(x, y)
}

/** To the flip after this one. */
const next = (page) =>
  page
    .getByRole('button', {name: 'Next flip'})
    .click({position: {x: 200, y: 300}})

const button = (page, name) => page.getByRole('button', {name, exact: true})

const shortFlips = makeFlips('short', 4, 100)
const longFlips = makeFlips('long', 4, 200)
const shortSides = [LEFT, RIGHT, RIGHT]
const longSides = [RIGHT, LEFT, LEFT, RIGHT]

let submitted

/** Presses Tab until the control called `name` has the focus. */
async function tabTo(page, name) {
  const focused = () =>
    page.evaluate(() => {
      const {activeElement: element} = document
      return element.getAttribute('aria-label') ?? element.textContent
    })
  for (let i = 0; i < 60; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    if (name.test(await focused())) return
    // eslint-disable-next-line no-await-in-loop
    await page.keyboard.press('Tab')
  }
  throw new Error(`Tab does not reach ${name}`)
}

/** Each control on the screen has a name, and none is for the mouse only. */
async function checkControls(page, screen) {
  await page.evaluate(
    fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
  )
  const found = await page.evaluate(async () => {
    const {violations} = await window.axe.run(document, {
      runOnly: {
        type: 'rule',
        values: [
          'aria-allowed-attr',
          'aria-dialog-name',
          'button-name',
          'image-alt',
          'link-name',
          'nested-interactive',
        ],
      },
    })
    const isPointer = (element) =>
      getComputedStyle(element).cursor === 'pointer'
    return [
      ...violations.flatMap(({id, nodes}) =>
        nodes.map(({html}) => `${id}: ${html}`)
      ),
      ...[...document.querySelectorAll('body *')]
        .filter(
          (element) =>
            isPointer(element) &&
            !element.closest('button, a, input, select, label, [tabindex]')
        )
        .map(({outerHTML}) => `mouse only: ${outerHTML.slice(0, 200)}`),
    ]
  })
  assert.equal(found.length, 0, `on the ${screen}:\n${found.join('\n')}`)
}

const steps = {
  'a practice is done with the keyboard alone': async ({page, visit}) => {
    const press = (key) => page.keyboard.press(key)
    const story = (side) => page.getByRole('button', {name: `${side} story`})
    await visit('validation/practice')
    await button(page, 'Start the practice').waitFor()
    await tabTo(page, /^Start the practice$/)
    await press('Enter')
    for (let i = 0; i < 6; i += 1) {
      const side = i % 2 === 0 ? 'Left' : 'Right'
      // eslint-disable-next-line no-await-in-loop
      await page.getByText(`${i + 1} out of 6`).waitFor()
      // eslint-disable-next-line no-await-in-loop
      await story(side).waitFor()
      // eslint-disable-next-line no-await-in-loop
      await press(`Arrow${side}`)
      // eslint-disable-next-line no-await-in-loop
      await press('Enter')
      assert.equal(
        // eslint-disable-next-line no-await-in-loop
        await story(side).getAttribute('aria-pressed'),
        'true'
      )
      // eslint-disable-next-line no-await-in-loop
      if (i === 0) await checkControls(page, 'short session')
      // eslint-disable-next-line no-await-in-loop
      await press('PageDown')
    }
    // Back and forth: the answer stays.
    await press('PageUp')
    await page.getByRole('button', {name: 'Flip 5, Answered'}).waitFor()
    await page.getByText('5 out of 6').waitFor()
    await tabTo(page, /^Submit answers$/)
    await press('Enter')
    await page.getByText('Welcome to qualification session').waitFor()
    await checkControls(page, 'welcome dialog')
    // A key does nothing behind a dialog.
    await press('PageDown')
    await tabTo(page, /let’s start/)
    await press('Enter')
    for (let i = 0; i < 9; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await page.getByText(`${i + 1} out of 9`).waitFor()
      // eslint-disable-next-line no-await-in-loop
      await story('Left').waitFor()
      // eslint-disable-next-line no-await-in-loop
      await press('ArrowLeft')
      // eslint-disable-next-line no-await-in-loop
      await press('Enter')
      // eslint-disable-next-line no-await-in-loop
      await press('PageDown')
    }
    await tabTo(page, /^Start checking keywords$/)
    await press('Enter')
    await page.getByText('Earn rewards for reporting').waitFor()
    await checkControls(page, 'examples of bad flips')
    await tabTo(page, /^Skip$/)
    await press('Enter')
    await page
      .getByText('Earn rewards for reporting')
      .waitFor({state: 'detached'})
    await page.getByText('1 out of 9').waitFor()
    await tabTo(page, /^Approve$/)
    for (let i = 0; i < 9; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await page.getByText(`${i + 1} out of 9`).waitFor()
      // The focus stays on the button, from flip to flip.
      // eslint-disable-next-line no-await-in-loop
      await tabTo(page, /^Approve$/)
      // eslint-disable-next-line no-await-in-loop
      await press('Enter')
      if (i === 0) {
        // eslint-disable-next-line no-await-in-loop
        await checkControls(page, 'keywords check')
        // eslint-disable-next-line no-await-in-loop
        await tabTo(page, /^Mark as the best$/)
        // eslint-disable-next-line no-await-in-loop
        await press('Enter')
        // eslint-disable-next-line no-await-in-loop
        await page
          .getByRole('button', {name: /^Flip 1, .*Best flip$/})
          .waitFor()
      }
      // eslint-disable-next-line no-await-in-loop
      await press('PageDown')
    }
    await tabTo(page, /^Submit answers$/)
    await press('Enter')
    await page.getByRole('dialog').getByText('9 out of 9').waitFor()
    await tabTo(page, /^Submit answers$/)
    await press('Enter')
    await button(page, 'Practice again').waitFor()
  },

  'the validation opens by itself, and the short answers reach the node':
    async ({page, node, visit}) => {
      await visit('wallets')
      submitted = startValidation(node, {
        epoch: 161,
        short: shortFlips,
        long: longFlips,
      })
      // The first try fails: the answers must survive it.
      const accept = node.methods.flip_submitShortAnswers
      node.methods.flip_submitShortAnswers = () => {
        throw new Error('the node is busy')
      }
      await page.waitForURL(/\/validation$/, {timeout: 20 * 1000})
      for (const [i, side] of shortSides.entries()) {
        // eslint-disable-next-line no-await-in-loop
        await answer(page, shortFlips[i], side)
        // eslint-disable-next-line no-await-in-loop
        if (i < shortSides.length - 1) await next(page)
      }
      await button(page, 'Submit answers').click()
      await page.getByText('Submit failed').waitFor()
      assert.deepEqual(submitted.short, [])
      node.methods.flip_submitShortAnswers = accept
      await page.getByRole('button', {name: /^Retry/}).click()
      await page.getByText('Welcome to qualification session').waitFor()
      assert.deepEqual(submitted.short, [
        {
          answers: [
            ...shortSides.map((side, i) => ({
              answer: side,
              hash: shortFlips[i].hash,
            })),
            // The extra flip was not needed.
            {answer: 0, hash: shortFlips[3].hash},
          ],
          nonce: 0,
          epoch: 161,
        },
      ])
    },

  'the long session keeps its answers when the app is opened again': async ({
    page,
    node,
    visit,
  }) => {
    node.state.epoch = {...node.state.epoch, currentPeriod: 'LongSession'}
    await page.getByRole('button', {name: /let’s start/}).click()
    await answer(page, longFlips[0], longSides[0])
    await next(page)
    await answer(page, longFlips[1], longSides[1])
    // Saved at most once a second; the last flips are still on their way.
    await page.waitForTimeout(1200)
    await visit('validation')
    await next(page)
    await answer(page, longFlips[2], longSides[2])
    await next(page)
    await answer(page, longFlips[3], longSides[3])
    assert.equal(submitted.short.length, 1, 'the short answers go once')
  },

  'the long answers reach the node with the grades, once': async ({
    page,
    node,
    visit,
  }) => {
    await button(page, 'Start checking keywords').click()
    await page.getByText('Earn rewards for reporting').waitFor()
    await button(page, 'Skip').click()
    // The best flip, a reported one, an approved one, and one left without a mark.
    await page.getByText('Word1').waitFor()
    await button(page, 'Approve').click()
    await button(page, 'Mark as the best').click()
    await next(page)
    await page.getByRole('button', {name: /^Report /}).click()
    await page.waitForTimeout(1200)
    // Opened again: on the first flip, the marks kept.
    await visit('validation')
    await button(page, 'Approve').waitFor()
    await next(page)
    await next(page)
    await button(page, 'Approve').click()
    await next(page)
    await button(page, 'Submit answers').click()
    const review = page.getByRole('dialog')
    await review.getByText('4 out of 4').waitFor()
    assert.deepEqual(submitted.long, [], 'nothing goes before the review')
    await button(review, 'Submit answers').click()
    await page.waitForURL(/\/validation\/after$/)
    const grades = [GRADE_A, REPORTED, GRADE_D, 0]
    assert.deepEqual(submitted.long, [
      {
        answers: longSides.map((side, i) => ({
          answer: side,
          grade: grades[i],
          hash: longFlips[i].hash,
        })),
        nonce: 0,
        epoch: 161,
      },
    ])
    // Said to be submitted only once a block holds them.
    // Not the text before it, there only until the saved answers are read.
    await page
      .getByText('Please wait. Your answers are being submitted...')
      .waitFor()
    assert.equal(
      await page.getByText('Your answers are successfully submitted').count(),
      0
    )
    node.mineTx(`0x${'b'.repeat(64)}`)
    await page
      .getByText('Your answers are successfully submitted')
      .waitFor({timeout: 30 * 1000})
  },

  'after the validation the app waits for the results, then goes home': async ({
    page,
    node,
  }) => {
    node.state.epoch = {...node.state.epoch, currentPeriod: 'AfterLongSession'}
    await page.getByText('Waiting for the Idena validation results').waitFor()
    node.state.epoch = {
      ...node.state.epoch,
      epoch: 162,
      currentPeriod: 'None',
      nextValidation: new Date(Date.now() + 4 * 864e5).toISOString(),
    }
    await page.waitForURL(/\/home$/)
    assert.equal(submitted.short.length, 1)
    assert.equal(submitted.long.length, 1)
  },

  'answers left unsent go by themselves at the end of the short session':
    async ({page, node, visit}) => {
      await visit('wallets')
      // 10 seconds before the end is when they go: about 25 seconds are left to answer.
      submitted = startValidation(node, {
        epoch: 162,
        short: shortFlips,
        long: longFlips,
        startedAt: Date.now() - (SHORT_SESSION_S - 35) * 1000,
      })
      await page.waitForURL(/\/validation$/, {timeout: 20 * 1000})
      await answer(page, shortFlips[0], RIGHT)
      await next(page)
      await answer(page, shortFlips[1], LEFT)
      assert.deepEqual(submitted.short, [])
      await until(
        () => submitted.short.length > 0,
        'the answers go by themselves',
        35 * 1000
      )
      assert.deepEqual(
        submitted.short[0].answers.map((x) => x.answer),
        [RIGHT, LEFT, 0, 0]
      )
      await page.getByText('Welcome to qualification session').waitFor()
      assert.equal(submitted.short.length, 1)
    },
}

runSteps('Validation', steps)
