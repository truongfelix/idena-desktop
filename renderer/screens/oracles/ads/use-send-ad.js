// The transactions of an ad: its review, its publication in the profile and its burnt coins.
import React from 'react'
import {useMutation, useQuery} from 'react-query'
import {CID} from 'multiformats'
import {callRpc, prependHex} from '../../../shared/utils/utils'
import {fetchNetworkSize} from '../../../shared/api/dna'
import {fetchProfileAds, sendToIpfs, sendTx} from './utils'
import {TxType, VotingStatus} from '../../../shared/types'
import {votingMinStake} from '../votings/utils'
import {
  buildContractDeploymentArgs,
  createContractCaller,
} from '../votings/contract-calls'
import {findPendingTx, savePendingTx} from '../votings/pending-tx'
import {ChangeProfileAttachment} from '../../../shared/models/changeProfileAttachment'
import {BurnAttachment} from '../../../shared/models/burnAttachment'
import {AdBurnKey} from '../../../shared/models/adBurnKey'
import {reviewAdHex} from './review-fees'
import {ContractRpcMode} from '../votings/types'
import {
  useRpc,
  useTrackTx,
  useCoinbase,
} from '../../../shared/hooks/use-node-query'
import {buildAdReviewVoting, adReviewDeposit} from './review-voting'
import {useProtoProfileEncoder} from './use-profile-coding'

export function useReviewAd({
  rewardsFund,
  onBeforeSubmit,
  onDeployContract,
  onStartVoting,
  onError,
}) {
  const {data: deployData, mutate} = useDeployAdContract({
    onBeforeSubmit,
    onSubmit: onDeployContract,
    onError,
  })

  const {
    data: startVotingHash,
    variables: startParams,
    mutate: startVoting,
  } = useStartAdVoting({
    rewardsFund,
    onError,
  })

  useTrackTx(deployData?.hash, {
    onMined: React.useCallback(() => {
      startVoting(deployData)
    }, [deployData, startVoting]),
    onError,
  })

  useTrackTx(startVotingHash, {
    onMined: React.useCallback(() => {
      onStartVoting(startParams)
    }, [startParams, onStartVoting]),
    onError,
  })

  return {
    submit: mutate,
    // The contract deployed by `submit` ({cid, contract}): once it exists, a new try only starts its voting.
    deployed: deployData,
    // The review of an ad whose contract is deployed but whose voting never started: start that voting only
    // (its stake is paid).
    start: React.useCallback(
      ({cid, contract}) => {
        onBeforeSubmit()
        startVoting({cid, contract})
      },
      [onBeforeSubmit, startVoting]
    ),
  }
}

function useDeployAdContract({onBeforeSubmit, onSubmit, onError}) {
  const {encodeAd} = useProtoProfileEncoder()

  const coinbase = useCoinbase()

  const {data: deployAmount} = useDeployContractAmount()

  return useMutation(
    async (ad) => {
      // Sent before the app was closed: that contract is waited for, not deployed (and staked) again.
      const sent =
        ad.contract && (await findPendingTx(ad.contract, {orMined: true}))
      if (sent?.status === VotingStatus.Deploying)
        return {cid: ad.cid, contract: ad.contract, hash: sent.txHash}

      const {cid} = await sendToIpfs(reviewAdHex(ad, encodeAd))

      const voting = {
        ...buildAdReviewVoting({title: ad.title}),
        adCid: cid,
      }

      const {error, ...estimateResult} = await callRpc(
        'contract_estimateDeploy',
        buildContractDeploymentArgs(
          voting,
          {from: coinbase, stake: deployAmount},
          ContractRpcMode.Estimate
        )
      )

      if (error) throw new Error(error)

      const hash = await callRpc(
        'contract_deploy',
        buildContractDeploymentArgs(voting, {
          from: coinbase,
          stake: deployAmount,
          gasCost: estimateResult?.gasCost,
          txFee: estimateResult?.txFee,
        })
      )

      const contract = estimateResult?.contract
      savePendingTx(contract, {
        txHash: hash,
        status: VotingStatus.Deploying,
      })

      return {cid, contract, hash}
    },
    {
      onMutate: onBeforeSubmit,
      onSuccess: onSubmit,
      onError,
    }
  )
}

function useStartAdVoting({rewardsFund, onError}) {
  const coinbase = useCoinbase()

  const {data: startAmount} = useStartAdVotingAmount()

  return useMutation(
    async (startParams) => {
      // Sent before the app was closed: a second start would pay the deposit again.
      const sent = await findPendingTx(startParams.contract, {orMined: true})
      if (sent?.status === VotingStatus.Starting) return sent.txHash

      const callerArgs = {
        contractHash: startParams?.contract,
        from: coinbase,
        amount: startAmount + rewardsFund,
      }

      let callContract = createContractCaller(callerArgs)

      const {error, gasCost, txFee} = await callContract(
        'startVoting',
        ContractRpcMode.Estimate
      )
      if (error) throw new Error(error)

      callContract = createContractCaller({
        ...callerArgs,
        gasCost: Number(gasCost),
        txFee: Number(txFee),
      })

      const hash = await callContract('startVoting')
      savePendingTx(startParams.contract, {
        txHash: hash,
        status: VotingStatus.Starting,
      })
      return hash
    },
    {onError}
  )
}

export function usePublishAd({onBeforeSubmit, onMined, onError}) {
  const {encodeAdTarget, encodeProfile} = useProtoProfileEncoder()

  const coinbase = useCoinbase()

  const {data, mutate} = useMutation(
    async (ad) => {
      const profileAds = await fetchProfileAds(coinbase)

      const encodedProfile = encodeProfile({
        ads: [
          ...profileAds,
          {
            target: encodeAdTarget(ad),
            cid: ad.cid,
            contract: ad.contract,
            author: ad.author ?? coinbase,
          },
        ],
      })

      const {cid: profileCid, hash: sendToIpfsHash} = await sendToIpfs(
        encodedProfile
      )

      const changeProfileHash = await sendTx({
        type: TxType.ChangeProfileTx,
        from: coinbase,
        payload: prependHex(
          new ChangeProfileAttachment({
            cid: CID.parse(profileCid).bytes,
          }).toHex()
        ),
      })

      return {
        profileCid,
        sendToIpfsHash,
        changeProfileHash,
      }
    },
    {
      onMutate: onBeforeSubmit,
      onError,
    }
  )

  const {data: txData} = useTrackTx(data?.changeProfileHash, {onMined, onError})

  return {
    data,
    txData,
    submit: mutate,
  }
}

export function useBurnAd({onMined, onError}) {
  const {encodeAdTarget} = useProtoProfileEncoder()

  const coinbase = useCoinbase()

  const {
    data: hash,
    mutate,
    reset,
  } = useMutation(
    async ({ad, amount}) =>
      sendTx({
        type: TxType.BurnTx,
        from: coinbase,
        amount,
        payload: prependHex(
          new BurnAttachment({
            key: new AdBurnKey({
              cid: ad.cid,
              target: encodeAdTarget(ad),
            }).toHex(),
          }).toHex()
        ),
      }),
    {
      onError,
    }
  )

  const {data: txData} = useTrackTx(hash, {
    onMined,
    onError,
  })

  return {
    data: hash,
    txData,
    submit: mutate,
    reset,
  }
}

export function useDeployContractAmount() {
  return useRpc('bcn_feePerGas', [], {
    select: votingMinStake,
  })
}

// The refundable deposit sent to start an ad review (utils.js adReviewDeposit).
export function useStartAdVotingAmount() {
  return useQuery(['useStartAdVotingAmount'], async () =>
    adReviewDeposit(await fetchNetworkSize())
  )
}
