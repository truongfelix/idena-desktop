import React from 'react'
import {Ad} from '../../../shared/models/ad'
import {AdTarget} from '../../../shared/models/adKey'
import {Profile} from '../../../shared/models/profile'
import {AdBurnKey} from '../../../shared/models/adBurnKey'

export function useProtoProfileEncoder() {
  return {
    encodeAd: React.useCallback((ad) => new Ad(ad).toHex(), []),
    encodeAdTarget: React.useCallback(
      (adKey) => new AdTarget(adKey).toHex(),
      []
    ),
    encodeProfile: React.useCallback(
      (profile) => new Profile(profile).toHex(),
      []
    ),
  }
}

export function useProtoProfileDecoder() {
  return {
    decodeAd: React.useCallback((hex) => Ad.fromHex(hex), []),
    decodeAdTarget: React.useCallback((hex) => AdTarget.fromHex(hex), []),
    decodeProfile: React.useCallback((hex) => Profile.fromHex(hex), []),
    decodeAdBurnKey: React.useCallback((hex) => AdBurnKey.fromHex(hex), []),
  }
}
