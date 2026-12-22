// Whether an exported private key can be opened again, checked on this computer: nothing goes to the node, which
// could only try by importing it. The node's export (idena-go crypto/encryption.go) is AES-256-GCM, in hex:
// nonce(12) || the 32 bytes of the key + tag(16), under the SHA3-256 of the password.

import {secp256k1} from '@noble/curves/secp256k1.js'
import {addressOfPublicKey} from '../social/message-code'
import {sha3} from '../social/keccak'

const EXPORTED_KEY = /^[0-9a-f]{120}$/i

const toHex = (bytes) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

/**
 * {ok: true} when `key` opens with `password` and is the key of `address`; else {ok: false, reason}: 'format' (not an
 * exported key, or not all of it), 'password', or 'other' with the `address` it is the key of.
 */
export async function checkKeyBackup({key, password, address}) {
  const text = String(key ?? '').replace(/\s/g, '')
  if (!EXPORTED_KEY.test(text)) return {ok: false, reason: 'format'}
  const bytes = Uint8Array.from({length: text.length / 2}, (_, i) =>
    parseInt(text.slice(i * 2, i * 2 + 2), 16)
  )
  const cipherKey = await crypto.subtle.importKey(
    'raw',
    sha3(new TextEncoder().encode(password)),
    'AES-GCM',
    false,
    ['decrypt']
  )
  let secret
  try {
    secret = new Uint8Array(
      await crypto.subtle.decrypt(
        {name: 'AES-GCM', iv: bytes.slice(0, 12)},
        cipherKey,
        bytes.slice(12)
      )
    )
  } catch {
    return {ok: false, reason: 'password'}
  }
  try {
    const owner = addressOfPublicKey(
      toHex(secp256k1.getPublicKey(secret, false))
    )
    return owner === String(address).toLowerCase()
      ? {ok: true}
      : {ok: false, reason: 'other', address: owner}
  } catch {
    return {ok: false, reason: 'format'}
  } finally {
    secret.fill(0)
  }
}

export const BACKUP_LATER_MS = 30 * 24 * 60 * 60 * 1000

/** Whether to ask for a backup: the account holds something, no backup of it was checked, and "Later" is over. */
export function needsKeyBackup({
  identity,
  keyBackups,
  keyBackupLaterAt,
  now = Date.now(),
}) {
  const address = identity?.address?.toLowerCase()
  if (!address || keyBackups?.[address]) return false
  if (keyBackupLaterAt && now - keyBackupLaterAt < BACKUP_LATER_MS) return false
  return (
    Boolean(identity.isValidated) ||
    Number(identity.balance) > 0 ||
    Number(identity.stake) > 0
  )
}
