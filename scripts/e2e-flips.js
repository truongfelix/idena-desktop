#!/usr/bin/env node

// Making a flip in the real app (e2e-social/app.js says how it is run): its words, its pictures and their noise, the
// draft kept on this computer, and what the node gets, once (e2e-social/flips.js answers for it).

const assert = require('assert')
const path = require('path')
const {createHash} = require('crypto')
const {decode} = require('rlp')
const {runSteps, until} = require('./e2e-social/app')
const {addFlips} = require('./e2e-social/flips')

// The app asks for a new block every 10 seconds.
const BLOCK_WAIT_MS = 30 * 1000
const STORY = [1, 2, 3].map((name) =>
  path.join(
    __dirname,
    `../renderer/public/static/flips/8-thumbs-up/${name}.jpg`
  )
)
// The slot of the nonsense picture, which the app makes itself.
const NONSENSE = 3

const button = (scope, name) => scope.getByRole('button', {name, exact: true})
const heading = (scope, name) => scope.getByRole('heading', {name})
const next = (page) => button(page, 'Next step').click()

/** Clicks `item` in the menu of the only flip shown; the sidebar has a menu too. */
async function cardMenu(page, item) {
  await button(page, 'More').last().click()
  await page.getByRole('menuitem', {name: item}).click()
}

/** Opens the only draft shown, at its pictures. */
async function editDraft(page) {
  await cardMenu(page, 'Edit flip')
  await heading(page, 'Edit flip').waitFor()
  await page.getByText('Vase', {exact: true}).waitFor()
  await next(page)
  await heading(page, 'Select images to tell your story').waitFor()
  await until(
    async () => (await slotPictures(page)).filter(Boolean).length === 3,
    'the 3 pictures of the draft'
  )
}

/** The pictures in `scope` as columns, left to right, each from its top. */
const columnsIn = (scope) =>
  scope.locator('img[src^="data:"]').evaluateAll((images) => {
    const columns = new Map()
    const placed = images
      .map((image) => ({src: image.src, box: image.getBoundingClientRect()}))
      .sort((a, b) => a.box.left - b.box.left || a.box.top - b.box.top)
    for (const {src, box} of placed)
      columns.set(box.left, [...(columns.get(box.left) ?? []), src])
    return [...columns.values()]
  })

/** The first `count` columns of `scope`, once their 4 pictures are there: each shows an icon until it is read. */
async function storiesIn(scope, count) {
  let stories
  await until(async () => {
    stories = (await columnsIn(scope)).slice(0, count)
    return stories.length === count && stories.every(({length}) => length === 4)
  }, 'the 4 pictures of each story')
  return stories
}

/** Short names for pictures, or a failed comparison prints them whole. */
const names = (pictures) =>
  pictures.map(
    (picture) =>
      picture && createHash('sha256').update(picture).digest('hex').slice(0, 8)
  )

/** The numbers of the slots, from the top of the story. */
const slotOrder = (page) =>
  page
    .locator('[data-rfd-draggable-id^="image-"]')
    .evaluateAll((slots) =>
      slots.map(({dataset}) => Number(dataset.rfdDraggableId.slice(6)))
    )

/** The picture in each slot of the editor, by the slot's number; none: undefined. */
async function slotPictures(page) {
  const pictures = []
  for (const slot of [0, 1, 2, 3]) {
    const [column] = await columnsIn(
      page.locator(`[data-rfd-draggable-id="image-${slot}"]`)
    )
    pictures.push(column?.[0])
  }
  return pictures
}

/** Puts the story's pictures in their slots, one by one, as a person does: the pictures the editor made of them. */
async function placeStory(page) {
  for (const [slot, file] of STORY.entries()) {
    await page.locator(`[data-rfd-draggable-id="image-${slot}"]`).click()
    // Each slot has its editor, and shows it when it is picked.
    await page.locator('input[type=file]:visible').setInputFiles(file)
    await until(
      async () => (await slotPictures(page))[slot],
      `picture ${slot + 1} is placed`
    )
  }
  return slotPictures(page)
}

/** How far `shown` is from `original` (0 to 255), mirrored or not; and how far a copy only made as small is. */
const distances = (page, original, shown) =>
  page.evaluate(
    async (sources) => {
      const draw = async (src, {width, height, mirror}) => {
        const image = new Image()
        image.src = src
        await image.decode()
        const canvas = document.createElement('canvas')
        Object.assign(canvas, {width, height})
        const context = canvas.getContext('2d')
        if (mirror) context.setTransform(-1, 0, 0, 1, width, 0)
        context.drawImage(image, 0, 0, width, height)
        return canvas
      }
      const size = {width: 240, height: 180}
      const pixels = async (src, mirror) =>
        (await draw(src, {...size, mirror}))
          .getContext('2d')
          .getImageData(0, 0, size.width, size.height).data
      const from = await pixels(sources.original)
      const distance = async (src) => {
        const both = []
        for (const mirror of [false, true]) {
          const to = await pixels(src, mirror)
          both.push(
            from.reduce((sum, value, i) => sum + Math.abs(value - to[i]), 0) /
              from.length
          )
        }
        return Math.min(...both)
      }
      const copy = (await draw(sources.original, size)).toDataURL(
        'image/jpeg',
        0.6
      )
      return {noise: await distance(sources.shown), copy: await distance(copy)}
    },
    {original, shown}
  )

/** The translations of the words are on a website: the test answers for it that there are none. */
const withoutTranslations = (page) =>
  page.route('https://translation.idena.io/**', (route) =>
    route.fulfill({
      headers: {'access-control-allow-origin': '*'},
      json: {translations: []},
    })
  )

/** Opens the editor of a new flip, at its words. */
async function newFlip({page, visit}) {
  await visit('flips/list')
  await page.getByRole('link', {name: 'New flip'}).first().click()
  await heading(page, 'New flip').waitFor()
}

/** Leaves the editor by its cross, for a tab of My Flips. */
async function leaveFor(page, tab) {
  await button(page, 'Close').click()
  await openTab(page, tab)
}

/** A tab of My Flips. */
async function openTab(page, tab) {
  await heading(page, 'My Flips').waitFor()
  await button(page, tab).click()
}

/** From the pictures to the noise: the 4 protected pictures, from the top of the story. */
async function protect(page) {
  await next(page)
  await heading(page, 'Protect your flip').waitFor()
  // The column of the story, beside the large picture.
  const [story] = await storiesIn(page, 1)
  return story
}

/** Shuffles until the story's own pictures have moved: chance alone may leave them as they were. */
async function shuffle(page, nonsense) {
  const own = (column) => column.filter((picture) => picture !== nonsense)
  await until(async () => {
    await button(page, 'Shuffle images').click()
    const [story, shuffled] = await storiesIn(page, 2)
    return own(story).join() !== own(shuffled).join()
  }, 'the pictures are shuffled')
}

/** Opens the drawer that submits the flip: the drawer and its button. */
async function openSubmit(page) {
  await button(page, 'Submit').click()
  const drawer = page.getByRole('dialog')
  await heading(drawer, 'Submit flip').waitFor()
  return {drawer, submit: button(drawer, 'Submit')}
}

/** What the two halves of a sent flip hold: the pictures in both orders, as a validator sees them. */
function readFlip({publicHex, privateHex}) {
  const parts = (hex) => decode(Buffer.from(hex.slice(2), 'hex'))
  const [shown] = parts(publicHex)
  const [hidden, orders] = parts(privateHex)
  const pictures = [...shown, ...hidden].map(
    (bytes) => `data:image/jpeg;base64,${bytes.toString('base64')}`
  )
  return {
    shown: shown.length,
    hidden: hidden.length,
    stories: orders.map((order) => order.map((i) => pictures[i[0] ?? 0])),
  }
}

// What a step leaves to the next ones: the pictures of the draft.
let draft

const steps = {
  'the words of the node are the ones to tell a story with': async (
    context
  ) => {
    const {page} = context
    await withoutTranslations(page)
    await newFlip(context)
    await page.getByText('Please read the rules carefully').waitFor()
    await button(page, 'Skip').click()
    await page.getByRole('dialog').waitFor({state: 'detached'})
    await page.getByText('Vase', {exact: true}).waitFor()
    await page.getByText('A container for flowers').waitFor()
    await page.getByText('Coffee', {exact: true}).waitFor()
    await button(page, 'Change words (#1)').click()
    await page.getByText('Umbrella', {exact: true}).waitFor()
    await page.getByText('Ladder', {exact: true}).waitFor()
    // Two pairs, no more: the first one again.
    await button(page, 'Change words (#2)').click()
    await page.getByText('Vase', {exact: true}).waitFor()
  },

  'a flip left half made is a draft, and opens again with its pictures': async (
    context
  ) => {
    const {page} = context
    await next(page)
    await page.getByText('Vase / Coffee').waitFor()
    await button(page, "Don't search").click()
    const pictures = await placeStory(page)
    const order = await slotOrder(page)
    assert.equal(new Set(pictures.slice(0, 3)).size, 3)
    assert.equal(pictures[NONSENSE], undefined, 'the app makes this one')

    await leaveFor(page, 'Drafts')
    await page.getByText('Flip has been saved to drafts').waitFor()
    await page.getByText('Vase / Coffee').waitFor()
    // Kept on this computer: still there after a reload.
    await context.visit('flips/list')
    await page.getByText('Vase / Coffee').waitFor()
    const [[cover]] = await columnsIn(page)
    assert(pictures.includes(cover), 'the card shows a picture of the story')

    await editDraft(page)
    assert.deepEqual(names(await slotPictures(page)), names(pictures))
    assert.deepEqual(await slotOrder(page), order)
    draft = {pictures, order}
  },

  'every picture gets noise, and the app makes the fourth': async ({page}) => {
    const {pictures, order} = draft
    const story = await protect(page)
    for (const [place, slot] of order.entries())
      if (slot !== NONSENSE) {
        const {noise, copy} = await distances(
          page,
          pictures[slot],
          story[place]
        )
        assert(
          noise > 1.5 * copy,
          `picture ${slot + 1} has noise: ${noise}, a copy: ${copy}`
        )
      }
    draft.nonsense = story[order.indexOf(NONSENSE)]
    assert.equal(new Set(story).size, 4)
  },

  'a flip not shuffled, or refused by the node, says why and stays a draft':
    async (context) => {
      const {page, node} = context
      await next(page)
      await next(page)
      const early = await openSubmit(page)
      await early.submit.click()
      await page.getByText('You must shuffle flip before submit').waitFor()
      assert.deepEqual(node.flips.submitted, [], 'nothing is sent')
      await button(early.drawer, 'Not now').click()
      await early.drawer.waitFor({state: 'detached'})

      await button(page, 'Previous step').click()
      await shuffle(page, draft.nonsense)
      await next(page)
      node.flips.refusal = "tx can't be accepted due to validation ceremony"
      const {drawer, submit} = await openSubmit(page)
      await submit.click()
      await page
        .getByText('Can not submit flip during the validation session')
        .waitFor()
      assert.equal(node.flips.submitted.length, 1)
      assert(await submit.isEnabled(), 'it can be asked again')
      node.flips.refusal = null
      await button(drawer, 'Not now').click()
      await drawer.waitFor({state: 'detached'})

      await leaveFor(page, 'Drafts')
      await page.getByText('Vase / Coffee').waitFor()
      await editDraft(page)
      assert.deepEqual(names(await slotPictures(page)), names(draft.pictures))
      await leaveFor(page, 'Active')
      await page.getByText('Flip #1').waitFor()
      assert.equal(await page.getByText('Vase / Coffee').count(), 0)
    },

  'a submitted flip is sent once, whole, and is active once in a block': async (
    context
  ) => {
    const {page, node} = context
    node.flips.submitted = []
    await newFlip(context)
    // The rules and the search were answered once.
    await button(page, 'Change words (#1)').click()
    await page.getByText('Umbrella', {exact: true}).waitFor()
    await next(page)
    await placeStory(page)
    const nonsense = (await slotOrder(page)).indexOf(NONSENSE)
    const story = await protect(page)
    await next(page)
    await shuffle(page, story[nonsense])
    await next(page)
    const {drawer, submit} = await openSubmit(page)
    const columns = await storiesIn(drawer, 2)
    assert.deepEqual(names(columns[0]), names(story))

    await submit.dblclick()
    await drawer.getByText('Mining...').waitFor()
    await until(() => node.flips.submitted.length > 0, 'the flip is sent')
    assert.equal(node.flips.submitted.length, 1, 'two clicks send one flip')
    const [sent] = node.flips.submitted
    assert.equal(sent.pairId, 1, 'the pair of the words shown')
    const {shown, hidden, stories} = readFlip(sent)
    // Half of it is not public before the validation.
    assert.deepEqual([shown, hidden], [2, 2])
    const inOrder = (pair) => pair.map((column) => names(column).join()).sort()
    assert.deepEqual(inOrder(stories), inOrder(columns))

    // No way to a second one while the first waits for its block.
    await button(drawer, 'Not now').click()
    await drawer.waitFor({state: 'detached'})
    assert(
      await button(page, 'Previous step').isDisabled(),
      'a sent flip is not changed'
    )
    await button(page, 'Submit').click()
    await drawer.getByText('Mining...').waitFor()
    assert.equal(node.flips.submitted.length, 1)

    node.mineTx(node.flips.lastTx)
    await page.waitForURL(/flips\/list/, {timeout: BLOCK_WAIT_MS})
    await openTab(page, 'Active')
    await page.getByText('Umbrella / Ladder').waitFor()
    await page.getByText('Mining...').waitFor({state: 'detached'})
    await button(page, 'More').last().click()
    await page.getByRole('menuitem', {name: 'View flip'}).waitFor()
    await page.keyboard.press('Escape')
    assert.equal(node.flips.submitted.length, 1)
  },

  'a deleted draft leaves the drafts for the archive, and the node is not asked':
    async ({page, node}) => {
      await openTab(page, 'Drafts')
      await page.getByText('Vase / Coffee').waitFor()
      assert.equal(await page.getByText('Umbrella / Ladder').count(), 0)
      await cardMenu(page, 'Delete flip')
      await page.getByText('No drafts').waitFor()
      await openTab(page, 'Archived')
      await page.getByText('Vase / Coffee').waitFor()
      assert.deepEqual(node.flips.deleted, [])
    },
}

runSteps('Flips', steps, {prepare: ({node}) => addFlips(node)})
