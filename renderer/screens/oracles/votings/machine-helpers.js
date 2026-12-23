// Services, guards and actions shared by the voting machines.
import {assign} from 'xstate'
import {areSameCaseInsensitive, callRpc} from '../../../shared/utils/utils'
import {eitherStatus, minOwnerDeposit} from './utils'
import {VotingStatus} from '../../../shared/types'
import {ContractRpcMode} from './types'
import {fetchNetworkSize} from '../../../shared/api/dna'
import {
  createContractCaller,
  NODE_ANSWER_TIMEOUT_MS,
  withTimeout,
} from './contract-calls'

export const isVotingStatus =
  (targetStatus) =>
  ({status}) =>
    areSameCaseInsensitive(status, targetStatus)

export const isVotingMiningStatus =
  (targetStatus) =>
  ({status, txHash}) =>
    status === targetStatus && Boolean(txHash)

export const setVotingStatus = (status) =>
  assign({
    prevStatus: ({status: currentStatus}) => currentStatus,
    status,
  })

export const RETRY_AFTER_MS = 15 * 1000

export const withNodeTimeout = (promise) =>
  withTimeout(
    promise,
    NODE_ANSWER_TIMEOUT_MS,
    'The node did not answer in time'
  )

export function votingServices() {
  return {
    addFund: ({contractHash}, {amount, from}) =>
      callRpc('dna_sendTransaction', {
        to: contractHash,
        from,
        amount,
      }),
    startVoting: async (contract, {from, balance, amount = balance}) => {
      let callContract = createContractCaller({...contract, from, amount})

      const {error, gasCost, txFee} = await callContract(
        'startVoting',
        ContractRpcMode.Estimate
      )
      if (error) throw new Error(error)

      callContract = createContractCaller({
        ...contract,
        from,
        amount,
        gasCost: Number(gasCost),
        txFee: Number(txFee),
      })

      return callContract('startVoting')
    },
  }
}

export async function loadOwnerDeposit({committeeSize}) {
  const networkSize = await fetchNetworkSize()
  return minOwnerDeposit(networkSize, committeeSize)
}

export function votingStatusGuards() {
  return {
    isIdle: eitherStatus(
      VotingStatus.Pending,
      VotingStatus.Open,
      VotingStatus.Voted,
      VotingStatus.Counting,
      VotingStatus.Archived
    ),
    isMining: ({status, txHash}) =>
      Boolean(txHash) &&
      eitherStatus(
        VotingStatus.Deploying,
        VotingStatus.Funding,
        VotingStatus.Starting,
        VotingStatus.Voting,
        VotingStatus.Prolonging,
        VotingStatus.Finishing,
        VotingStatus.Terminating
      )({status}),
    isDeploying: isVotingMiningStatus(VotingStatus.Deploying),
    isFunding: isVotingMiningStatus(VotingStatus.Funding),
    isStarting: isVotingMiningStatus(VotingStatus.Starting),
    isPending: isVotingStatus(VotingStatus.Pending),
    isRunning: isVotingStatus(VotingStatus.Open),
    isVoted: isVotingStatus(VotingStatus.Voted),
    isCounting: isVotingStatus(VotingStatus.Counting),
    isCanBeProlonged: isVotingStatus(VotingStatus.CanBeProlonged),
    isVoting: isVotingMiningStatus(VotingStatus.Voting),
    isFinishing: isVotingMiningStatus(VotingStatus.Finishing),
    isProlonging: isVotingMiningStatus(VotingStatus.Prolonging),
    isTerminating: isVotingMiningStatus(VotingStatus.Terminating),
    isArchived: isVotingStatus(VotingStatus.Archived),
    isTerminated: isVotingStatus(VotingStatus.Terminated),
    shouldSubmit: ({miningStatus}) => !miningStatus,
    shouldPollStatus: ({miningStatus}) => miningStatus === 'mining',
  }
}
