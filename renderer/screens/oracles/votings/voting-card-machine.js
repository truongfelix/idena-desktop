import {assign, createMachine} from 'xstate'
import {log, sendParent} from 'xstate/lib/actions'
import {VotingStatus} from '../../../shared/types'
import {epochDb} from '../../../shared/utils/db'
import {pollTransaction} from './contract-calls'
import {
  setVotingStatus,
  votingServices,
  loadOwnerDeposit,
  votingStatusGuards,
} from './machine-helpers'
import {votingMiningStates} from './mining-states'

export const votingMachine = createMachine(
  {
    id: 'voting',
    initial: 'unknown',
    states: {
      unknown: {
        on: {
          '': [
            {target: 'idle.resolveStatus', cond: 'isIdle'},
            {target: 'mining.resolveStatus', cond: 'isMining'},
            {
              target: VotingStatus.Invalid,
              cond: ({status}) => status === VotingStatus.Invalid,
            },
          ],
        },
      },
      idle: {
        initial: 'resolveStatus',
        states: {
          resolveStatus: {
            on: {
              '': [
                {
                  target: VotingStatus.Pending,
                  cond: 'isPending',
                },
                {
                  target: VotingStatus.Open,
                  cond: 'isRunning',
                },
                {
                  target: VotingStatus.Voted,
                  cond: 'isVoted',
                },
                {
                  target: VotingStatus.Counting,
                  cond: 'isCounting',
                },
                {
                  target: VotingStatus.CanBeProlonged,
                  cond: 'isCanBeProlonged',
                },
                {
                  target: VotingStatus.Archived,
                  cond: 'isArchived',
                },
                {
                  target: `#voting.${VotingStatus.Invalid}`,
                  actions: ['setInvalid', 'persist'],
                },
              ],
            },
          },
          [VotingStatus.Pending]: {
            initial: 'idle',
            states: {
              idle: {
                on: {
                  REVIEW_START_VOTING: 'review',
                },
              },
              review: {
                invoke: {
                  src: 'loadOwnerDeposit',
                  onDone: {
                    actions: [
                      'applyOwnerDeposit',
                      sendParent(({id}) => ({type: 'REVIEW_START_VOTING', id})),
                    ],
                  },
                },
                on: {
                  START_VOTING: {
                    target: `#voting.mining.${VotingStatus.Starting}`,
                    actions: ['setStarting', 'persist'],
                  },
                  ERROR: {
                    actions: ['onError'],
                  },
                },
              },
            },
            on: {
              CANCEL: '.idle',
            },
          },
          [VotingStatus.Open]: {},
          [VotingStatus.Voted]: {},
          [VotingStatus.Counting]: {},
          [VotingStatus.CanBeProlonged]: {},
          [VotingStatus.Archived]: {},
          [VotingStatus.Terminated]: {},
          hist: {
            type: 'history',
          },
        },
        on: {
          ADD_FUND: {
            target: 'mining.funding',
            actions: ['setFunding', 'persist', log()],
          },
        },
      },
      mining: votingMiningStates('voting'),
      [VotingStatus.Invalid]: {
        on: {
          ADD_FUND: {
            target: 'mining.funding',
            actions: ['setFunding', 'persist', log()],
          },
        },
      },
    },
  },
  {
    actions: {
      setPending: setVotingStatus(VotingStatus.Pending),
      setFunding: assign({
        prevStatus: ({status}) => status,
        status: VotingStatus.Funding,
        balance: ({balance = 0}, {amount}) => balance + amount,
      }),
      setStarting: setVotingStatus(VotingStatus.Starting),
      setRunning: setVotingStatus(VotingStatus.Open),
      // A card shown again waits for what was sent from the voting's page.
      setVoted: setVotingStatus(VotingStatus.Voted),
      setArchived: setVotingStatus(VotingStatus.Archived),
      setTerminated: setVotingStatus(VotingStatus.Terminated),
      setInvalid: assign({
        status: VotingStatus.Invalid,
        errorMessage: (_, {error}) => error?.message,
      }),
      restorePrevStatus: assign({
        status: ({status, prevStatus}) => prevStatus || status,
      }),
      applyTx: assign({
        txHash: (_, {data}) => data,
      }),
      handleError: assign({
        errorMessage: (_, {error}) => error,
      }),
      onError: sendParent((_, {data}) => ({type: 'ERROR', data})),
      clearMiningStatus: assign({
        miningStatus: null,
        isResumed: false,
      }),

      persist: (context) => {
        epochDb('votings').put(context)
      },
      applyOwnerDeposit: assign({
        ownerDeposit: (_, {data}) => data,
      }),
    },
    services: {
      ...votingServices(),
      loadOwnerDeposit,
      pollStatus:
        ({txHash}) =>
        (cb) =>
          pollTransaction(txHash, cb),
    },
    guards: {
      ...votingStatusGuards(),
    },
  }
)
