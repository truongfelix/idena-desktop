/* eslint-disable no-use-before-define */
import i18n from '../../../i18n'
import {Profile} from '../../../shared/models/profile'
import {
  areSameCaseInsensitive,
  callRpc,
  prependHex,
} from '../../../shared/utils/utils'

export const OS = {
  Windows: 'windows',
  macOS: 'macos',
  Linux: 'linux',
  iOS: 'ios',
  Android: 'android',
}

export function currentOs() {
  switch (true) {
    case /Android/.test(navigator.userAgent):
      return OS.Android
    case /iPhone|iPad|iPod/.test(navigator.userAgent):
      return OS.iOS
    case /Win/.test(navigator.userAgent):
      return OS.Windows
    case /Mac/.test(navigator.userAgent):
      return OS.macOS
    case /Linux/.test(navigator.userAgent):
      return OS.Linux
    default:
      return null
  }
}

export const isTargetedAd = (targetA, targetB) =>
  compareNullish(targetA.language, targetB.language, areSameCaseInsensitive) &&
  compareNullish(targetA.os, targetB.os, areSameCaseInsensitive) &&
  compareNullish(
    targetA.age,
    targetB.age,
    (ageA, ageB) => Number(ageB) >= Number(ageA)
  ) &&
  compareNullish(
    targetA.stake,
    targetB.stake,
    (stakeA, stakeB) => Number(stakeB) >= Number(stakeA)
  )

export const compareNullish = (field, targetField, condition) =>
  field ? condition(field, targetField) : true

export const selectProfileHash = (data) => data.profileHash

/**
 * The ads in the address's profile, none when it has no profile. A failed read throws: publishing writes the
 * whole list back, and an empty list read by mistake removed the campaigns already in the profile.
 */
export async function fetchProfileAds(address) {
  try {
    const {profileHash} = await callRpc('dna_identity', address)

    return profileHash
      ? Profile.fromHex(await callRpc('ipfs_get', profileHash)).ads ?? []
      : []
  } catch (error) {
    console.error('Error fetching ads for identity', address, error?.message)
    throw new Error(
      i18n.t(
        'Cannot read the campaigns already in your profile. Nothing was sent, try again later.'
      )
    )
  }
}

export async function sendTx(params) {
  return callRpc('dna_sendTransaction', params)
}

export async function sendToIpfs(hex) {
  const cid = await callRpc('ipfs_add', prependHex(hex), true)

  const hash = await callRpc('dna_storeToIpfs', {cid})

  return {
    cid,
    hash,
  }
}

export function calculateTotalAdScore({target, burnAmount}) {
  return burnAmount * calculateTargetScore(target)
}

export function calculateTargetScore(target) {
  return (
    calculateTargetParamWeight(target?.language, 22) *
    calculateTargetParamWeight(target?.os, 5)
  )
}

export const calculateTargetParamWeight = (param, weight) =>
  param ? weight : 1
