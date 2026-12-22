#!/usr/bin/env node

// The Social feed, its discovery column and the profiles, in the real app with a busy community (e2e-social/app.js says
// how it is run): thirty people, seventy posts in topics, their likes.

const assert = require('assert')
const {runSteps, until} = require('./e2e-social/app')
const {HEAD} = require('./e2e-social/seed')

// The app looks for new blocks every 20 seconds away from the Social page, more often on it.
const BLOCK_WAIT_MS = 45 * 1000
const CROWD = Array.from({length: 30}, (_, i) => `person${i + 1}`)
const TOPICS = ['idena', 'photos', 'validation', 'flips', 'music', 'news']
const LONG_TEXT =
  'What a week for the network. More people validated than in any epoch this year, and the flips keep getting better.'

/**
 * Adds the crowd's posts, two hours apart, and likes: person1's posts have the most different likers, but person9 has
 * the most Trust.
 */
function prepare({seed, node, people}) {
  const {cacheV17} = seed.db
  const crowd = CROWD.map((name) => people[name])
  node.state.trust = {
    [people.person9.address]: crowd.slice(0, 4).map(({address}) => address),
    [people.person5.address]: crowd.slice(0, 2).map(({address}) => address),
  }
  const now = Math.floor(Date.now() / 1000)
  let hashes = 0
  const at = (ago) => {
    hashes += 1
    return {
      hash: `0xf${hashes.toString(16).padStart(63, '0')}`,
      height: HEAD - Math.ceil(ago / 20) - 1,
      time: now - ago,
      index: 0,
    }
  }
  // Older posts have the lower ids: the seed's own keep theirs, these come after them.
  for (let i = 70; i >= 1; i -= 1) {
    const id = cacheV17.posts.length + 1
    const author = crowd[i % 12]
    cacheV17.posts.push({
      ...at(10000 + i * 7200),
      author: author.address,
      message: i % 5 === 0 ? `${LONG_TEXT} (${i})` : `Crowd post ${i}`,
      replyTo: '',
      channel: i % 2 === 0 ? `r/${TOPICS[i % TOPICS.length]}` : '',
      hasMedia: false,
      media: '',
      mediaType: '',
      v17: true,
      id,
    })
    for (let k = 0; k < 24 - (i % 12) * 2; k += 1)
      if (crowd[k] !== author)
        cacheV17.likes.push({
          ...at(9000 + i),
          eventIndex: 0,
          from: crowd[k].address,
          postId: id,
          like: true,
        })
  }
}

/** The scrolling part of the page. */
const inPage = (page, change) =>
  page.evaluate((top) => {
    const area = [...document.querySelectorAll('div')].find(
      (box) =>
        /auto|scroll/.test(getComputedStyle(box).overflowY) &&
        box.querySelector('h1')
    )
    if (top !== null) area.scrollTo(0, top === 'end' ? area.scrollHeight : top)
    return area.scrollTop
  }, change)

const steps = {
  'the discovery column shows topics, people and popular posts': async ({
    page,
    open,
  }) => {
    await open('')
    const column = page.getByRole('complementary', {name: 'Discover'})
    await column.getByRole('heading', {name: 'Active topics'}).waitFor()
    await column.getByRole('heading', {name: 'People to follow'}).waitFor()
    await column.getByRole('heading', {name: 'Popular this week'}).waitFor()
    // The most trusted first, then the most liked.
    await column.getByText('Trusted by 4', {exact: true}).waitFor()
    const reasons = await column
      .getByText(/^(Trusted|Liked) by/)
      .allInnerTexts()
    assert.deepEqual(reasons.slice(0, 3), [
      'Trusted by 4',
      'Trusted by 2',
      'Liked by 23 people',
    ])
    // Followed already: not offered.
    assert.equal(await column.getByText('@alice').count(), 0)
    await column
      .getByRole('button', {name: 'Follow', exact: true})
      .last()
      .click()
    // The row stays, so that nothing moves under the mouse.
    await column.getByRole('button', {name: 'Following'}).waitFor()
    await column.getByText(/^r\//).first().click()
    await page.waitForURL(/topic=/)
    await page.goBack()
    await column.waitFor()
  },

  'the tabs choose whose posts show, and their order': async ({page, open}) => {
    await open('')
    const tab = (name) =>
      page
        .getByRole('group', {name: 'Filter the feed'})
        .getByRole('button', {name, exact: true})
    await page.getByText('Three pictures').waitFor()
    await tab('Following').click()
    await page.getByText('Three pictures').waitFor()
    assert.equal(await page.getByText('A short video').count(), 0)
    await tab('Popular').click()
    await page.getByText('Three pictures').waitFor({state: 'detached'})
    await tab('Latest').click()
    await page.getByText('A short video').waitFor()
  },

  'the feed goes on by itself, and is found again on the way back': async ({
    page,
    open,
  }) => {
    await open('')
    await page.getByText('Three pictures').waitFor()
    await until(async () => {
      await inPage(page, 'end')
      return page.getByText('Crowd post 69', {exact: true}).isVisible()
    }, 'the oldest posts come while scrolling')
    // The place is noted once the page no longer grows and the post is in view.
    await page
      .getByText('Crowd post 69', {exact: true})
      .scrollIntoViewIfNeeded()
    let before = null
    await until(async () => {
      const last = before
      before = await inPage(page, null)
      return before === last
    }, 'the page is still')
    await page.getByText('Crowd post 69', {exact: true}).click()
    await page.waitForURL(/post=/)
    await page.goBack()
    await until(
      async () => Math.abs((await inPage(page, null)) - before) < 200,
      'the feed is where it was left'
    )
  },

  'the editor, cancelled, gives back the place in the feed': async ({
    page,
    open,
  }) => {
    await open('')
    await page.getByText('Three pictures').waitFor()
    await until(async () => {
      await inPage(page, 'end')
      return page.getByText('Crowd post 69', {exact: true}).isVisible()
    }, 'the oldest posts come while scrolling')
    const before = await inPage(page, 4000)
    await page.getByRole('button', {name: 'Post', exact: true}).click()
    await page.waitForURL(/compose=/)
    await page.getByRole('button', {name: 'Cancel'}).click()
    await until(
      async () => Math.abs((await inPage(page, null)) - before) < 200,
      'the feed is where it was left'
    )
  },

  'new posts wait behind a button while one reads': async ({
    page,
    node,
    people,
    open,
  }) => {
    await open('')
    await page.getByText('Three pictures').waitFor()
    await inPage(page, 1500)
    node.minePost({
      id: 901,
      author: people.bob,
      message: 'Fresh from the block',
    })
    const button = page.getByRole('button', {name: '1 new post'})
    await button.waitFor({timeout: BLOCK_WAIT_MS})
    assert.equal(await page.getByText('Fresh from the block').count(), 0)
    await button.click()
    await page.getByText('Fresh from the block').waitFor()
    await until(async () => (await inPage(page, null)) < 5, 'back at the top')
    assert.equal(await button.count(), 0)
  },

  'a profile shows the person first, and stays named while one scrolls':
    async ({page, open, people}) => {
      await open(`?address=${people.person9.address}`)
      await page.getByRole('button', {name: 'Trusted by 4'}).waitFor()
      await page.getByRole('button', {name: 'Follow', exact: true}).waitFor()
      await page.getByText('Crowd post 8', {exact: true}).waitFor()
      await inPage(page, 'end')
      // The bar with the name comes under the page's own, its Follow button in view.
      await until(async () => {
        const boxes = await Promise.all(
          (
            await page.getByRole('button', {name: 'Follow', exact: true}).all()
          ).map((button) => button.boundingBox())
        )
        return boxes.some((box) => box && box.y > 0 && box.y < 250)
      }, 'Follow stays in view')
      await inPage(page, 0)
      await page.getByRole('tab', {name: /^Likes/}).click()
      await page.getByRole('button', {name: 'Trusted by 4'}).click()
      await page.waitForURL(/list=trusted-by/)
      await page.getByText('@person4', {exact: true}).waitFor()
      await page.getByRole('tab', {name: 'Members'}).click()
      await page.waitForURL(/list=members/)
      // Back leaves the lists in one step, to the tab chosen before.
      await page.goBack()
      await page.getByRole('tab', {name: /^Likes/, selected: true}).waitFor()
    },
}

if (require.main === module) runSteps('Feed', steps, {more: CROWD, prepare})

module.exports = {CROWD, prepare}
