import {createHash, webcrypto} from 'crypto'
import {TextEncoder} from 'util'
import {sha3} from '../social/keccak'
import {BACKUP_LATER_MS, checkKeyBackup, needsKeyBackup} from './key-backup'

// Made by idena-go's crypto.Encrypt with the throwaway key 0x1111…11, which is no one's.
const KEY =
  'b42a8339f97e705e4167c78b5a899f01e410fa5145383e780579b328afae83cf03373e224bb32a014835b2bdca46fe8b2229fddf892799434a35ee97'
const PASSWORD = 'pässword 1'
const ADDRESS = '0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A'

beforeAll(() => {
  global.TextEncoder = TextEncoder
  Object.defineProperty(global, 'crypto', {
    value: webcrypto,
    configurable: true,
  })
})

describe('sha3', () => {
  it('is SHA3-256, at every length around a block', () => {
    for (const length of [0, 1, 135, 136, 137, 300]) {
      const data = Uint8Array.from({length}, (_, i) => i % 251)
      expect(Buffer.from(sha3(data)).toString('hex')).toBe(
        createHash('sha3-256').update(data).digest('hex')
      )
    }
  })
})

describe('checkKeyBackup', () => {
  const check = (more) =>
    checkKeyBackup({key: KEY, password: PASSWORD, address: ADDRESS, ...more})

  it("opens the node's own export", async () => {
    expect(await check()).toEqual({ok: true})
    expect(
      await check({key: ` ${KEY.slice(0, 60)}\n${KEY.slice(60)} `})
    ).toEqual({ok: true})
  })

  it('says a wrong password, or a changed character', async () => {
    const wrong = {ok: false, reason: 'password'}
    expect(await check({password: 'password 1'})).toEqual(wrong)
    expect(await check({key: KEY.replace(/.$/, '8')})).toEqual(wrong)
  })

  it('says a code that is not whole', async () => {
    const wrong = {ok: false, reason: 'format'}
    expect(await check({key: KEY.slice(0, -2)})).toEqual(wrong)
    expect(await check({key: 'hello'})).toEqual(wrong)
    expect(await check({key: undefined})).toEqual(wrong)
  })

  it("says whose key it is when it is another account's", async () => {
    expect(await check({address: `0x${'2'.repeat(40)}`})).toEqual({
      ok: false,
      reason: 'other',
      address: ADDRESS.toLowerCase(),
    })
  })
})

describe('needsKeyBackup', () => {
  const now = 1.7e12
  const identity = {address: ADDRESS, balance: '0', stake: '0'}
  const rich = {...identity, balance: '1'}

  it('asks who has something to lose', () => {
    expect(needsKeyBackup({identity, now})).toBe(false)
    expect(needsKeyBackup({identity: rich, now})).toBe(true)
    expect(
      needsKeyBackup({identity: {...identity, isValidated: true}, now})
    ).toBe(true)
    expect(needsKeyBackup({identity: {}, now})).toBe(false)
  })

  it('stops once this address has a checked backup', () => {
    const keyBackups = {[ADDRESS.toLowerCase()]: now}
    expect(needsKeyBackup({identity: rich, keyBackups, now})).toBe(false)
    expect(
      needsKeyBackup({identity: rich, keyBackups: {'0x1': now}, now})
    ).toBe(true)
  })

  it('waits after "Later"', () => {
    const later = (ago) =>
      needsKeyBackup({identity: rich, keyBackupLaterAt: now - ago, now})
    expect(later(1)).toBe(false)
    expect(later(BACKUP_LATER_MS)).toBe(true)
  })
})
