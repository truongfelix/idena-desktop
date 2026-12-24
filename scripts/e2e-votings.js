#!/usr/bin/env node

// Oracle votings in the real app (e2e-social/app.js says how it is run; e2e-social/votings.js answers for the node):
// what the lists show, and what a vote, a termination and a new voting send.

const assert = require('assert')
const {runSteps, until} = require('./e2e-social/app')

// The app asks every 10 seconds whether its transaction is in a block.
const BLOCK_WAIT_MS = 30 * 1000

const valuesOf = ({args = []}) => args.map(({value}) => value)

/** Waits for the app's next transaction on a voting after the first `known` ones, and puts it in a block. */
async function mineNext(node, known, what) {
  await until(
    () => node.state.votingTxs.length > known,
    `${what} is sent`,
    BLOCK_WAIT_MS
  )
  const tx = node.state.votingTxs[known]
  node.mineTx(`0x${String(known + 1).padStart(64, 'f')}`)
  return tx
}

const tab = (page, name) => page.getByRole('button', {name, exact: true})

const steps = {
  'no voting is an empty list, not a failure': async ({page, visit}) => {
    await visit('oracles/list')
    await page.getByText('There are no votings for you').waitFor()
    await tab(page, 'My votings').click()
    await page.getByText('There are no votings yet.').waitFor()
    // The filter is kept: the next step starts from To Do.
    await tab(page, 'To Do').click()
    await page.getByText('There are no votings for you').waitFor()
  },

  'each tab shows its votings, and a tag narrows them': async ({
    page,
    node,
    people,
    visit,
  }) => {
    node.addVoting({title: 'Is the sky blue?'})
    node.addVoting({title: 'A launch to come', state: 'Pending'})
    node.addVoting({title: 'Not for me', isOracle: false})
    node.addVoting({title: 'Being counted', state: 'Counting'})
    node.addVoting({
      title: 'All done',
      state: 'Archive',
      author: people.me_tester.address,
      canTerminate: true,
      voteProofsCount: 3,
      votesCount: 3,
      votes: [
        {option: 0, count: 2, allCount: 2},
        {option: 1, count: 1, allCount: 1},
      ],
      result: 0,
      totalReward: '500',
    })
    await visit('oracles/list')
    const shown = async (yes, no) => {
      for (const title of yes)
        await page.getByText(title, {exact: true}).waitFor()
      for (const title of no)
        assert.equal(
          await page.getByText(title, {exact: true}).count(),
          0,
          `${title} is not here`
        )
    }
    await shown(
      ['Is the sky blue?', 'A launch to come'],
      ['Not for me', 'Being counted', 'All done']
    )
    const pending = page.locator('button[aria-pressed]', {hasText: 'Pending'})
    await pending.click()
    await page
      .getByText('Is the sky blue?', {exact: true})
      .waitFor({state: 'detached'})
    await shown(['A launch to come'], [])
    await pending.click()
    await shown(['Is the sky blue?', 'A launch to come'], [])

    await tab(page, 'Running').click()
    await shown(['Being counted'], ['Is the sky blue?', 'All done'])
    await tab(page, 'Closed').click()
    await shown(['All done'], ['Being counted'])
    await tab(page, 'My votings').click()
    await shown(['All done'], ['Not for me', 'Is the sky blue?'])
    await tab(page, 'All').click()
    await shown(['Not for me', 'Is the sky blue?', 'All done'], [])
    await tab(page, 'To Do').click()
    await shown(['Is the sky blue?'], ['Not for me'])
  },

  'a vote sends its proof and its secret vote, once': async ({
    page,
    node,
    people,
    visit,
  }) => {
    const voting = node.addVoting({
      title: 'Is water wet?',
      options: ['Wet', 'Dry'],
      minPayment: '2.5',
    })
    await visit(`oracles/view?id=${voting.contractAddress}`)
    await page.getByRole('heading', {name: 'Is water wet?'}).waitFor()
    const vote = page.getByRole('button', {name: 'Vote', exact: true})

    // Without a choice, nothing opens.
    await vote.click()
    await page.getByText('Please choose an option').first().waitFor()
    await page.getByText('Dry', {exact: true}).click()
    await vote.click()
    const drawer = page.getByRole('dialog')
    await drawer.getByText('Voting: Dry').waitFor()
    assert.deepEqual(node.state.votingTxs, [], 'nothing is sent yet')

    // The node's refusal is said, and one can try again.
    const estimate = node.methods.contract_estimateCall
    node.methods.contract_estimateCall = () => ({
      success: false,
      error: 'insufficient funds',
    })
    await drawer.getByRole('button', {name: 'Send'}).click()
    await page.getByText('Not enough funds to vote').first().waitFor()
    assert.deepEqual(node.state.votingTxs, [], 'nothing is sent')
    node.methods.contract_estimateCall = estimate

    await vote.click()
    await drawer.getByRole('button', {name: 'Send'}).click()
    const proof = await mineNext(node, 0, 'the proof')
    await page.getByText('Voting', {exact: true}).first().waitFor()
    await drawer.waitFor({state: 'detached', timeout: BLOCK_WAIT_MS})
    const [, secret, ...more] = node.state.votingTxs
    assert.deepEqual(more, [])
    for (const call of [proof, secret]) {
      assert.equal(call.contract, voting.contractAddress)
      assert.equal(call.from, people.me_tester.address)
    }
    assert.equal(proof.method, 'sendVoteProof')
    assert.equal(proof.amount, 2.5, "the voting's deposit")
    assert.equal(secret.method, 'sendVote')
    assert.equal(secret.amount, undefined, 'the deposit is paid once')
    assert.equal(valuesOf(secret)[0], '1', 'the second option')
    assert(secret.broadcastBlock > node.state.head, 'kept until the counting')

    // As the node says it after a reload.
    await visit(`oracles/view?id=${voting.contractAddress}`)
    await page.getByText('1 vote', {exact: true}).first().waitFor()
    assert.equal(await vote.count(), 0, 'no second vote')
  },

  'a voting for others cannot be voted, an unknown one says why': async ({
    page,
    node,
    visit,
  }) => {
    const other = [...node.votings.values()].find(({isOracle}) => !isOracle)
    await visit(`oracles/view?id=${other.contractAddress}`)
    await page.getByRole('heading', {name: 'Not for me'}).waitFor()
    await page.getByText('Vote', {exact: true}).hover()
    await page.getByText('This vote is not available to you.').waitFor()
    assert.equal(
      await page.getByRole('button', {name: 'Vote', exact: true}).count(),
      0
    )

    await visit(`oracles/view?id=0x${'7'.repeat(40)}`)
    await page.getByText('This oracle voting cannot be shown').waitFor()
    await page.getByText('oracle voting not found').waitFor()
  },

  'a finished voting shows its result, and is terminated by a red button':
    async ({page, node, people, visit}) => {
      const done = [...node.votings.values()].find(
        ({state}) => state === 'Archive'
      )
      const known = node.state.votingTxs.length
      await visit(`oracles/view?id=${done.contractAddress}`)
      await page.getByText('3 published votes').waitFor()
      assert.equal(await page.getByText('No winner selected').count(), 0)

      const terminate = page.getByRole('button', {name: 'Terminate'})
      await terminate.click()
      const drawer = page.getByRole('dialog')
      const confirm = drawer.getByRole('button', {name: 'Terminate'})
      await confirm.waitFor()
      const [red, green, blue] = await confirm.evaluate((button) =>
        getComputedStyle(button).backgroundColor.match(/\d+/g).map(Number)
      )
      assert(red > 2 * green && red > 2 * blue, 'the button is red')
      assert.equal(node.state.votingTxs.length, known, 'nothing is sent yet')
      await confirm.click()
      const tx = await mineNext(node, known, 'the termination')
      assert.equal(tx.kind, 'terminate')
      assert.equal(tx.contract, done.contractAddress)
      assert.deepEqual(valuesOf(tx), [people.me_tester.address])
      await page
        .getByText('Terminated', {exact: true})
        .first()
        .waitFor({timeout: BLOCK_WAIT_MS})
    },

  'a new voting is checked, published, then started': async ({
    page,
    node,
    visit,
  }) => {
    const balance = node.methods.dna_getBalance
    node.methods.dna_getBalance = () => ({...balance(), balance: '10000'})
    const known = node.state.votingTxs.length
    await visit('oracles/new')
    await page.getByText('Poll', {exact: true}).click()
    await page.getByRole('button', {name: 'Continue'}).click()

    // Incomplete: said at each field, nothing opens.
    const publish = page.getByRole('button', {name: 'Publish', exact: true})
    await publish.click()
    await page.getByText('You must provide title').waitFor()
    await page.getByText('You must provide at least 2 options').waitFor()

    await page.locator('#title').fill('Which colour?')
    await page.locator('#desc').fill('For the next flag')
    await page.getByPlaceholder('Option 1...').fill('Red')
    await page.getByPlaceholder('Option 2...').fill('Blue')
    await publish.click()
    const drawer = page.getByRole('dialog')
    assert.equal(node.state.votingTxs.length, known, 'nothing is sent yet')
    await drawer.getByRole('button', {name: 'Confirm'}).click()

    const deploy = await mineNext(node, known, 'the voting')
    assert.equal(deploy.kind, 'deploy')
    const [fact, , , , threshold, quorum, committee] = valuesOf(deploy)
    assert.deepEqual(
      JSON.parse(Buffer.from(fact.slice(2), 'hex').toString('utf8')),
      {
        title: 'Which colour?',
        desc: 'For the next flag',
        options: [
          {id: 0, value: 'Red'},
          {id: 1, value: 'Blue'},
        ],
      }
    )
    assert.deepEqual([threshold, quorum, committee], ['100', '1', '100'])

    const start = await mineNext(node, known + 1, 'its start')
    assert.equal(start.method, 'startVoting')
    // 5000 iDNA shared by the network's 1000 identities, for each of the 100 seats.
    assert.equal(start.amount, 500)
    await page.waitForURL(/oracles\/view/, {timeout: BLOCK_WAIT_MS})
    await page.getByRole('heading', {name: 'Which colour?'}).waitFor()
    await page.getByText('Open', {exact: true}).first().waitFor()
    assert.equal(node.state.votingTxs.length, known + 2)
    node.methods.dna_getBalance = balance
  },

  'a vote cut after its proof is completed at the next start': async ({
    page,
    node,
    visit,
  }) => {
    const known = node.state.votingTxs.length
    const {contractAddress} = node.addVoting({title: 'Is it cut?'})
    // The second transaction does not reach the node.
    const call = node.methods.contract_call
    node.methods.contract_call = (params) => {
      if (params[0].method === 'sendVote') throw new Error('no answer')
      return call(params)
    }
    await visit(`oracles/view?id=${contractAddress}`)
    await page.getByRole('heading', {name: 'Is it cut?'}).waitFor()
    await page.getByText('No', {exact: true}).click()
    const vote = page.getByRole('button', {name: 'Vote', exact: true})
    await vote.click()
    await page.getByRole('dialog').getByRole('button', {name: 'Send'}).click()
    // The proof is on its way: not a second one.
    const proof = await mineNext(node, known, 'the proof')
    assert.equal(proof.method, 'sendVoteProof')
    await page
      .getByRole('dialog')
      .waitFor({state: 'detached', timeout: BLOCK_WAIT_MS})
    assert.equal(await vote.count(), 0)
    assert.equal(node.state.votingTxs.length, known + 1)

    // Any page of the app, as after a restart.
    node.methods.contract_call = call
    await visit('home')
    await until(
      () => node.state.votingTxs.length === known + 2,
      'the secret vote is sent'
    )
    const secret = node.state.votingTxs[known + 1]
    assert.equal(secret.method, 'sendVote')
    assert.equal(secret.contract, contractAddress)
    assert.equal(secret.amount, undefined, 'the deposit is paid once')
    assert.equal(valuesOf(secret)[0], '1', 'the same option')
    assert(secret.broadcastBlock > 0, 'kept until the counting')
    // The app notes that it is sent just after the node has it. Closed in between, it sends it again on purpose: the
    // node holds a secret vote until the counting and cannot say it has it, and a lost one costs the whole vote.
    await until(async () => {
      const unsent = await page.evaluate(() =>
        window.database.get(
          {
            name: 'db',
            prefixes: [{name: 'secretVotes', options: {valueEncoding: 'json'}}],
          },
          'unsent'
        )
      )
      return unsent.ok && Object.keys(unsent.value).length === 0
    }, 'the app notes that the secret vote is sent')
    await visit('home')
    await page.waitForTimeout(2000)
    assert.equal(node.state.votingTxs.length, known + 2, 'sent once')
  },

  'a start still on its way is waited for, not offered again': async ({
    page,
    node,
    people,
    visit,
  }) => {
    const balance = node.methods.dna_getBalance
    node.methods.dna_getBalance = () => ({...balance(), balance: '10000'})
    const known = node.state.votingTxs.length
    const {contractAddress} = node.addVoting({
      title: 'Is it slow?',
      state: 'Pending',
      author: people.me_tester.address,
    })
    const open = async () => {
      await visit(`oracles/view?id=${contractAddress}`)
      await page.getByRole('heading', {name: 'Is it slow?'}).waitFor()
    }
    await open()
    const launch = page.getByRole('button', {name: 'Launch'})
    await launch.click()
    const drawer = page.getByRole('dialog')
    await drawer.getByRole('button', {name: 'Launch'}).click()
    await until(
      () => node.state.votingTxs.length === known + 1,
      'the start is sent'
    )

    // Another page load, as after a restart. The node still says "Pending".
    const starting = page.getByText('Starting', {exact: true}).first()
    await starting.waitFor()
    await open()
    await starting.waitFor()
    assert.equal(await launch.count(), 0, 'no second start')
    assert.equal(await drawer.count(), 0, 'nothing covers the page')

    await visit('oracles/list')
    await page.getByText('Is it slow?', {exact: true}).waitFor()
    await starting.waitFor()
    // The other one there, "A launch to come", can be started.
    await page.locator('button:disabled', {hasText: 'Launch'}).waitFor()

    await open()
    const start = await mineNext(node, known, 'the start')
    assert.equal(start.method, 'startVoting')
    await page
      .getByText('Open', {exact: true})
      .first()
      .waitFor({timeout: BLOCK_WAIT_MS})
    assert.equal(node.state.votingTxs.length, known + 1)
    node.methods.dna_getBalance = balance
  },

  'a long list goes on with Load more': async ({page, node, visit}) => {
    for (let i = 1; i <= 25; i += 1)
      node.addVoting({title: `Question ${i}`, state: 'Counting'})
    await visit('oracles/list')
    await tab(page, 'Running').click()
    const questions = page.getByText(/^Question \d+$/)
    const more = page.getByRole('button', {name: 'Load more votings'})
    await more.waitFor()
    assert((await questions.count()) < 25)
    await more.click()
    await until(
      async () => (await questions.count()) === 25,
      'every voting is shown, once'
    )
    await more.waitFor({state: 'detached'})
    await tab(page, 'To Do').click()
  },
}

runSteps('Votings', steps)
