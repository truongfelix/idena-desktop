import React from 'react'
import {useQuery} from 'react-query'
import {useIdentityState} from '../providers/identity-context'
import {callRpc, HASH_IN_MEMPOOL, BLOCK_TIME} from '../utils/utils'

/** Asks at each block for the transaction `hash`, and calls `onMined` once, when a block holds it. */
export function useTrackTx(hash, {onMined, ...options} = {}) {
  const [enabled, setEnabled] = React.useState(Boolean(hash))

  // Two answers can come before the tracking stops: a second onMined would send what follows, and its iDNA, twice.
  const minedHashRef = React.useRef()

  React.useEffect(() => {
    setEnabled(Boolean(hash))
  }, [hash])

  return useLiveRpc('bcn_transaction', [hash], {
    enabled,

    onSuccess: (data) => {
      if (data.blockHash !== HASH_IN_MEMPOOL && minedHashRef.current !== hash) {
        minedHashRef.current = hash
        onMined?.(data)
        setEnabled(false)
      }
    },
    ...options,
  })
}

export function useRpc(method, params, options) {
  const rpcFetcher = useRpcFetcher()

  return useQuery([method, params], rpcFetcher, {
    notifyOnChangeProps: 'tracked',
    ...options,
  })
}

function useLiveRpc(method, params, {enabled = true, ...options} = {}) {
  const rpcFetcher = useRpcFetcher()

  const lastBlock = useLastBlock({enabled})

  return useQuery([method, params, lastBlock?.hash], rpcFetcher, {
    enabled,
    staleTime: Infinity,
    keepPreviousData: true,
    notifyOnChangeProps: 'tracked',
    ...options,
  })
}

export function useRpcFetcher() {
  return React.useCallback(
    ({queryKey: [method, params]}) => callRpc(method, ...params),
    []
  )
}

function useLastBlock(options) {
  return useRpc('bcn_lastBlock', [], {
    refetchInterval: (BLOCK_TIME / 2) * 1000,
    notifyOnChangeProps: 'tracked',
    ...options,
  }).data
}

export function useCoinbase() {
  const {address} = useIdentityState()
  return address
}

export function useBalance(address) {
  const {data} = useRpc('dna_getBalance', [address], {
    enabled: Boolean(address),
  })

  return data?.balance
}
