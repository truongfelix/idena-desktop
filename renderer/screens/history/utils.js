// An address's history as its own node records it (dna_identityHistory), shaped for My Idena's timeline (its
// ceremonies and mining) and for Wallets (its transactions).

export const HistoryTab = {
  Ceremonies: 'ceremonies',
  Mining: 'mining',
}

export function parseHistoryTab(value) {
  return Object.values(HistoryTab).includes(value)
    ? value
    : HistoryTab.Ceremonies
}

/**
 * Where a link to the History page, gone since B-317, now leads: its transactions to Wallets, its ceremonies and
 * mining to My Idena's timeline, and another address's history to My Idena opened for that address.
 */
export function historyPageTarget(query = {}) {
  const {tab, address} = query
  if (tab === 'transactions') return {pathname: '/wallets', query: {}}
  const target = {}
  if (typeof address === 'string' && address) target.address = address
  if (Object.values(HistoryTab).includes(tab)) target.tab = tab
  return {pathname: '/home', query: target}
}

// Amounts arrive as decimal strings (iDNA).
export function toNumber(value) {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

const validatedStates = ['Newbie', 'Verified', 'Human']

export function isValidatedState(state) {
  return validatedStates.includes(state)
}

export const RewardKinds = [
  'staking',
  'candidate',
  'flips',
  'extraFlips',
  'invitations',
  'invitee',
  'reports',
  'validation',
]

export function earnedRewards(summary) {
  if (!summary?.rewards) return 0
  return RewardKinds.reduce(
    (sum, kind) => sum + toNumber(summary.rewards[kind]?.earned),
    0
  )
}

export function missedRewards(summary) {
  if (!summary?.rewards) return 0
  return RewardKinds.reduce(
    (sum, kind) => sum + toNumber(summary.rewards[kind]?.missed),
    0
  )
}

export const CeremonyResult = {
  Validated: 'validated',
  NotValidated: 'notValidated',
  // The address had no identity in the ceremony.
  Absent: 'absent',
  // Nobody was validated: identities kept their states.
  Failed: 'failed',
  Unknown: 'unknown',
}

// The ceremony's outcome for the address: from the node's validation summary when it recorded one, else from the
// validator flag the ceremony block wrote.
export function ceremonyResult({summary, validated}) {
  if (summary) {
    if (summary.validationFailed) return {kind: CeremonyResult.Failed}
    if (!summary.participated && summary.state === 'Undefined')
      return {kind: CeremonyResult.Absent}
    return {
      kind: isValidatedState(summary.state)
        ? CeremonyResult.Validated
        : CeremonyResult.NotValidated,
      prevState: summary.prevState,
      state: summary.state,
    }
  }
  if (validated === true) return {kind: CeremonyResult.Validated}
  if (validated === false) return {kind: CeremonyResult.NotValidated}
  return {kind: CeremonyResult.Unknown}
}

function hasActivity(row) {
  return (
    row.result.kind === CeremonyResult.Validated ||
    Boolean(row.summary?.participated) ||
    Boolean(row.score) ||
    row.flipsSubmitted > 0 ||
    row.shortAnswers ||
    row.longAnswers
  )
}

// One row per past ceremony the node knows, newest first, starting at the first one where the address shows any
// activity (older ceremonies say nothing about it).
// The number scan.idena.io shows for a validation: the epoch the ceremony opens. The node numbers it by the epoch it
// ends (dna_validationSummary, ?epoch= of the report page), one less: only the label changes.
export function validationEpochLabel(epoch) {
  return Number.isInteger(epoch) ? epoch + 1 : undefined
}

export function ceremonyRows(history) {
  if (!history?.epochs) return []
  const scores = new Map(
    (history.scores ?? [])
      .filter(({epoch}) => epoch !== null && epoch !== undefined)
      .map((score) => [score.epoch, score])
  )
  const rows = history.epochs
    .filter(
      ({epoch, ceremony, summary}) =>
        epoch < history.epoch && (ceremony || summary)
    )
    .map((item) => {
      const {epoch, ceremony, summary, transactions} = item
      let score = null
      if (summary?.participated && !summary.missed && summary.shortAnswers)
        score = {
          points: summary.shortAnswers.point,
          flips: summary.shortAnswers.flipsCount,
        }
      else if (scores.has(epoch))
        score = {
          points: scores.get(epoch).shortPoints,
          flips: scores.get(epoch).shortFlips,
        }
      return {
        epoch,
        time: ceremony?.time,
        height: ceremony?.height,
        summary,
        result: ceremonyResult(item),
        score,
        flipsSubmitted: transactions?.flips ?? 0,
        shortAnswers: Boolean(transactions?.shortAnswers),
        longAnswers: Boolean(transactions?.longAnswers),
        earned: earnedRewards(summary),
        missed: missedRewards(summary),
      }
    })
  let last = rows.length - 1
  while (last >= 0 && !hasActivity(rows[last])) last -= 1
  return rows.slice(0, last + 1)
}

// One row per epoch with recorded mining, newest first, and the totals.
export function miningRows(history) {
  const rows = (history?.epochs ?? [])
    .filter(({mining}) => mining)
    .map(({epoch, mining}) => {
      const proposerReward = toNumber(mining.proposerReward)
      const committeeReward = toNumber(mining.committeeReward)
      const penaltyBurnt = toNumber(mining.penaltyBurnt)
      return {
        epoch,
        proposedBlocks: mining.proposedBlocks,
        proposerReward,
        committeeBlocks: mining.committeeBlocks,
        committeeReward,
        penaltyBurnt,
        total: proposerReward + committeeReward - penaltyBurnt,
      }
    })
  const totals = rows.reduce(
    (sum, row) => ({
      proposedBlocks: sum.proposedBlocks + row.proposedBlocks,
      committeeBlocks: sum.committeeBlocks + row.committeeBlocks,
      total: sum.total + row.total,
    }),
    {proposedBlocks: 0, committeeBlocks: 0, total: 0}
  )
  return {rows, totals}
}

export const txTypeNames = {
  send: 'Transfer',
  activation: 'Invitation activated',
  invite: 'Invitation issued',
  killInvitee: 'Invitation terminated',
  kill: 'Identity terminated',
  killDelegator: 'Delegator removed',
  submitFlip: 'Flip submitted',
  deleteFlip: 'Flip deleted',
  submitAnswersHash: 'Short answers (hash)',
  submitShortAnswers: 'Short answers',
  submitLongAnswers: 'Long answers',
  evidence: 'Validation evidence',
  online: 'Mining status',
  changeProfile: 'Profile changed',
  deployContract: 'Contract deployed',
  callContract: 'Contract call',
  terminateContract: 'Contract terminated',
  delegate: 'Delegation',
  undelegate: 'Undelegation',
  replenishStake: 'Stake replenished',
  burn: 'Burn_amount',
  storeToIpfs: 'Stored to IPFS',
  changeGodAddress: 'God address changed',
}

// The English label of a transaction type (the page passes it through t()).
export function txTypeName({type, payload}) {
  if (type === 'online')
    return payload === '0x' ? 'Mining status Off' : 'Mining status On'
  return txTypeNames[type] ?? type
}

// Amount seen from the address: negative when it sent the coins.
export function signedAmount(tx, address) {
  const amount = toNumber(tx.amount)
  if (!amount) return 0
  return tx.from?.toLowerCase() === address?.toLowerCase() ? -amount : amount
}

export function counterParty(tx, address) {
  return tx.from?.toLowerCase() === address?.toLowerCase() ? tx.to : tx.from
}

// The filters of the transactions on Wallets.
export const TxFilter = {
  All: 'all',
  Sent: 'sent',
  Received: 'received',
  Contracts: 'contracts',
  Identity: 'identity',
  Other: 'other',
}

const contractTxTypes = new Set([
  'deployContract',
  'callContract',
  'terminateContract',
])

const identityTxTypes = new Set([
  'activation',
  'invite',
  'killInvitee',
  'kill',
  'killDelegator',
  'submitFlip',
  'deleteFlip',
  'submitAnswersHash',
  'submitShortAnswers',
  'submitLongAnswers',
  'evidence',
  'online',
  'delegate',
  'undelegate',
  'replenishStake',
  'changeProfile',
])

const sameAddress = (a, b) =>
  Boolean(a) && Boolean(b) && a.toLowerCase() === b.toLowerCase()

// Whether `tx` of `address` is shown under `filter`: Sent and Received are the transfers, Contracts the contract
// deploys, calls and terminations, Identity what the identity does (invitations, flips, answers, mining, stake),
// Other the rest (burns, IPFS storage, any kind added later).
export function matchesTxFilter(filter, tx, address) {
  switch (filter) {
    case TxFilter.Sent:
      return tx.type === 'send' && sameAddress(tx.from, address)
    case TxFilter.Received:
      return tx.type === 'send' && !sameAddress(tx.from, address)
    case TxFilter.Contracts:
      return contractTxTypes.has(tx.type)
    case TxFilter.Identity:
      return identityTxTypes.has(tx.type)
    case TxFilter.Other:
      return (
        tx.type !== 'send' &&
        !contractTxTypes.has(tx.type) &&
        !identityTxTypes.has(tx.type)
      )
    default:
      return true
  }
}
