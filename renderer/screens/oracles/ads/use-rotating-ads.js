import {useInterval} from '@chakra-ui/react'
import React from 'react'
import {useQueries, useQuery, useQueryClient} from 'react-query'
import {AdTarget} from '../../../shared/models/adKey'
import {useIdentity} from '../../../shared/providers/identity-context'
import {
  currentOs,
  selectProfileHash,
  isTargetedAd,
  calculateTotalAdScore,
} from './utils'
import {AdBurnKey} from '../../../shared/models/adBurnKey'
import {competingBurns} from './competitors'
import {useLanguage} from '../../../shared/hooks/use-language'
import {useRpc, useRpcFetcher} from '../../../shared/hooks/use-node-query'
import {getAdVoting, isApprovedVoting} from './review-voting'
import {useProtoProfileDecoder} from './use-profile-coding'

export function useRotatingAds(limit = 3) {
  const rpcFetcher = useRpcFetcher()

  const burntCoins = useTargetedAds()

  const addresses = [...new Set(burntCoins?.map(({address}) => address))]

  const profileHashes = useQueries(
    addresses.map((address) => ({
      queryKey: ['dna_identity', [address]],
      queryFn: rpcFetcher,
      staleTime: 5 * 60 * 1000,
      notifyOnChangeProps: ['data', 'error'],
      select: selectProfileHash,
    }))
  )

  const {decodeAd, decodeProfile, decodeAdTarget} = useProtoProfileDecoder()

  const profiles = useQueries(
    profileHashes.map(({data: cid}) => ({
      queryKey: ['ipfs_get', [cid]],
      queryFn: rpcFetcher,
      enabled: Boolean(cid),
      select: decodeProfile,
      staleTime: Infinity,
      notifyOnChangeProps: ['data'],
    }))
  )

  const profileAdVotings = useQueries(
    profiles
      .map(({data}) => data?.ads)
      .flat()
      .map((ad) => ({
        queryKey: ['profileAdVoting', ad?.contract],
        queryFn: () => getAdVoting(ad?.contract),
        enabled: Boolean(ad?.contract),
        staleTime: 5 * 60 * 1000,
        select: (data) => ({...data, cid: ad?.cid}),
      }))
  )

  const approvedProfileAdVotings = profileAdVotings?.filter(({data}) =>
    isApprovedVoting(data)
  )

  const queryClient = useQueryClient()

  const decodedProfileAds = useQueries(
    burntCoins
      ?.filter(({key}) =>
        approvedProfileAdVotings.some(
          ({data}) => data?.cid === AdBurnKey.fromHex(key).cid
        )
      )
      .map(({key, address, amount}) => {
        const {cid} = AdBurnKey.fromHex(key)
        return {
          queryKey: ['decodedRotatingAd', [cid]],
          queryFn: async () => ({
            ...decodeAd(
              await queryClient
                .fetchQuery({
                  queryKey: ['ipfs_get', [cid]],
                  queryFn: rpcFetcher,
                  staleTime: Infinity,
                })
                .catch(() => '')
            ),
            cid,
            author: address,
            amount: Number(amount),
          }),
          enabled: Boolean(cid),
          staleTime: Infinity,
        }
      }) ?? []
  )

  return (
    decodedProfileAds
      ?.map(({data}) => {
        if (data) {
          const burn = burntCoins.find(({cid}) => cid === data.cid)

          if (burn) {
            return {
              ...data,
              totalScore: calculateTotalAdScore({
                target: decodeAdTarget(burn.target),
                burnAmount: burn.amount,
              }),
            }
          }

          return data
        }

        return undefined
      })
      .filter(Boolean) ?? []
  )
    .sort((a, b) => b.totalScore - a.totalScore)
    .slice(0, limit)
}

export function useRotateAds(maybeTiming) {
  const ads = useRotatingAds()

  const timing = React.useMemo(() => maybeTiming ?? [10, 7, 5], [maybeTiming])

  const intervalsRef = React.useRef(timing)

  React.useEffect(() => {
    intervalsRef.current = timing
  }, [timing])

  const [currentIndex, setCurrentIndex] = React.useState(0)

  useInterval(
    () => {
      setCurrentIndex((currentIndex + 1) % ads.length)
    },
    ads.length > 0 ? intervalsRef.current[currentIndex] * 1000 : null
  )

  return {
    ads,
    currentIndex,
    prev() {
      setCurrentIndex((currentIndex - 1 + ads.length) % ads.length)
    },
    next() {
      setCurrentIndex((currentIndex + 1) % ads.length)
    },
    setCurrentIndex,
  }
}

export function useTargetedAds() {
  const [{age, stake}] = useIdentity()

  const language = useLanguage()

  const currentTarget = React.useMemo(
    () =>
      new AdTarget({
        language: language.lng,
        os: typeof window !== 'undefined' ? currentOs() : '',
        age,
        stake,
      }),
    [age, language, stake]
  )

  const {decodeAdTarget} = useProtoProfileDecoder()

  const {data: approvedBurntCoins} = useApprovedBurntCoins()

  return React.useMemo(
    () =>
      approvedBurntCoins?.filter((burn) =>
        isTargetedAd(
          decodeAdTarget(AdBurnKey.fromHex(burn.key).target),
          currentTarget
        )
      ),
    [approvedBurntCoins, currentTarget, decodeAdTarget]
  )
}

export function useCompetingAds(cid, target) {
  const {decodeAdTarget} = useProtoProfileDecoder()

  const {data: approvedBurntCoins} = useApprovedBurntCoins()

  return React.useMemo(() => {
    if (Boolean(cid) && Boolean(target)) {
      return competingBurns(approvedBurntCoins, cid, target, decodeAdTarget)
    }
  }, [approvedBurntCoins, cid, decodeAdTarget, target])
}

export function useBurntCoins(options) {
  return useRpc('bcn_burntCoins', [], {
    staleTime: 5 * 60 * 1000,
    notifyOnChangeProps: 'tracked',
    ...options,
  })
}

export function useApprovedBurntCoins() {
  const queryClient = useQueryClient()

  const {decodeProfile, decodeAdBurnKey} = useProtoProfileDecoder()

  const {data: burntCoins, status: burntCoinsStatus} = useBurntCoins({
    select: (data) =>
      data?.map(({address, key, amount}) => ({
        address,
        key,
        ...decodeAdBurnKey(key),
        amount,
      })) ?? [],
    notifyOnChangeProps: 'tracked',
  })

  const rpcFetcher = useRpcFetcher()

  return useQuery({
    queryKey: ['approvedAdOffers'],
    queryFn: () =>
      Promise.all(
        burntCoins.map(async (burn) => {
          const identity = await queryClient.fetchQuery({
            queryKey: ['dna_identity', [burn.address]],
            queryFn: rpcFetcher,
            staleTime: 5 * 60 * 1000,
          })

          if (identity.profileHash) {
            const profile = await queryClient.fetchQuery({
              queryKey: ['ipfs_get', [identity.profileHash]],
              queryFn: rpcFetcher,
              staleTime: Infinity,
            })

            const {ads} = decodeProfile(profile)

            const ad = ads.find(({cid}) => cid === burn.cid)

            if (ad) {
              const voting = await getAdVoting(ad.contract)
              return isApprovedVoting(voting) ? burn : null
            }
          }
        })
      ),
    enabled: burntCoinsStatus === 'success',
    select: React.useCallback((data) => data.filter(Boolean), []),
    notifyOnChangeProps: 'tracked',
  })
}
