#!/usr/bin/env node

// An ad in the real app (e2e-social/app.js says how it is run), from its draft to its removal: what each step sends to
// the node (e2e-social/votings.js answers for its review), and that a step that fails sends nothing.

const assert = require('assert')
const path = require('path')
const {runSteps, until} = require('./e2e-social/app')
const proto = require('../renderer/shared/models/proto/models_pb')

// The app asks every 10 seconds whether its transaction is in a block.
const BLOCK_WAIT_MS = 30 * 1000
const TITLE = 'Visit the museum'
const picture = (name) => path.join(__dirname, 'e2e-social', 'media', name)

const CHANGE_PROFILE = 0xd
const BURN = 0xc

const bytesOf = (hex) => Uint8Array.from(Buffer.from(hex.slice(2), 'hex'))

const tab = (page, name) =>
  page.getByRole('button', {name, exact: true}).first()

/** My Ads, on one of its tabs. */
async function openAds({page, visit}, name) {
  await visit('oracles/ads/list')
  await tab(page, name).click()
}

/** Puts the last transaction of the voting's contract in a block, once `count` were sent. */
async function mineVotingTx(node, count) {
  await until(
    () => node.state.votingTxs.length === count,
    `transaction ${count} is sent`,
    BLOCK_WAIT_MS
  )
  node.mineTx(node.state.lastTx)
  return node.state.votingTxs[count - 1]
}

/** Waits for the next transfer of type `type`, and puts it in a block once `before` is done. */
async function mineTransfer(node, type, before = () => {}) {
  const sent = () => node.state.transfers.find((one) => one.type === type)
  await until(sent, 'the transaction is sent', BLOCK_WAIT_MS)
  const tx = sent()
  before(tx)
  node.mineTx(`0x${String(node.state.transfers.length).padStart(64, 'd')}`)
  return tx
}

/** The node keeps the profile file it stored last, as the change of profile says. */
const keepProfile =
  ({node, people}) =>
  () => {
    node.state.profiles[people.me_tester.address] = node.state.stored.at(-1)
  }

const steps = {
  'votings and ads are one section, one link each': async ({page, visit}) => {
    await visit('oracles/list')
    const link = (name) =>
      page.getByRole('navigation', {name: 'Oracles'}).getByRole('link', {name})
    await link('Ads').click()
    await page.waitForURL(/oracles\/ads\/list/)
    await page.getByText('My balance').waitFor()
    await link('Oracle voting').click()
    await page.waitForURL(/oracles\/list/)
    await page.getByText('There are no votings for you').waitFor()
  },

  'without ads, each tab says so': async (context) => {
    const {page} = context
    await openAds(context, 'Approved')
    await page.getByText('No corresponding ads').waitFor()
    await tab(page, 'Campaigns').click()
    await page.getByText("You haven't created any campaigns yet").waitFor()
  },

  'an incomplete ad is not saved, a complete one is a draft': async (
    context
  ) => {
    const {page, visit} = context
    await visit('oracles/ads/new')
    const save = page.getByRole('button', {name: 'Save'})
    await page.locator('input[name=title]').fill(TITLE)
    await save.click()
    await page.getByText('Description cannot be empty').waitFor()
    await page.getByText('Ad media cannot be empty').waitFor()

    await page.locator('textarea[name=desc]').fill('Open every day but Monday')
    await page.locator('input[name=url]').fill('https://museum.example')
    await page.locator('input#media').setInputFiles(picture('wide.png'))
    await page.locator('input#thumb').setInputFiles(picture('tall.png'))
    await save.click()
    await page.waitForURL(/oracles\/ads\/list/)
    await page.getByText('Ad has been saved to drafts').waitFor()

    // Kept on this computer: still there after a reload.
    await openAds(context, 'Drafts')
    await page.getByText(TITLE).waitFor()
  },

  'a review needs its deposit, then deploys and starts one voting': async (
    context
  ) => {
    const {page, node} = context
    await openAds(context, 'Drafts')
    const drawer = page.getByRole('dialog')
    const send = drawer.getByRole('button', {name: 'Send'})
    await page.getByRole('button', {name: 'Review', exact: true}).click()
    await drawer.getByText('Send to Oracle Voting').waitFor()
    // 150 iDNA do not cover the deposit of 1,500.
    await send.click()
    await page.getByText('Insufficient funds to start reviewing ad').waitFor()
    assert.deepEqual(node.state.votingTxs, [], 'nothing is sent')

    const balance = node.methods.dna_getBalance
    node.methods.dna_getBalance = () => ({...balance(), balance: '10000'})
    await openAds(context, 'Drafts')
    await page.getByRole('button', {name: 'Review', exact: true}).click()
    await send.click()
    const sent = async (count) => {
      await until(
        () => node.state.votingTxs.length === count,
        `transaction ${count} is sent`,
        BLOCK_WAIT_MS
      )
      // The app gets its hash, and keeps it.
      await page.waitForTimeout(1000)
    }
    // Loaded again before a block holds the deployment, as after a restart: Send waits for it, and deploys nothing.
    await sent(1)
    await openAds(context, 'Drafts')
    await page.getByRole('button', {name: 'Review', exact: true}).click()
    await send.click()
    await drawer.getByText('Mining...').first().waitFor()
    const deploy = await mineVotingTx(node, 1)
    assert.equal(deploy.kind, 'deploy')
    const fact = JSON.parse(
      Buffer.from(deploy.args[0].value.slice(2), 'hex').toString('utf8')
    )
    assert.equal(fact.title, 'Is this ad appropriate?')
    assert.equal(fact.desc, TITLE)
    assert.equal(fact.adCid, node.state.stored.at(-1), 'the stored ad')

    // The same for its start, which carries the deposit.
    await sent(2)
    await openAds(context, 'Drafts')
    await page.getByRole('button', {name: 'Start review'}).click()
    await send.click()
    await drawer.getByText('Mining...').first().waitFor()
    const start = await mineVotingTx(node, 2)
    assert.equal(start.method, 'startVoting')
    // The deposit of 300 seats among 1,000 identities, and 100 for the oracles.
    assert.equal(start.amount, 1600)
    await drawer.waitFor({state: 'detached', timeout: BLOCK_WAIT_MS})
    await tab(page, 'On review').click()
    await page.getByText(TITLE).waitFor()
    assert.equal(node.state.votingTxs.length, 2)
  },

  'the review shows the ad to vote on': async ({page, node, visit}) => {
    const [review] = node.votings.values()
    await visit(`oracles/view?id=${review.contractAddress}`)
    await page.getByText('Is this ad appropriate?').waitFor()
    await page.getByText('Open every day but Monday').waitFor()
    await page.getByText('Approve', {exact: true}).waitFor()
    assert.equal(await page.getByText('Please reject malicious ad').count(), 0)
  },

  'an approved ad becomes a campaign in the profile': async (context) => {
    const {page, node, people} = context
    const [review] = node.votings.values()
    Object.assign(review, {state: 'Archive', result: 0})
    node.state.transfers = []
    await openAds(context, 'Approved')
    await page.getByText(TITLE).waitFor()
    await page.getByRole('button', {name: 'Create campaign'}).click()
    const drawer = page.getByRole('dialog')
    await drawer.getByRole('button', {name: 'Create', exact: true}).click()
    const change = await mineTransfer(
      node,
      CHANGE_PROFILE,
      keepProfile(context)
    )
    assert.equal(change.from, people.me_tester.address)
    await drawer.waitFor({state: 'detached', timeout: BLOCK_WAIT_MS})

    const profile = proto.ProtoProfile.deserializeBinary(
      bytesOf(node.methods.ipfs_get([node.state.stored.at(-1)]))
    ).toObject()
    assert.equal(profile.adsList.length, 1)
    assert.equal(profile.adsList[0].contract, review.contractAddress)

    await openAds(context, 'Campaigns')
    await page.getByText(TITLE).waitFor()
    await page.getByText('Not burning').waitFor()
  },

  'a burn is the typed amount, and not more than the balance': async (
    context
  ) => {
    const {page, node} = context
    node.state.transfers = []
    await openAds(context, 'Campaigns')
    await page.getByRole('button', {name: 'Burn', exact: true}).click()
    const drawer = page.getByRole('dialog')
    const burn = drawer.getByRole('button', {name: 'Burn', exact: true})
    const amount = drawer.locator('input[name=amount]')
    await amount.fill('20000')
    await burn.click()
    await page.getByText('Insufficient funds to burn').waitFor()
    assert.deepEqual(node.state.transfers, [])

    await amount.press('ControlOrMeta+a')
    await amount.pressSequentially('12.5')
    assert.equal(await amount.inputValue(), '12.5')
    await burn.click()
    const tx = await mineTransfer(
      node,
      BURN,
      ({from, payload, amount: burnt}) => {
        const key = proto.ProtoBurnAttachment.deserializeBinary(
          bytesOf(payload)
        ).getKey()
        node.methods.bcn_burntCoins = () => [
          {address: from, key, amount: String(burnt)},
        ]
      }
    )
    assert.equal(tx.amount, 12.5)
    assert.equal(node.state.transfers.length, 1)
    await drawer.waitFor({state: 'detached', timeout: BLOCK_WAIT_MS})
    await page.getByText('Burning', {exact: true}).waitFor()
    // And it is the first ad on top of the app, before the developer's note.
    await openAds(context, 'Campaigns')
    await page.getByRole('button', {name: `${TITLE} Open every day`}).waitFor()
  },

  'a removed campaign leaves the profile, once confirmed': async (context) => {
    const {page, node, people} = context
    node.state.transfers = []
    await openAds(context, 'Campaigns')
    await page.locator('button[aria-haspopup=menu]').last().click()
    await page.getByRole('menuitem', {name: 'Delete'}).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByText('Network fee').waitFor()
    assert.deepEqual(node.state.transfers, [], 'nothing is sent yet')
    await dialog.getByRole('button', {name: 'Remove'}).click()
    await mineTransfer(node, CHANGE_PROFILE, () => {
      delete node.state.profiles[people.me_tester.address]
    })
    await dialog.waitFor({state: 'detached', timeout: BLOCK_WAIT_MS})
    await openAds(context, 'Campaigns')
    await page.getByText("You haven't created any campaigns yet").waitFor()
  },
}

runSteps('Ads', steps)
