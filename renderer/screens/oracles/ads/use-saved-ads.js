import {useQueries, useQuery, useQueryClient} from 'react-query'
import {useIdentity} from '../../../shared/providers/identity-context'
import {BLOCK_TIME} from '../../../shared/utils/utils'
import {AdStatus} from './types'
import {dexieDb} from '../../../shared/utils/dexieDb'
import {
  useRpc,
  useRpcFetcher,
  useCoinbase,
} from '../../../shared/hooks/use-node-query'
import {adReviewStatus, getAdVoting} from './review-voting'
import {adFallbackSrc, isValidImage} from './ad-content'
import {useProtoProfileDecoder} from './use-profile-coding'

export function useProfileAds() {
  const rpcFetcher = useRpcFetcher()

  const [{profileHash}, {forceUpdate}] = useIdentity()

  const {decodeProfile, decodeAd, decodeAdTarget} = useProtoProfileDecoder()

  const {data: profile, status: profileStatus} = useQuery({
    queryKey: ['ipfs_get', [profileHash]],
    queryFn: rpcFetcher,
    enabled: Boolean(profileHash),
    select: decodeProfile,
    staleTime: Infinity,
    notifyOnChangeProps: 'tracked',
  })

  const queryClient = useQueryClient()

  const decodedProfileAds = useQueries(
    profile?.ads?.map(({cid, target, ...ad}) => ({
      queryKey: ['decodedProfileAd', cid, target],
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
        ...decodeAdTarget(target),
        cid,
        target,
        ...ad,
      }),
      enabled: Boolean(cid),
      staleTime: Infinity,
    })) ?? []
  )

  const profileAds = useQueries(
    decodedProfileAds
      .filter(({data}) => Boolean(data?.contract))
      .map(({data}) => {
        const {cid, contract, target, ...ad} = data
        return {
          queryKey: ['profileAd', cid, contract, target],
          queryFn: async () => ({
            ...ad,
            cid,
            contract,
            target,
            status: AdStatus.Published,
          }),
        }
      })
  )

  const status =
    profileStatus === 'loading' ||
    (profileHash === undefined
      ? true
      : Boolean(profileHash) && profileStatus === 'idle') ||
    decodedProfileAds.some((ad) => ad.status === 'loading') ||
    profileAds.some((ad) => ad.status === 'loading')
      ? 'loading'
      : 'done'

  return {
    data: profileAds.map(({data}) => data) ?? [],
    status,
    refetch: forceUpdate,
  }
}

export function usePersistedAds(options) {
  const coinbase = useCoinbase()

  return useQuery(
    'usePersistedAds',
    async () => {
      const ads = await dexieDb.table('ads').where({author: coinbase}).toArray()

      return Promise.all(
        ads.map(async ({status, contract, thumb, media, ...ad}) => {
          const voting = contract ? await getAdVoting(contract) : null

          return {
            ...ad,
            thumb: isValidImage(thumb)
              ? URL.createObjectURL(thumb)
              : adFallbackSrc,
            media: isValidImage(media)
              ? URL.createObjectURL(media)
              : adFallbackSrc,
            contract,
            ...(contract ? adReviewStatus(status, voting) : {status}),
          }
        })
      )
    },
    {
      enabled: Boolean(coinbase),
      notifyOnChangeProps: 'tracked',
      staleTime: (BLOCK_TIME / 2) * 1000,
      ...options,
    }
  )
}

export function usePersistedAd(id) {
  return usePersistedAds({
    enabled: Boolean(id),
    select: (data) => data.find((ad) => ad.id === id),
  })
}

export function useIpfsAd(cid, options) {
  const {decodeAd} = useProtoProfileDecoder()

  return useRpc('ipfs_get', [cid], {
    enabled: Boolean(cid),
    select: decodeAd,
    staleTime: Infinity,
    notifyOnChangeProps: 'tracked',
    ...options,
  })
}
