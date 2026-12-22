import {
  MINING_OFF_MS,
  NODE_DOWN_MS,
  NODE_FAILED_MS,
  followMining,
  followNode,
  validationReminders,
} from './reminders'

const HOUR = 60 * 60 * 1000
const NOW = Date.UTC(2026, 11, 22, 12)

const ids = (left, identity = {state: 'Human'}, currentPeriod = 'None') =>
  validationReminders({
    now: NOW,
    epoch: {
      epoch: 161,
      currentPeriod,
      nextValidation: new Date(NOW + left).toISOString(),
    },
    identity,
  }).map(({id}) => id)

describe('validationReminders', () => {
  it('gives the nearest reminder only', () => {
    expect(ids(25 * HOUR)).toEqual([])
    expect(ids(24 * HOUR)).toEqual(['day'])
    expect(ids(HOUR)).toEqual(['hour'])
    expect(ids(0)).toEqual([])
  })

  it('says the validation starts soon during the lottery, then nothing', () => {
    expect(ids(0, undefined, 'FlipLottery')).toEqual(['soon'])
    expect(ids(0, undefined, 'ShortSession')).toEqual([])
  })

  it('leaves out who takes no part, and an unread epoch', () => {
    expect(ids(HOUR, {state: 'Undefined'})).toEqual([])
    expect(ids(HOUR, {})).toEqual([])
    expect(validationReminders({now: NOW, epoch: null})).toEqual([])
  })

  it('counts the flips not made', () => {
    const identity = {state: 'Human', requiredFlips: 3, flips: ['a']}
    expect(ids(49 * HOUR, identity)).toEqual([])
    expect(ids(48 * HOUR, identity)).toEqual(['flips'])
    expect(ids(6 * HOUR, identity)).toEqual(['day', 'flipsLast'])
    expect(ids(6 * HOUR, {...identity, flips: ['a', 'b', 'c']})).toEqual([
      'day',
    ])
    expect(ids(6 * HOUR, {...identity, flips: null})).toEqual([
      'day',
      'flipsLast',
    ])
  })
})

/** Looks at the node every 20 seconds for `ms`; the times (ms) a reminder was due. */
function watchNode(answer, ms, start = {state: undefined, at: 0}) {
  let {state} = start
  const due = []
  let at = start.at + 20000
  for (; at <= start.at + ms; at += 20000) {
    const next = followNode(state, {
      now: at,
      isWanted: true,
      isLoading: false,
      isOffline: true,
      hasFailed: false,
      ...answer,
    })
    state = next.state
    if (next.isDue) due.push(at)
  }
  return {state, due, at: at - 20000}
}

describe('followNode', () => {
  const up = () => watchNode({isOffline: false}, 60000)

  it('tells once of a node that went silent, and again after it was back', () => {
    const first = watchNode({}, 60 * 60000, up())
    expect(first.due).toHaveLength(1)
    expect(first.due[0]).toBeGreaterThanOrEqual(60000 + NODE_DOWN_MS)
    const back = watchNode({isOffline: false}, 60000, first)
    expect(watchNode({}, 60 * 60000, back).due).toHaveLength(1)
  })

  it('says nothing of a short silence, a start, or a node not wanted', () => {
    expect(watchNode({}, NODE_DOWN_MS, up()).due).toEqual([])
    expect(watchNode({}, 60 * 60000).due).toEqual([])
    expect(watchNode({isWanted: false}, 60 * 60000, up()).due).toEqual([])
  })

  it('tells of a built-in node that failed, even at its start', () => {
    const {due} = watchNode({hasFailed: true, isLoading: true}, 60 * 60000)
    expect(due).toEqual([20000 + NODE_FAILED_MS])
  })

  it('counts from the wake-up after the computer slept', () => {
    const before = watchNode({}, 60000, up())
    const {due} = watchNode({}, 60000, {...before, at: before.at + 8 * HOUR})
    expect(due).toEqual([])
  })
})

describe('followMining', () => {
  const identity = {address: '0x1', canMine: true, online: false}
  const look = (state, now, more = {}, isReady = true) =>
    followMining(state, {now, isReady, identity: {...identity, ...more}})
  const mining = look(undefined, NOW, {online: true}).state

  it('tells once when mining stays off', () => {
    const off = look(mining, NOW + 1)
    expect(off.isDue).toBe(false)
    const later = look(off.state, NOW + 1 + MINING_OFF_MS)
    expect(later.isDue).toBe(true)
    const after = look(later.state, NOW + 2 * MINING_OFF_MS)
    expect(look(after.state, NOW + 9 * MINING_OFF_MS).isDue).toBe(false)
  })

  it('says nothing when the person stopped it, also when seen a day later', () => {
    const stopped = look({...mining, stoppedAt: NOW}, NOW + 1, {online: true})
    const off = look(stopped.state, NOW + 24 * HOUR)
    expect(look(off.state, NOW + 25 * HOUR).isDue).toBe(false)
  })

  it('tells again once mining went on after a stop', () => {
    const on = look({...mining, stoppedAt: NOW}, NOW + 2 * HOUR, {online: true})
    const off = look(on.state, NOW + 3 * HOUR)
    expect(look(off.state, NOW + 4 * HOUR).isDue).toBe(true)
  })

  it('says nothing of an account that never mined, is delegated, or is not up to date', () => {
    const due = (state, more, isReady) =>
      look(look(state, NOW, more, isReady).state, NOW + HOUR, more, isReady)
        .isDue
    expect(due(undefined)).toBe(false)
    expect(due(mining, {address: '0x2'})).toBe(false)
    expect(due(mining, {delegatee: '0x3'})).toBe(false)
    expect(due(mining, {canMine: false})).toBe(false)
    expect(due(mining, {}, false)).toBe(false)
  })
})
