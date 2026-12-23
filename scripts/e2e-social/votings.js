// The oracle votings of the stand-in node (node.js), as idena-go answers them (stats/oraclevotings, api/contract_api.go):
// the same names, amounts as text, and no list at all when nothing matches.

const text = (value) => `0x${Buffer.from(value, 'utf8').toString('hex')}`

const NETWORK_SIZE = 1000
const PAGE = 20

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase()

/** Adds to `node` its votings: node.votings holds them, by address; node.addVoting() makes one. */
function addVotings(node, {me}) {
  const votings = new Map()
  const {methods, state} = node
  let count = 0

  const find = (address) => votings.get(String(address).toLowerCase())
  const known = (address) => {
    const voting = find(address)
    if (!voting) throw new Error('oracle voting not found')
    return voting
  }

  /** A voting: its texts ({title, desc, options, adCid}), its state and what else the node says of it. */
  const addVoting = ({
    title,
    desc = `About ${title}`,
    options = ['Yes', 'No'],
    adCid,
    canTerminate = false,
    ...rest
  }) => {
    count += 1
    const now = Date.now()
    const day = 864e5
    const voting = {
      contractAddress: `0x${count.toString(16).padStart(40, 'a')}`,
      author: `0x${'9'.repeat(40)}`,
      balance: '500',
      stake: '10',
      fact: text(
        JSON.stringify({
          title,
          desc,
          options: options.map((value, id) => ({id, value})),
          adCid,
        })
      ),
      voteProofsCount: 0,
      secretVotesCount: 0,
      votesCount: 0,
      state: 'Open',
      createTime: new Date(now - day - count * 1000).toISOString(),
      startTime: new Date(now - day).toISOString(),
      estimatedVotingFinishTime: new Date(now + day).toISOString(),
      estimatedPublicVotingFinishTime: new Date(now + 2 * day).toISOString(),
      estimatedTotalReward: '500',
      minPayment: '0',
      quorum: 1,
      committeeSize: 100,
      votingDuration: 4320,
      publicVotingDuration: 4320,
      winnerThreshold: 51,
      ownerFee: 0,
      isOracle: true,
      epochWithoutGrowth: 0,
      ownerDeposit: '500',
      hash: '0x00',
      canTerminate,
      ...rest,
    }
    votings.set(voting.contractAddress, voting)
    return voting
  }

  // What the node answers: without what only the stand-in knows.
  const view = ({canTerminate, ...voting}) => voting

  const receipt = (error = '') => ({
    success: !error,
    error,
    gasUsed: 1000,
    gasCost: '0.01',
    txFee: '0.01',
  })

  /** Keeps what the app sent; `effect` happens once a block holds it (node.mineTx). */
  const keep = (kind, call, effect) => {
    state.votingTxs.push({kind, ...call})
    const hash = `0x${String(state.votingTxs.length).padStart(64, 'f')}`
    state.effects.set(hash, effect)
    state.lastTx = hash
    return hash
  }

  const argsOf = ({args = []}) =>
    args.reduce((all, {index, value}) => ({...all, [index]: value}), {})

  state.votingTxs = []
  const social = {
    estimate: methods.contract_estimateCall,
    call: methods.contract_call,
  }

  Object.assign(methods, {
    dna_globalState: () => ({
      networkSize: NETWORK_SIZE,
      discriminationStakeThreshold: '0',
    }),

    contract_oracleVotings: ([
      {oracle, address, all, states = [], limit = PAGE, continuationToken},
    ]) => {
      const wanted = states.map((name) => name.toLowerCase())
      const found = [...votings.values()]
        .filter((voting) => {
          if (address) return same(voting.author, address)
          return all || (Boolean(oracle) && voting.isOracle)
        })
        .filter(
          (voting) =>
            wanted.length === 0 || wanted.includes(voting.state.toLowerCase())
        )
        .sort((a, b) => b.createTime.localeCompare(a.createTime))
      const from = Number(continuationToken ?? 0)
      const page = found.slice(from, from + limit).map(view)
      return {
        ...(page.length > 0 && {result: page}),
        ...(found.length > from + limit && {
          continuationToken: String(from + limit),
        }),
      }
    },
    contract_oracleVoting: ([address]) => view(known(address)),
    contract_oracleVotingBalanceUpdates: ([{contract}]) => {
      known(contract)
      return {}
    },

    contract_batchReadData: ([address, keys]) => {
      const voting = find(address)
      // The numbers the contract keeps, not the names the list gives.
      const stored = voting && {
        state: {pending: 0, archive: 2}[voting.state.toLowerCase()] ?? 1,
        fact: voting.fact,
        result: voting.result,
      }
      return keys.map(({key}) =>
        stored?.[key] === undefined
          ? {key, error: 'data is nil'}
          : {key, value: stored[key]}
      )
    },
    contract_readData: ([address, key]) => {
      if (key === 'votingMinPayment') return known(address).minPayment
      throw new Error('data is nil')
    },
    contract_readonlyCall: ([{contract, method}]) => {
      const voting = known(contract)
      if (method === 'voteHash') return text(`hash ${voting.contractAddress}`)
      if (method === 'voteBlock') return state.head + 4320
      if (method === 'proof' && voting.isOracle) return '0x01'
      throw new Error('invalid proof')
    },

    contract_estimateCall: ([call]) => {
      const voting = find(call.contract)
      if (!voting) return social.estimate([call])
      if (call.method === 'finishVoting' && voting.state !== 'Counting')
        return receipt('voting can not be finished')
      if (call.method === 'prolongVoting' && voting.state !== 'CanBeProlonged')
        return receipt('voting can not be prolonged')
      return receipt()
    },
    contract_call: ([call]) => {
      const voting = find(call.contract)
      if (!voting) return social.call([call])
      return keep('call', call, () => {
        if (call.method === 'sendVoteProof')
          Object.assign(voting, {
            state: 'Voted',
            voteProofsCount: voting.voteProofsCount + 1,
          })
        if (call.method === 'startVoting') voting.state = 'Open'
        if (call.method === 'finishVoting') voting.state = 'Archive'
      })
    },
    contract_estimateTerminate: ([{contract}]) =>
      receipt(
        known(contract).canTerminate ? '' : 'voting can not be terminated'
      ),
    contract_terminate: ([call]) =>
      keep('terminate', call, () => {
        known(call.contract).state = 'Terminated'
      }),

    // The address is the one the next voting gets.
    contract_estimateDeploy: () => ({
      ...receipt(),
      contract: `0x${(count + 1).toString(16).padStart(40, 'a')}`,
    }),
    contract_deploy: ([call]) => {
      const args = argsOf(call)
      return keep('deploy', call, () => {
        addVoting({
          title: '',
          fact: args[0],
          state: 'Pending',
          author: me.address,
          votingDuration: Number(args[2]),
          publicVotingDuration: Number(args[3]),
          winnerThreshold: Number(args[4]),
          quorum: Number(args[5]),
          committeeSize: Number(args[6]),
        })
      })
    },
  })

  Object.assign(node, {votings, addVoting})
}

module.exports = {addVotings, NETWORK_SIZE}
