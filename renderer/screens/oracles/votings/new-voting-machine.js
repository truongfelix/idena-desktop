import {assign, createMachine} from 'xstate'
import {choose, log, send} from 'xstate/lib/actions'
import dayjs from 'dayjs'
import {
  votingFinishDate,
  stripOptions,
  hasValuableOptions,
  hasLinklessOptions,
  minOwnerDeposit,
} from './utils'
import {VotingStatus} from '../../../shared/types'
import {callRpc, isAddress} from '../../../shared/utils/utils'
import {epochDb} from '../../../shared/utils/db'
import {ContractRpcMode} from './types'
import {fetchNetworkSize} from '../../../shared/api/dna'
import {buildContractDeploymentArgs, pollTransaction} from './contract-calls'
import {savePendingTx} from './pending-tx'
import {
  setVotingStatus,
  RETRY_AFTER_MS,
  withNodeTimeout,
  votingServices,
} from './machine-helpers'

export const createNewVotingMachine = (epoch, address) =>
  createMachine(
    {
      id: 'newVoting',
      context: {
        epoch,
        address,
        options: [{id: 0}, {id: 1}],
        votingDuration: 4320,
        publicVotingDuration: 2160,
        quorum: 1,
        committeeSize: 100,
        shouldStartImmediately: true,
        dirtyBag: {},
        rewardsFund: 0,
      },
      initial: 'preload',
      states: {
        preload: {
          invoke: {
            src: 'preload',
            onDone: {
              target: 'choosingPreset',
              actions: ['applyPreloadData', log()],
            },
            onError: {
              target: 'preloadFailed',
              actions: ['setPreloadError', log()],
            },
          },
          initial: 'normal',
          states: {
            normal: {
              after: {
                1000: 'late',
              },
            },
            late: {},
          },
        },
        // The error stays on screen while the node is asked again, every 15 s or on Try again.
        preloadFailed: {
          initial: 'waiting',
          states: {
            waiting: {
              after: {
                [RETRY_AFTER_MS]: 'retrying',
              },
              on: {
                RETRY: 'retrying',
              },
            },
            retrying: {
              invoke: {
                src: 'preload',
                onDone: {
                  target: '#newVoting.choosingPreset',
                  actions: ['applyPreloadData', log()],
                },
                onError: {
                  target: 'waiting',
                  actions: ['setPreloadError', log()],
                },
              },
            },
          },
        },
        choosingPreset: {
          on: {
            CHOOSE_PRESET: {
              target: 'editing',
              actions: [
                choose([
                  {
                    actions: [
                      assign({
                        shouldStartImmediately: false,
                        winnerThreshold: String(51),
                        startDate: dayjs().add(1, 'w').toString(),
                        quorum: 5,
                      }),
                    ],
                    cond: (_, {preset}) => preset === 'fact',
                  },
                  {
                    actions: [
                      assign({
                        shouldStartImmediately: true,
                        winnerThreshold: String(100),
                        quorum: 1,
                        votingMinPayment: 0,
                        isFreeVoting: true,
                      }),
                    ],
                    cond: (_, {preset}) => preset === 'poll',
                  },
                  {
                    actions: [
                      assign({
                        shouldStartImmediately: false,
                        winnerThreshold: String(51),
                        quorum: 5,
                        votingMinPayment: 0,
                        isFreeVoting: true,
                      }),
                    ],
                    cond: (_, {preset}) => preset === 'decision',
                  },
                ]),
                log(),
              ],
            },
            CANCEL: 'editing',
          },
        },
        editing: {
          on: {
            CHANGE: {
              actions: ['setContractParams', 'setDirty', log()],
            },
            CHANGE_COMMITTEE: {
              target: '.updateOwnerDeposit',
              actions: ['setContractParams', 'setDirty', log()],
            },
            SET_DIRTY: {
              actions: 'setDirty',
            },
            SET_OPTIONS: {
              actions: [
                'setOptions',
                send({type: 'SET_DIRTY', id: 'options'}),
                log(),
              ],
            },
            ADD_OPTION: {
              actions: ['addOption'],
            },
            REMOVE_OPTION: {
              actions: ['removeOption'],
            },
            SET_WHOLE_NETWORK: [
              {
                target: '.updateOwnerDeposit',
                actions: [assign({isWholeNetwork: true})],
                cond: (_, {checked}) => checked,
              },
              {
                actions: [assign({isWholeNetwork: false})],
              },
            ],
            PUBLISH: [
              {
                target: 'publishing',
                actions: [log()],
                cond: 'isValidForm',
              },
              {
                actions: [
                  'onInvalidForm',
                  send(
                    ({
                      options,
                      startDate,
                      shouldStartImmediately,
                      isCustomOwnerAddress,
                      ownerAddress,
                      ...context
                    }) => ({
                      type: 'SET_DIRTY',
                      ids: [
                        hasValuableOptions(options) &&
                        hasLinklessOptions(options)
                          ? null
                          : 'options',
                        shouldStartImmediately || startDate
                          ? null
                          : 'startDate',
                        isCustomOwnerAddress && !isAddress(ownerAddress)
                          ? 'ownerAddress'
                          : null,
                        ...['title', 'desc'].filter((f) => !context[f]),
                      ].filter((v) => v),
                    })
                  ),
                  log(),
                ],
              },
            ],
          },
          initial: 'idle',
          states: {
            idle: {},
            updateOwnerDeposit: {
              invoke: {
                src: () => fetchNetworkSize(),
                onDone: {
                  target: 'idle',
                  actions: [
                    assign((context, {data}) => {
                      const committeeSize = context.isWholeNetwork
                        ? data
                        : context.committeeSize
                      return {
                        ...context,
                        committeeSize,
                        networkSize: data,
                        ownerDeposit: minOwnerDeposit(data, committeeSize),
                      }
                    }),
                  ],
                },
              },
            },
          },
        },
        publishing: {
          initial: 'review',
          states: {
            review: {
              on: {
                ERROR: {actions: ['onError']},
                CANCEL: {actions: send('EDIT')},
                CONFIRM: 'deploy',
              },
            },
            deploy: {
              initial: 'estimating',
              states: {
                estimating: {
                  invoke: {
                    src: 'estimateDeployContract',
                    onDone: {
                      target: 'deploying',
                      actions: [log()],
                    },
                    onError: {
                      actions: ['onError', send('PUBLISH_FAILED'), log()],
                    },
                  },
                },
                deploying: {
                  initial: 'submitting',
                  states: {
                    submitting: {
                      invoke: {
                        src: 'deployContract',
                        onDone: {
                          target: 'mining',
                          actions: ['applyDeployResult', log()],
                        },
                        onError: {
                          actions: ['onError', send('PUBLISH_FAILED'), log()],
                        },
                      },
                    },
                    mining: {
                      invoke: {
                        src: 'pollStatus',
                      },
                      on: {
                        MINED: [
                          {
                            actions: [
                              send((_, {from, balance}) => ({
                                type: 'START_VOTING',
                                from,
                                balance,
                              })),
                            ],
                            cond: 'shouldStartImmediately',
                          },
                          {
                            target: 'persist',
                            actions: ['setPending', log()],
                          },
                        ],
                        TX_NULL: {
                          actions: ['onError', send('PUBLISH_FAILED'), log()],
                        },
                      },
                    },
                    persist: {
                      invoke: {
                        src: 'persist',
                        onDone: {
                          actions: [send('DONE')],
                        },
                        onError: {
                          actions: ['onError', send('EDIT'), log()],
                        },
                      },
                    },
                  },
                },
              },
              on: {
                START_VOTING: VotingStatus.Starting,
              },
            },
            [VotingStatus.Starting]: {
              initial: 'submitting',
              states: {
                submitting: {
                  invoke: {
                    src: (context, {from, balance}) =>
                      votingServices().startVoting(context, {from, balance}),
                    onDone: {
                      target: 'mining',
                      actions: [
                        assign({
                          txHash: (_, {data}) => data,
                        }),
                        ({id, txHash}) => {
                          savePendingTx(id, {
                            txHash,
                            status: VotingStatus.Starting,
                          })
                        },
                        log(),
                      ],
                    },
                    onError: {
                      actions: ['onError', send('PUBLISH_FAILED'), log()],
                    },
                  },
                },
                mining: {
                  invoke: {
                    src: 'pollStartStatus',
                  },
                  on: {
                    MINED: {
                      target: 'persist',
                      actions: ['setRunning', log()],
                    },
                    // The voting is published, only its start was lost: it stays pending, startable from its page.
                    TX_NULL: {
                      target: 'persist',
                      actions: ['setPending', 'onError', log()],
                    },
                  },
                },
                persist: {
                  invoke: {
                    src: 'persist',
                    onDone: {
                      actions: [send('DONE')],
                    },
                    onError: {
                      actions: ['onError', send('EDIT'), log()],
                    },
                  },
                },
              },
            },
          },
          on: {
            DONE: 'done',
            EDIT: 'editing',
            PUBLISH_FAILED: 'editing',
          },
        },
        done: {
          entry: ['onDone', 'persist'],
        },
      },
    },
    {
      actions: {
        applyPreloadData: assign(
          (context, {data: [feePerGas, networkSize]}) => ({
            ...context,
            feePerGas,
            networkSize,
            ownerDeposit: minOwnerDeposit(networkSize, context.committeeSize),
          })
        ),
        setPreloadError: assign({
          preloadError: (_, {data}) => data?.message || String(data),
        }),
        applyDeployResult: assign((context, {data: {txHash, voting}}) => ({
          ...context,
          txHash,
          ...voting,
        })),
        applyTx: assign({
          txHash: (_, {data: {txHash}}) => txHash,
        }),
        setContractParams: assign((context, {id, value}) => ({
          ...context,
          [id]: value,
        })),
        setOptions: assign({
          options: ({options}, {id, value}) => {
            const idx = options.findIndex((o) => o.id === id)
            return [
              ...options.slice(0, idx),
              {...options[idx], value},
              ...options.slice(idx + 1),
            ]
          },
        }),
        addOption: assign({
          options: ({options}) =>
            options.concat({
              id: Math.max(...options.map(({id}) => id)) + 1,
            }),
        }),
        removeOption: assign({
          options: ({options}, {id}) => options.filter((o) => o.id !== id),
        }),
        setDirty: assign({
          dirtyBag: ({dirtyBag}, {id, ids = []}) => ({
            ...dirtyBag,
            [id]: true,
            ...ids.reduce(
              (acc, curr) => ({
                ...acc,
                [curr]: true,
              }),
              {}
            ),
          }),
        }),
        setPending: setVotingStatus(VotingStatus.Pending),
        setRunning: setVotingStatus(VotingStatus.Open),

        persist: (context) => {
          epochDb('votings').put(context)
        },
      },
      services: {
        estimateDeployContract: async (voting, {from, balance, stake}) => {
          const {error, ...result} = await callRpc(
            'contract_estimateDeploy',
            buildContractDeploymentArgs(
              voting,
              {from, stake},
              ContractRpcMode.Estimate
            )
          )
          if (error) throw new Error(error)
          return {...result, from, balance, stake}
        },
        deployContract: async (
          // eslint-disable-next-line no-shadow
          {address, ...voting},
          {data: {contract, from, balance, stake, gasCost, txFee}}
        ) => {
          const txHash = await callRpc(
            'contract_deploy',
            buildContractDeploymentArgs(voting, {from, stake, gasCost, txFee})
          )

          const nextVoting = {
            ...voting,
            id: contract,
            options: stripOptions(voting.options),
            contractHash: contract,
            issuer: address,
            createDate: Date.now(),
            startDate: voting.shouldStartImmediately
              ? Date.now()
              : voting.startDate,
            finishDate: votingFinishDate(voting),
          }

          await epochDb('votings').put({
            ...nextVoting,
            txHash,
            status: VotingStatus.Deploying,
          })

          return {txHash, voting: nextVoting, from, balance}
        },
        pollStatus:
          ({txHash}, {data: {from, balance}}) =>
          (cb) =>
            pollTransaction(txHash, cb, {
              mined: {type: 'MINED', from, balance},
              dropped: {
                type: 'TX_NULL',
                data: {
                  message:
                    'The voting is not published: the node dropped its transaction. You can publish it again.',
                },
              },
            }),
        pollStartStatus:
          ({txHash}) =>
          (cb) =>
            pollTransaction(txHash, cb, {
              dropped: {
                type: 'TX_NULL',
                data: {
                  message:
                    'The voting is published but not started: the node dropped the transaction that starts it. Start it from its page.',
                },
              },
            }),
        persist: (context) => epochDb('votings').put(context),
        preload: () =>
          withNodeTimeout(
            Promise.all([callRpc('bcn_feePerGas'), fetchNetworkSize()])
          ),
      },
      guards: {
        shouldStartImmediately: ({
          shouldStartImmediately,
          isCustomOwnerAddress,
        }) => shouldStartImmediately && !isCustomOwnerAddress,
        isValidForm: ({
          title,
          desc,
          options,
          startDate,
          shouldStartImmediately,
          committeeSize,
          isCustomOwnerAddress,
          ownerAddress,
        }) =>
          title &&
          desc &&
          hasValuableOptions(options) &&
          hasLinklessOptions(options) &&
          (startDate || shouldStartImmediately) &&
          Number(committeeSize) > 0 &&
          (!isCustomOwnerAddress ||
            (isCustomOwnerAddress && isAddress(ownerAddress))),
      },
    }
  )
