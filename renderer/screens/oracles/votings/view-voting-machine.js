import {assign, createMachine} from 'xstate'
import {log, send} from 'xstate/lib/actions'
import {mapVoting} from './utils'
import {VotingStatus} from '../../../shared/types'
import {callRpc} from '../../../shared/utils/utils'
import {epochDb} from '../../../shared/utils/db'
import {ContractRpcMode} from './types'
import {
  createContractCaller,
  createContractReadonlyCaller,
  createContractDataReader,
  buildDynamicArgs,
  contractMaxFee,
  fetchContractBalanceUpdates,
  fetchVoting,
  pollTransaction,
} from './contract-calls'
import {
  setVotingStatus,
  votingServices,
  loadOwnerDeposit,
  votingStatusGuards,
} from './machine-helpers'
import {savePendingTx, withPendingTx} from './pending-tx'
import {keepSecretVote, sendSecretVote, voteSalt} from './secret-vote'
import {votingMiningStates} from './mining-states'

export const createViewVotingMachine = (id, epoch, address) =>
  createMachine(
    {
      id: 'viewVoting',
      context: {
        id,
        epoch,
        address,
        balanceUpdates: [],
      },
      on: {
        RELOAD: {
          target: 'loading',
          actions: [
            assign((context, event) => ({
              ...context,
              ...event,
            })),
          ],
        },
      },
      initial: 'loading',
      states: {
        loading: {
          invoke: {
            src: 'loadVoting',
            onDone: {
              target: 'loadOwnerDeposit',
              actions: ['applyVoting', 'clearLoadError', log()],
            },
            onError: {
              target: 'invalid',
              actions: ['setLoadError', log()],
            },
          },
        },
        loadOwnerDeposit: {
          invoke: {
            src: 'loadOwnerDeposit',
            onDone: [
              {
                target: 'mining',
                cond: 'isMining',
                actions: ['applyOwnerDeposit', log()],
              },
              {
                target: 'idle',
                actions: ['applyOwnerDeposit', log()],
              },
            ],
            onError: {
              target: 'invalid',
              actions: [log()],
            },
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
                    target: VotingStatus.Terminated,
                    cond: 'isTerminated',
                  },
                  {
                    target: `#viewVoting.${VotingStatus.Invalid}`,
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
                  on: {
                    START_VOTING: {
                      target: `#viewVoting.mining.${VotingStatus.Starting}`,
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
            terminating: {
              on: {
                TERMINATE: {
                  target: `#viewVoting.mining.${VotingStatus.Terminating}`,
                  actions: ['setTerminating', 'persist'],
                },
                CANCEL: 'hist',
              },
            },
            hist: {
              type: 'history',
            },
          },
          on: {
            ADD_FUND: {
              target: 'funding',
            },
            SELECT_OPTION: {
              actions: ['selectOption', log()],
            },
            REVIEW: [
              {
                actions: [
                  send({
                    type: 'ERROR',
                    data: {message: 'Please choose an option'},
                  }),
                ],
                cond: ({selectedOption = -1}) => selectedOption < 0,
              },
              {
                target: 'review',
              },
            ],
            TERMINATE: '.terminating',
            REFRESH: 'loading',
            ERROR: {
              actions: ['onError'],
            },
            REVIEW_PROLONG_VOTING: 'prolong',
            REVIEW_FINISH_VOTING: 'finish',
          },
        },
        review: {
          on: {
            VOTE: {
              target: `mining.${VotingStatus.Voting}`,
              actions: ['setVoting', 'persist'],
            },
            CANCEL: 'idle',
          },
        },
        funding: {
          on: {
            ADD_FUND: {
              target: `mining.${VotingStatus.Funding}`,
              actions: ['setFunding', 'persist'],
            },
            CANCEL: 'idle',
          },
        },
        prolong: {
          on: {
            PROLONG_VOTING: {
              target: `#viewVoting.mining.${VotingStatus.Prolonging}`,
              actions: ['setProlonging', 'persist'],
            },
            CANCEL: 'idle',
          },
        },
        finish: {
          on: {
            FINISH: {
              target: `#viewVoting.mining.${VotingStatus.Finishing}`,
              actions: ['setFinishing', 'persist'],
            },
            CANCEL: 'idle',
          },
        },
        mining: votingMiningStates('viewVoting'),
        invalid: {},
      },
    },
    {
      actions: {
        applyVoting: assign((context, {data}) => ({
          ...context,
          ...data,
        })),
        setFunding: assign({
          prevStatus: ({status}) => status,
          status: VotingStatus.Funding,
          balance: ({balance = 0}, {amount}) =>
            Number(balance) + Number(amount),
        }),
        setStarting: setVotingStatus(VotingStatus.Starting),
        setRunning: setVotingStatus(VotingStatus.Open),
        setVoting: setVotingStatus(VotingStatus.Voting),
        setProlonging: setVotingStatus(VotingStatus.Prolonging),
        setFinishing: setVotingStatus(VotingStatus.Finishing),
        setTerminating: setVotingStatus(VotingStatus.Terminating),
        setTerminated: setVotingStatus(VotingStatus.Terminated),
        setVoted: setVotingStatus(VotingStatus.Voted),
        setArchived: assign({
          status: VotingStatus.Archived,
        }),
        setInvalid: assign({
          status: VotingStatus.Invalid,
          errorMessage: (_, {error}) => error?.message,
        }),
        // The voting could not be read (the node has no oracle voting at this address, or did not answer)
        setLoadError: assign({
          loadError: (_, {data}) => data?.message || String(data),
        }),
        clearLoadError: assign({
          loadError: () => undefined,
        }),
        restorePrevStatus: assign({
          status: ({prevStatus}) => prevStatus,
        }),
        applyTx: assign({
          txHash: (_, {data}) => data,
        }),
        handleError: assign({
          errorMessage: (_, {error}) => error,
        }),
        clearMiningStatus: assign({
          miningStatus: null,
          isResumed: false,
        }),
        selectOption: assign({
          selectedOption: (_, {option}) => option,
        }),

        persist: (context) => {
          epochDb('votings').put(context)
        },
        applyOwnerDeposit: assign({
          ownerDeposit: (_, {data}) => data,
        }),
      },
      services: {
        // eslint-disable-next-line no-shadow
        loadVoting: async ({address, id}) => ({
          ...(await epochDb('votings')
            .load(id)
            .catch(() => null)),
          ...(await withPendingTx({
            ...mapVoting(await fetchVoting({id, address})),
            id,
          })),
          balanceUpdates: await fetchContractBalanceUpdates({
            address,
            contractAddress: id,
          }),
        }),
        loadOwnerDeposit,
        ...votingServices(),
        vote: async (
          // eslint-disable-next-line no-shadow
          {contractHash, selectedOption, gasCost, txFee, epoch},
          {from}
        ) => {
          const readonlyCallContract = createContractReadonlyCaller({
            contractHash,
          })
          const readContractData = createContractDataReader({contractHash})

          const proof = await readonlyCallContract('proof', 'hex', {
            value: from,
          })

          const {error} = proof
          if (error) throw new Error(error)

          const salt = await voteSalt({contractHash, epoch})

          const voteHash = await readonlyCallContract(
            'voteHash',
            'hex',
            {value: selectedOption, format: 'byte'},
            {value: salt}
          )

          const votingMinPayment = Number(
            await readContractData('votingMinPayment', 'dna')
          )

          const voteBlock = Number(
            await readonlyCallContract('voteBlock', 'uint64')
          )

          let callContract = createContractCaller({
            from,
            contractHash,
            amount: votingMinPayment,
            broadcastBlock: voteBlock,
            gasCost,
            txFee,
          })

          const {
            error: errorProof,
            gasCost: callGasCost,
            txFee: callTxFee,
          } = await callContract('sendVoteProof', ContractRpcMode.Estimate, {
            value: voteHash,
          })

          if (errorProof) throw new Error(errorProof)

          callContract = createContractCaller({
            from,
            contractHash,
            amount: votingMinPayment,
            broadcastBlock: voteBlock,
            gasCost: Number(callGasCost),
            txFee: Number(callTxFee),
          })

          const secretVote = {
            contractHash,
            from,
            epoch,
            option: selectedOption,
            broadcastBlock: voteBlock,
            gasCost: Number(callGasCost),
            txFee: Number(callTxFee),
          }
          // Kept before anything is paid: the app can be closed at any moment from here.
          await keepSecretVote(secretVote)

          const proofHash = await callContract(
            'sendVoteProof',
            ContractRpcMode.Call,
            {
              value: voteHash,
            }
          )

          await Promise.all([
            // Kept already, without it: the proof is paid, the vote goes on.
            keepSecretVote({...secretVote, proofHash}).catch(console.error),
            savePendingTx(contractHash, {
              txHash: proofHash,
              status: VotingStatus.Voting,
            }),
          ])

          try {
            await sendSecretVote(secretVote)
          } catch (error) {
            // The proof and its deposit are sent: no second one. The app sends the secret vote again by itself.
            console.error('The secret vote is not sent yet', error)
          }

          return proofHash
        },
        prolongVoting: async ({contractHash}, {from}) => {
          let callContract = createContractCaller({
            from,
            contractHash,
          })

          const {error, gasCost, txFee} = await callContract(
            'prolongVoting',
            ContractRpcMode.Estimate
          )

          if (error) throw new Error(error)

          callContract = createContractCaller({
            from,
            contractHash,
            gasCost: Number(gasCost),
            txFee: Number(txFee),
          })

          return callContract('prolongVoting')
        },
        finishVoting: async (contract, {from}) => {
          let callContract = createContractCaller({...contract, from})

          const {error, gasCost, txFee} = await callContract(
            'finishVoting',
            ContractRpcMode.Estimate
          )
          if (error) throw new Error(error)

          callContract = createContractCaller({
            ...contract,
            from,
            gasCost: Number(gasCost),
            txFee: Number(txFee),
          })

          return callContract('finishVoting')
        },
        terminateContract: async (
          {
            // eslint-disable-next-line no-shadow
            address,
            issuer = address,
            contractHash,
          },
          {from}
        ) => {
          const payload = {
            from,
            contract: contractHash,
            args: buildDynamicArgs([{value: issuer}]),
          }

          const {error, gasCost, txFee} = await callRpc(
            'contract_estimateTerminate',
            payload
          )
          if (error) throw new Error(error)

          return callRpc('contract_terminate', {
            ...payload,
            maxFee: contractMaxFee(gasCost, txFee),
          })
        },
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
