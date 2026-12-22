/* global BigInt */
// What the review of a transfer says before it is sent: exact amounts, and whether the address is a known one.

import {dnaToFloatString} from '../../shared/utils/dna'

const DECIMALS = 18
const NUMBER = /^(\d*)(?:\.(\d*))?(?:e([+-]?\d{1,3}))?$/i

/**
 * An amount in iDNA (as typed, or as the node gives it) in the chain's smallest unit, or null when it is no amount.
 * Digits under the smallest unit are dropped, as the node does. A JavaScript number would lose digits.
 */
export function toUnits(amount) {
  const [, whole = '', fraction = '', exponent = '0'] =
    NUMBER.exec(String(amount ?? '').trim()) ?? []
  if (!whole && !fraction) return null
  const digits = whole + fraction
  const point = whole.length + Number(exponent) + DECIMALS
  if (point <= 0) return BigInt(0)
  return BigInt(digits.slice(0, point).padEnd(point, '0'))
}

const fromUnits = (units) =>
  units < BigInt(0) ? `-${dnaToFloatString(-units)}` : dnaToFloatString(units)

/**
 * {total, left, isTooMuch} of a transfer, as decimal texts. An unknown fee counts for nothing; without a known balance
 * `left` is null and nothing is too much.
 */
export function transferSums({amount, fee, balance}) {
  const total = (toUnits(amount) ?? BigInt(0)) + (toUnits(fee) ?? BigInt(0))
  const available = toUnits(balance)
  if (available === null)
    return {total: fromUnits(total), left: null, isTooMuch: false}
  return {
    total: fromUnits(total),
    left: fromUnits(available - total),
    isTooMuch: total > available,
  }
}

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase()

/** The ends people compare: an address made to be mistaken for another shares them. */
const ends = (address) =>
  `${address.slice(2, 6)}${address.slice(-4)}`.toLowerCase()

const PAGE = 100
const MAX_PAGES = 10

/**
 * What the account's earlier transactions say of `to`: {lastAt} (ms) when it sent there before, and
 * {lookalike} when it did not but did to an address with the same first and last characters. Reads up to a thousand
 * transactions, newest first, from `readPage({address, count, token})` (bcn_transactions).
 */
export async function earlierTransfers({from, to}, readPage) {
  let token
  let lookalike = null
  for (let page = 0; page < MAX_PAGES; page += 1) {
    // eslint-disable-next-line no-await-in-loop
    const answer = await readPage({address: from, count: PAGE, token})
    for (const tx of answer?.transactions ?? []) {
      if (tx.to && same(tx.from, from)) {
        if (same(tx.to, to))
          return {
            isKnown: true,
            lastAt: tx.timestamp * 1000,
            lookalike: null,
          }
        if (!lookalike && ends(tx.to) === ends(to)) lookalike = tx.to
      }
    }
    token = answer?.token
    if (!token) break
  }
  return {isKnown: false, lastAt: null, lookalike}
}
