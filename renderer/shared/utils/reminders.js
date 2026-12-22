// What the app reminds of with a system notification (components/reminders.js shows them): the validation, flips not
// made yet, a node that stopped answering, and mining that went off by itself.

import {EpochPeriod, IdentityStatus} from '../types'

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE

/** The switches in Settings: each is on until turned off. */
export const ReminderKind = {
  Validation: 'validation',
  Flips: 'flips',
  Node: 'node',
  Mining: 'mining',
}

// Who has a validation to come to; canValidate() leaves out the ones whose flips are missing.
const TAKES_PART = [
  IdentityStatus.Candidate,
  IdentityStatus.Newbie,
  IdentityStatus.Verified,
  IdentityStatus.Human,
  IdentityStatus.Suspended,
  IdentityStatus.Zombie,
]

export const missingFlips = (identity) =>
  Math.max(0, (identity?.requiredFlips || 0) - (identity?.flips || []).length)

/**
 * The reminders of the epoch due at `now`: [{id, kind, …}]. `id` is shown once an epoch. Someone who opens the app
 * late gets only the nearest one of each kind.
 */
export function validationReminders({now, epoch, identity}) {
  if (!epoch) return []
  if (epoch.currentPeriod === EpochPeriod.FlipLottery)
    return [{id: 'soon', kind: ReminderKind.Validation}]
  if (epoch.currentPeriod !== EpochPeriod.None) return []

  const left = new Date(epoch.nextValidation).getTime() - now
  if (!(left > 0) || !TAKES_PART.includes(identity?.state)) return []

  const due = []
  if (left <= HOUR) due.push({id: 'hour', kind: ReminderKind.Validation})
  else if (left <= 24 * HOUR)
    due.push({id: 'day', kind: ReminderKind.Validation})

  const count = missingFlips(identity)
  if (count > 0 && left <= 48 * HOUR)
    due.push({
      id: left <= 6 * HOUR ? 'flipsLast' : 'flips',
      kind: ReminderKind.Flips,
      count,
    })
  return due
}

export const NODE_DOWN_MS = 5 * MINUTE
export const NODE_FAILED_MS = MINUTE
// A longer pause between two looks: the computer slept.
const SLEPT_MS = 2 * MINUTE

/**
 * Follows the node: `state` is the last answer's (undefined at first). `isDue` once, when a node that answered has
 * been silent for a while, or the built-in one failed. `isWanted`: a node is meant to run.
 */
export function followNode(
  last,
  {now, isWanted, isLoading, isOffline, hasFailed}
) {
  const state = last ?? {}
  if (!isWanted || (isLoading && !hasFailed))
    return {state: {seenAt: now}, isDue: false}
  if (!isOffline) return {state: {wasUp: true, seenAt: now}, isDue: false}
  if (!state.wasUp && !hasFailed)
    return {state: {...state, seenAt: now}, isDue: false}

  const slept = now - (state.seenAt ?? now) > SLEPT_MS
  const downSince = slept ? now : state.downSince ?? now
  const limit = hasFailed ? NODE_FAILED_MS : NODE_DOWN_MS
  const isDue = !state.wasTold && now - downSince >= limit
  return {
    state: {
      wasUp: state.wasUp,
      downSince,
      wasTold: Boolean(state.wasTold) || isDue,
      seenAt: now,
    },
    isDue,
  }
}

export const MINING_OFF_MS = 10 * MINUTE
// The block that takes a "stop mining" comes well within it.
const STOP_TAKES_MS = HOUR

/**
 * Follows the mining status: `state` is {miner, stoppedAt, offSince}: the address last seen mining, and when the
 * person stopped it here. `isDue` once, when mining has been off for a while and the person did not stop it.
 */
export function followMining(last, {now, isReady, identity}) {
  const {miner = null, stoppedAt = null, offSince = null} = last ?? {}
  const idle = {state: {miner, stoppedAt, offSince: null}, isDue: false}
  if (!isReady || !identity?.address) return idle
  if (identity.online)
    return {
      state: {
        miner: identity.address,
        stoppedAt:
          stoppedAt && now - stoppedAt > STOP_TAKES_MS ? null : stoppedAt,
        offSince: null,
      },
      isDue: false,
    }
  if (!identity.canMine || miner !== identity.address) return idle
  const forgotten = {miner: null, stoppedAt: null, offSince: null}
  // Delegated, the pool mines.
  if (stoppedAt || identity.delegatee) return {state: forgotten, isDue: false}
  if (offSince && now - offSince >= MINING_OFF_MS)
    return {state: forgotten, isDue: true}
  return {state: {miner, stoppedAt, offSince: offSince ?? now}, isDue: false}
}
