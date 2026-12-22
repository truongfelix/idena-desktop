#!/usr/bin/env node

// Sending iDNA in the real app (e2e-social/app.js says how it is run): what the person typed is what the node is asked
// to send, once, and nothing is sent when it is wrong.

const assert = require('assert')
const {runSteps, until} = require('./e2e-social/app')

/** Opens the "Send iDNA" drawer on Wallets and fills it: {to, amount, comment}. */
async function fillTransfer({page, visit}, {to = '', amount = '', comment}) {
  await visit('wallets')
  await page.getByRole('button', {name: 'Send', exact: true}).first().click()
  const drawer = page.getByRole('dialog')
  await drawer.getByText('Send iDNA').waitFor()
  await drawer.locator('input[name=to]').fill(to)
  await drawer.locator('input[name=amount]').fill(amount)
  if (comment) await drawer.locator('input[name=comment]').fill(comment)
  return {
    drawer,
    review: drawer.locator('button[type=submit]'),
    send: drawer.getByRole('button', {name: /Send/}),
  }
}

/** The toast that says why nothing was sent. */
async function refused(page, reason) {
  await page.getByText('Error while sending transaction').first().waitFor()
  await page.getByText(reason).first().waitFor()
}

const hex = (text) => `0x${Buffer.from(text, 'utf8').toString('hex')}`

const steps = {
  'a transfer goes to the typed address, with its amount and comment, once':
    async (context) => {
      const {page, node, people} = context
      const {drawer, review, send} = await fillTransfer(context, {
        to: people.bob.address,
        amount: '12.345678901234567891',
        comment: 'Invoice 42 — merci',
      })
      await review.click()
      // What it says before anything is sent: the whole address, every digit, the fee and what is left.
      await drawer.getByText(people.bob.address, {exact: true}).waitFor()
      await drawer.getByText('No earlier transfer from you').waitFor()
      await drawer.getByText('12.345678901234567891 iDNA').first().waitFor()
      await drawer.getByText('≈ 0.01 iDNA').waitFor()
      await drawer.getByText('≈ 12.355678901234567891 iDNA').waitFor()
      await drawer.getByText('≈ 137.644321098765432109 iDNA').waitFor()
      await drawer.getByText('Invoice 42 — merci').waitFor()
      // A second Enter on the form's last key press sends nothing.
      await page.keyboard.press('Enter')
      await page.waitForTimeout(500)
      assert.deepEqual(node.state.transfers, [])
      await send.click()
      await until(() => node.state.transfers.length > 0, 'the transfer is sent')
      // No second one while the first waits for its block.
      await drawer.getByText('Sending').waitFor()
      assert(await send.isDisabled(), 'the button waits')
      await page.keyboard.press('Enter')
      await page.waitForTimeout(1000)
      const sent = node.state.transfers.map((transfer) => ({
        ...transfer,
        payload: transfer.payload.toLowerCase(),
      }))
      assert.deepEqual(sent, [
        {
          to: people.bob.address,
          from: people.me_tester.address,
          // As typed: a number would lose the last digits.
          amount: '12.345678901234567891',
          payload: hex('Invoice 42 — merci'),
        },
      ])
      // The drawer closes once a block holds it.
      node.mineTx(`0x${'1'.padStart(64, 'd')}`)
      await drawer.waitFor({state: 'detached', timeout: 30 * 1000})
    },

  'a transfer to a @name goes to the address shown under it': async (
    context
  ) => {
    const {node, people} = context
    node.state.transfers = []
    const {drawer, review, send} = await fillTransfer(context, {
      to: '@alice',
      amount: '1',
    })
    await drawer.getByText(people.alice.address).waitFor()
    await review.click()
    await drawer.getByText('@alice', {exact: true}).waitFor()
    await send.click()
    await until(() => node.state.transfers.length > 0, 'the transfer is sent')
    assert.equal(node.state.transfers.length, 1)
    const [{to, amount, payload}] = node.state.transfers
    assert.equal(to, people.alice.address)
    assert.equal(amount, '1')
    assert.equal(payload, undefined, 'no comment, no payload')
  },

  'a wrong transfer is refused with its reason and sends nothing': async (
    context
  ) => {
    const {page, node, people} = context
    node.state.transfers = []
    const bob = people.bob.address
    const wrong = [
      [{to: bob.slice(0, -1), amount: '1'}, "Incorrect 'To' address"],
      [{to: '', amount: '1'}, "Incorrect 'To' address"],
      [{to: bob, amount: '0'}, 'Incorrect Amount'],
      [{to: bob, amount: ''}, 'Incorrect Amount'],
      [
        {to: bob, amount: '1', comment: 'é'.repeat(129)},
        'The comment is too long',
      ],
    ]
    for (const [transfer, reason] of wrong) {
      // eslint-disable-next-line no-await-in-loop
      const {review} = await fillTransfer(context, transfer)
      // eslint-disable-next-line no-await-in-loop
      await review.click()
      // eslint-disable-next-line no-await-in-loop
      await refused(page, reason)
    }

    // The browser itself stops an amount under the minimum.
    const negative = await fillTransfer(context, {to: bob, amount: '-5'})
    await negative.review.click()
    await page.waitForTimeout(500)
    assert.deepEqual(node.state.transfers, [])
  },

  'a @name nobody holds, or held by nobody validated, gets nothing': async (
    context
  ) => {
    const {page, node} = context
    node.state.transfers = []
    for (const [to, reason] of [
      ['@nobody_here', 'Nobody holds @nobody_here'],
      ['@stranger', 'neither validated nor vouched for'],
    ]) {
      // eslint-disable-next-line no-await-in-loop
      const {drawer, review} = await fillTransfer(context, {to, amount: '1'})
      // eslint-disable-next-line no-await-in-loop
      await drawer.getByText(reason).waitFor()
      // eslint-disable-next-line no-await-in-loop
      await review.click()
      // eslint-disable-next-line no-await-in-loop
      await refused(page, "Incorrect 'To' address")
    }
    assert.deepEqual(node.state.transfers, [])
  },

  "the node's refusal is shown, and the transfer can be sent again": async (
    context
  ) => {
    const {page, node, people} = context
    const send = node.methods.dna_sendTransaction
    node.state.transfers = []
    node.methods.dna_sendTransaction = () => {
      throw new Error('insufficient funds')
    }
    const form = await fillTransfer(context, {
      to: people.bob.address,
      amount: '100',
      comment: 'kept',
    })
    await form.review.click()
    await form.send.click()
    await refused(page, 'insufficient funds')
    node.methods.dna_sendTransaction = send
    // Back to the fields, as they were.
    await form.drawer.getByRole('button', {name: 'Back'}).click()
    assert.equal(
      await form.drawer.locator('input[name=comment]').inputValue(),
      'kept'
    )
    await form.drawer.locator('input[name=amount]').fill('2')
    await form.review.click()
    await form.send.click()
    await until(() => node.state.transfers.length > 0, 'the transfer is sent')
    assert.equal(node.state.transfers.length, 1)
    assert.equal(node.state.transfers[0].amount, '2')
  },

  'the review warns of an address that looks like a known one, and stops a transfer over the balance':
    async (context) => {
      const {node, people} = context
      const me = people.me_tester.address
      const bob = people.bob.address
      node.state.transfers = []
      node.methods.bcn_transactions = () => ({
        transactions: [
          {type: 'send', from: me, to: bob, timestamp: 1790000000},
        ],
        token: null,
      })
      const twin = `${bob.slice(0, 6)}${'0'.repeat(32)}${bob.slice(-4)}`
      const fake = await fillTransfer(context, {to: twin, amount: '1'})
      await fake.review.click()
      await fake.drawer.getByText(`This is not ${bob}`).waitFor()

      // The amount alone is covered, not with the fee.
      const known = await fillTransfer(context, {to: bob, amount: '150'})
      await known.review.click()
      await known.drawer.getByText('You sent to this address before').waitFor()
      await known.drawer.getByText('Your balance does not cover').waitFor()
      assert(await known.send.isDisabled(), 'nothing to send')

      const estimate = node.methods.bcn_estimateTx
      node.methods.bcn_estimateTx = () => {
        throw new Error('nonce is too big')
      }
      const odd = await fillTransfer(context, {to: bob, amount: '1'})
      await odd.review.click()
      await odd.drawer.getByText('could not estimate this transfer').waitFor()
      assert(await odd.send.isEnabled(), 'the node has the last word')
      node.methods.bcn_estimateTx = estimate
      assert.deepEqual(node.state.transfers, [])
    },
}

runSteps('Money', steps)
