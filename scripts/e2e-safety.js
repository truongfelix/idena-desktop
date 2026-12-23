#!/usr/bin/env node

// The backup of the private key and the reminders, in the real app (e2e-social/app.js says how it is run).

const assert = require('assert')
const {createCipheriv, createHash, randomBytes} = require('crypto')
const {runSteps, until} = require('./e2e-social/app')

const PASSWORD = 'correct horse'

/** The private key of a test account (node.js makeAccounts), as the node exports it. */
function exportKey(name, password) {
  const secret = createHash('sha256').update(`idena e2e ${name}`).digest()
  const nonce = randomBytes(12)
  const cipher = createCipheriv(
    'aes-256-gcm',
    createHash('sha3-256').update(password).digest(),
    nonce
  )
  return Buffer.concat([
    nonce,
    cipher.update(secret),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString('hex')
}

/** Keeps the page's system notifications in window.shownReminders instead of showing them. */
const keepNotifications = (page) =>
  page.addInitScript(() => {
    window.shownReminders = []
    window.Notification = class {
      constructor(title, {body}) {
        window.shownReminders.push(`${title}: ${body}`)
      }
    }
  })

const reminders = (page) => page.evaluate(() => window.shownReminders)

const HOUR = 3600 * 1000

const steps = {
  'the backup is asked for until one has been opened': async ({
    page,
    node,
    visit,
  }) => {
    node.methods.dna_exportKey = ([password]) => {
      if (password === 'refused') throw new Error('the key is kept elsewhere')
      return exportKey('me_tester', password)
    }
    await visit('home')
    const later = page.getByRole('button', {name: 'Not now'})
    if (await later.isVisible()) await later.click()
    await page.getByRole('button', {name: 'Back up now'}).click()
    const dialog = page.getByRole('dialog')

    // The node's refusal is said, and one can try again.
    await dialog.locator('#password').fill('refused')
    await dialog.getByRole('button', {name: 'Export'}).click()
    await dialog.getByText('The node did not export the key.').waitFor()
    await dialog.getByRole('button', {name: 'Try again'}).click()

    await dialog.locator('#password').fill(PASSWORD)
    await dialog.getByRole('button', {name: 'Export'}).click()
    const code = await dialog.locator('input[type=password]').inputValue()
    assert.match(code, /^[0-9a-f]{120}$/)
    await dialog.getByRole('button', {name: 'Check my backup'}).click()

    const check = async (key, password) => {
      await page.locator('#backup-key').fill(key)
      await page.locator('#backup-password').fill(password)
      await page.getByRole('button', {name: 'Check', exact: true}).click()
    }
    await check(code.slice(0, 80), PASSWORD)
    await page.getByText('This is not an exported Idena key').waitFor()
    await check(code, 'wrong')
    await page.getByText('The password does not open this key').waitFor()
    await check(exportKey('alice', PASSWORD), PASSWORD)
    await page.getByText('it is the key of another address').waitFor()
    await check(code, PASSWORD)
    await page.getByText('Your backup works.').waitFor()
    await page.getByRole('button', {name: 'Done'}).click()
    await page
      .getByText('Back up your private key')
      .waitFor({state: 'detached'})

    // Remembered after a reload.
    await visit('settings/general')
    await page.getByText('Backup checked on').waitFor()
  },

  'a validation within the hour and missing flips are told of once': async ({
    page,
    node,
    visit,
  }) => {
    await keepNotifications(page)
    // Turned off, a kind stays silent.
    await visit('settings/general')
    await page.locator('label', {has: page.locator('#reminder-node')}).click()
    await until(
      () =>
        page
          .locator('#reminder-node')
          .isChecked()
          .then((on) => !on),
      'the switch is off'
    )
    const identity = node.methods.dna_identity
    node.methods.dna_identity = (args) => ({
      ...identity(args),
      requiredFlips: 3,
      flips: ['one'],
    })
    node.state.epoch = {
      ...node.state.epoch,
      nextValidation: new Date(Date.now() + HOUR / 2).toISOString(),
    }

    await until(
      async () => (await reminders(page)).length > 1,
      'both reminders are shown'
    )
    const shown = (await reminders(page)).sort()
    assert.equal(shown.length, 2, shown.join())
    assert.match(shown[0], /^Idena validation starts in less than an hour/)
    assert.match(shown[1], /^Your flips are missing: .* 2\./)

    await visit('home')
    await page.waitForTimeout(3000)
    assert.deepEqual(await reminders(page), [], 'not told twice')

    // The switch is kept.
    await visit('settings/general')
    assert(!(await page.locator('#reminder-node').isChecked()))
    assert(await page.locator('#reminder-flips').isChecked())
  },
}

runSteps('Safety', steps)
