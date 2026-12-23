import {assign, spawn, createMachine} from 'xstate'
import {choose, log, send, sendParent} from 'xstate/lib/actions'
import dayjs from 'dayjs'
import {
  fetchVotings,
  createContractCaller,
  buildContractDeploymentArgs,
  isVotingStatus,
  isVotingMiningStatus,
  eitherStatus,
  createContractReadonlyCaller,
  createContractDataReader,
  buildDynamicArgs,
  contractMaxFee,
  setVotingStatus,
  votingFinishDate,
  votingStatuses,
  fetchContractBalanceUpdates,
  stripOptions,
  hasValuableOptions,
  fetchVoting,
  mapVoting,
  fetchLastOpenVotings,
  hasLinklessOptions,
  minOwnerDeposit,
  NODE_ANSWER_TIMEOUT_MS,
  pollTransaction,
  withTimeout,
} from './utils'
import {VotingStatus} from '../../../shared/types'
import {callRpc, isAddress} from '../../../shared/utils/utils'
import {epochDb, requestDb, subDb} from '../../../shared/utils/db'
import {ContractRpcMode, VotingListFilter} from './types'
import {fetchNetworkSize} from '../../../shared/api/dna'

const RETRY_AFTER_MS = 15 * 1000

const withNodeTimeout = (promise) =>
  withTimeout(
    promise,
    NODE_ANSWER_TIMEOUT_MS,
    'The node did not answer in time'
  )

export const votingListMachine = createMachine(
  {
    id: 'votingList',
    context: {
      votings: [],
      filter: VotingListFilter.Todo,
      statuses: [],
      showAll: false,
    },
    on: {
      REFRESH: 'loading',
      // The page can open before the app knows whose votings to ask for: the list then starts again.
      IDENTITY: {
        target: 'preload',
        cond: (context, {address, epoch}) =>
          Boolean(address) &&
          (address !== context.address || epoch !== context.epoch),
        actions: [
          assign({
            address: (_, {address}) => address,
            epoch: (_, {epoch}) => epoch,
          }),
        ],
      },
      ERROR: {
        actions: ['onError'],
      },
    },
    initial: 'preload',
    states: {
      preload: {
        invoke: {
          src: 'preload',
          onDone: {
            target: 'loading',
            actions: ['applyPreloadData', log()],
          },
          onError: {
            target: 'loading',
            actions: ['onError', log()],
          },
        },
      },
      loading: {
        invoke: {
          src: 'loadVotings',
          onDone: {
            target: 'loaded',
            actions: ['applyVotings', log()],
          },
          onError: {
            target: 'failure',
            actions: ['setError', log()],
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
      loaded: {
        on: {
          FILTER: {
            target: 'loading',
            actions: [
              'setFilter',
              'persistFilter',
              choose([
                {
                  actions: ['onResetLastVotingTimestamp'],
                  cond: ({prevFilter}, {value}) =>
                    prevFilter === VotingListFilter.Todo &&
                    value !== VotingListFilter.Todo,
                },
              ]),
            ],
          },
          TOGGLE_SHOW_ALL: {
            target: 'loading',
            actions: ['toggleShowAll', 'persistFilter'],
          },
          REVIEW_START_VOTING: {
            actions: [
              assign({
                startingVotingRef: ({votings}, {id}) =>
                  votings.find(({id: currId}) => currId === id)?.ref,
              }),
              log(),
            ],
          },
        },
        initial: 'idle',
        states: {
          idle: {
            on: {
              LOAD_MORE: 'loadingMore',
              TOGGLE_STATUS: {
                target: 'filtering',
                actions: ['applyStatuses', 'persistFilter', log()],
              },
            },
          },
          loadingMore: {
            invoke: {
              src: 'loadVotings',
              onDone: {
                target: 'idle',
                actions: ['applyMoreVotings', log()],
              },
              onError: {
                target: 'idle',
                actions: ['setError', 'onError', log()],
              },
            },
          },
          filtering: {
            invoke: {
              src: 'loadVotings',
              onDone: {
                target: 'idle',
                actions: ['applyVotings', log()],
              },
              onError: {
                target: 'idle',
                actions: ['setError', 'onError', log()],
              },
            },
          },
        },
      },
      // The error stays on screen while the list is asked again, every 15 s or on Try again.
      failure: {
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
              src: 'loadVotings',
              onDone: {
                target: '#votingList.loaded',
                actions: ['applyVotings', log()],
              },
              onError: {
                target: 'waiting',
                actions: ['setError', log()],
              },
            },
          },
        },
        on: {
          FILTER: {target: 'loading', actions: ['setFilter', 'persistFilter']},
          TOGGLE_STATUS: {
            target: 'loading',
            actions: ['applyStatuses', 'persistFilter', log()],
          },
        },
      },
    },
  },
  {
    actions: {
      applyVotings: assign({
        votings: ({epoch, address}, {data: {votings}}) =>
          votings.map((voting) => ({
            ...voting,
            ref: spawn(
              // eslint-disable-next-line no-use-before-define
              votingMachine.withContext({...voting, epoch, address})
            ),
          })),
        continuationToken: (_, {data: {continuationToken}}) =>
          continuationToken,
      }),
      applyMoreVotings: assign({
        votings: ({votings, epoch, address}, {data: {votings: nextVotings}}) =>
          votings.concat(
            nextVotings.map((voting) => ({
              ...voting,
              ref: spawn(
                // eslint-disable-next-line no-use-before-define
                votingMachine.withContext({
                  ...voting,
                  epoch,
                  address,
                })
              ),
            }))
          ),
        continuationToken: (_, {data: {continuationToken}}) =>
          continuationToken,
      }),
      applyPreloadData: assign((context, {data}) => ({
        ...context,
        ...data,
      })),
      setFilter: assign({
        prevFilter: ({filter}) => filter,
        filter: (_, {value}) => value,
        statuses: [],
        continuationToken: null,
      }),
      applyStatuses: assign({
        statuses: ({statuses}, {value}) =>
          statuses.includes(value)
            ? statuses.filter((s) => s !== value)
            : statuses.concat(value),
        continuationToken: null,
      }),
      toggleShowAll: assign({
        showAll: (_, {value}) => value !== 'owned',
      }),
      persistFilter: ({filter, statuses, showAll}) => {
        subDb(requestDb(), 'votings', {valueEncoding: 'json'}).put('filter', {
          filter,
          statuses,
          showAll,
        })
      },
      setError: assign({
        errorMessage: (_, {data}) => data?.message,
      }),
    },
    services: {
      loadVotings: async ({address, filter, statuses, continuationToken}) => {
        const {result, continuationToken: nextContinuationToken} =
          await withNodeTimeout(
            fetchVotings({
              all: [VotingListFilter.All, VotingListFilter.Own].some(
                (s) => s === filter
              ),
              own: filter === VotingListFilter.Own,
              oracle: address,
              'states[]': (statuses.length
                ? statuses
                : votingStatuses(filter)
              ).join(','),
              continuationToken,
            })
          )

        const knownVotings = (result ?? []).map(mapVoting)

        const db = epochDb('votings')

        await db.batchPut(knownVotings)

        const votingDb = subDb(requestDb(), 'votings')

        const prevLastVotingTimestamp = await (async () => {
          try {
            return await votingDb.get('lastVotingTimestamp')
          } catch (error) {
            if (error.notFound) {
              return new Date(0)
            }
          }
        })()

        // Without an address yet, this says nothing of what was seen: every voting would be marked as new.
        if (filter === VotingListFilter.Todo && address) {
          const lastVotings = await withNodeTimeout(
            fetchLastOpenVotings({
              oracle: address,
              limit: 1,
            })
          )
          const createTime = lastVotings?.[0]?.createTime ?? new Date(0)

          await votingDb.put('lastVotingTimestamp', createTime)
          await votingDb.put('prevLastVotingTimestamp', prevLastVotingTimestamp)
        }

        return {
          votings: await Promise.all(
            knownVotings.map(async ({id, ...voting}) => ({
              ...(await db.load(id)),
              id,
              ...voting,
              isNew:
                filter === VotingListFilter.Todo &&
                new Date(voting.createDate) > new Date(prevLastVotingTimestamp),
            }))
          ),
          continuationToken: nextContinuationToken,
        }
      },
      preload: async () => {
        try {
          return JSON.parse(await subDb(requestDb(), 'votings').get('filter'))
        } catch (error) {
          if (!error.notFound) throw new Error(error)
        }
      },
    },
  }
)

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
      }),
      // eslint-disable-next-line no-shadow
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
        // eslint-disable-next-line no-shadow
        persist: (context) => {
          epochDb('votings').put(context)
        },
      },
      services: {
        // eslint-disable-next-line no-shadow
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
            onDone: {
              target: 'idle',
              actions: ['applyOwnerDeposit', log()],
            },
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
              actions: ['applyFundingAmount', 'persist'],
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
        applyFundingAmount: assign({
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
        }),
        selectOption: assign({
          selectedOption: (_, {option}) => option,
        }),
        // eslint-disable-next-line no-shadow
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
          ...mapVoting(await fetchVoting({id, address})),
          id,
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

          const salt = await callRpc(
            'dna_sign',
            `salt-${contractHash}-${epoch}`
          )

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

          const voteProofResp = await callContract(
            'sendVoteProof',
            ContractRpcMode.Call,
            {
              value: voteHash,
            }
          )

          await callContract(
            'sendVote',
            ContractRpcMode.Call,
            {value: selectedOption.toString(), format: 'byte'},
            {value: salt}
          )

          return voteProofResp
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
        // eslint-disable-next-line no-use-before-define
        ...votingStatusGuards(),
      },
    }
  )

function votingMiningStates(machineId) {
  return {
    initial: 'resolveStatus',
    states: {
      resolveStatus: {
        on: {
          '': [
            {
              target: VotingStatus.Deploying,
              cond: 'isDeploying',
            },
            {
              target: VotingStatus.Funding,
              cond: 'isFunding',
            },
            {
              target: VotingStatus.Starting,
              cond: 'isStarting',
            },
            {
              target: VotingStatus.Voting,
              cond: 'isVoting',
            },
            {
              target: VotingStatus.Finishing,
              cond: 'isFinishing',
            },
          ],
        },
      },
      [VotingStatus.Deploying]: {
        invoke: {
          src: 'pollStatus',
        },
        on: {
          MINED: {
            target: `#${machineId}.idle.${VotingStatus.Pending}`,
            actions: ['setPending', 'clearMiningStatus', 'persist', log()],
          },
        },
      },
      [VotingStatus.Funding]: {
        initial: 'checkMiningStatus',
        states: {
          checkMiningStatus: {
            on: {
              '': [
                {
                  target: 'submitting',
                  cond: 'shouldSubmit',
                },
                {
                  target: 'mining',
                  cond: 'shouldPollStatus',
                },
                {
                  target: `#${machineId}.invalid`,
                  actions: ['setInvalid', 'persist'],
                },
              ],
            },
          },
          submitting: {
            invoke: {
              src: 'addFund',
              onDone: {
                target: 'mining',
                actions: ['applyTx'],
              },
              onError: {
                target: `#${machineId}.idle.hist`,
                actions: ['onError', 'restorePrevStatus', log()],
              },
            },
          },
          mining: {
            entry: [
              assign({
                miningStatus: 'mining',
              }),
              'persist',
            ],
            invoke: {
              src: 'pollStatus',
            },
            on: {
              MINED: {
                target: `#${machineId}.idle.hist`,
                actions: [
                  'restorePrevStatus',
                  'clearMiningStatus',
                  'persist',
                  log(),
                ],
              },
            },
          },
        },
      },
      [VotingStatus.Starting]: {
        initial: 'checkMiningStatus',
        states: {
          checkMiningStatus: {
            on: {
              '': [
                {
                  target: 'submitting',
                  cond: 'shouldSubmit',
                },
                {
                  target: 'mining',
                  cond: 'shouldPollStatus',
                },
                {
                  target: `#${machineId}.invalid`,
                  actions: ['setInvalid', 'persist'],
                },
              ],
            },
          },
          submitting: {
            invoke: {
              src: 'startVoting',
              onDone: {
                target: 'mining',
                actions: ['applyTx', log()],
              },
              onError: {
                target: `#${machineId}.idle.hist`,
                actions: ['handleError', 'onError', 'restorePrevStatus', log()],
              },
            },
          },
          mining: {
            entry: [
              assign({
                miningStatus: 'mining',
              }),
              'persist',
            ],
            invoke: {
              src: 'pollStatus',
            },
            on: {
              MINED: {
                target: `#${machineId}.idle.${VotingStatus.Open}`,
                actions: ['setRunning', 'clearMiningStatus', 'persist', log()],
              },
            },
          },
        },
      },
      [VotingStatus.Voting]: {
        initial: 'checkMiningStatus',
        states: {
          checkMiningStatus: {
            on: {
              '': [
                {
                  target: 'submitting',
                  cond: 'shouldSubmit',
                },
                {
                  target: 'mining',
                  cond: 'shouldPollStatus',
                },
                {
                  target: `#${machineId}.invalid`,
                  actions: ['setInvalid', 'persist'],
                },
              ],
            },
          },
          submitting: {
            invoke: {
              src: 'vote',
              onDone: {
                target: 'mining',
                actions: ['applyTx', log()],
              },
              onError: {
                target: `#${machineId}.idle.hist`,
                actions: ['onError', 'restorePrevStatus', log()],
              },
            },
          },
          mining: {
            entry: [
              assign({
                miningStatus: 'mining',
              }),
              'persist',
            ],
            invoke: {
              src: 'pollStatus',
            },
            on: {
              MINED: {
                target: `#${machineId}.idle.${VotingStatus.Voted}`,
                actions: ['setVoted', 'clearMiningStatus', 'persist', log()],
              },
            },
          },
        },
      },
      [VotingStatus.Prolonging]: {
        initial: 'checkMiningStatus',
        states: {
          checkMiningStatus: {
            on: {
              '': [
                {
                  target: 'submitting',
                  cond: 'shouldSubmit',
                },
                {
                  target: 'mining',
                  cond: 'shouldPollStatus',
                },
                {
                  target: `#${machineId}.invalid`,
                  actions: ['setInvalid', 'persist'],
                },
              ],
            },
          },
          submitting: {
            invoke: {
              src: 'prolongVoting',
              onDone: {
                target: 'mining',
                actions: ['applyTx', log()],
              },
              onError: {
                target: `#${machineId}.idle.hist`,
                actions: ['onError', 'restorePrevStatus', log()],
              },
            },
          },
          mining: {
            entry: [
              assign({
                miningStatus: 'mining',
              }),
              'persist',
            ],
            invoke: {
              src: 'pollStatus',
            },
            on: {
              MINED: {
                target: `#${machineId}.idle.${VotingStatus.Open}`,
                actions: ['setRunning', 'clearMiningStatus', 'persist', log()],
              },
            },
          },
        },
      },
      [VotingStatus.Finishing]: {
        initial: 'checkMiningStatus',
        states: {
          checkMiningStatus: {
            on: {
              '': [
                {
                  target: 'submitting',
                  cond: 'shouldSubmit',
                },
                {
                  target: 'mining',
                  cond: 'shouldPollStatus',
                },
                {
                  target: `#${machineId}.invalid`,
                  actions: ['setInvalid', 'persist'],
                },
              ],
            },
          },
          submitting: {
            invoke: {
              src: 'finishVoting',
              onDone: {
                target: 'mining',
                actions: ['applyTx', log()],
              },
              onError: {
                target: `#${machineId}.idle.hist`,
                actions: ['onError', 'restorePrevStatus', log()],
              },
            },
          },
          mining: {
            entry: [
              assign({
                miningStatus: 'mining',
              }),
              'persist',
            ],
            invoke: {
              src: 'pollStatus',
            },
            on: {
              MINED: {
                target: `#${machineId}.idle.${VotingStatus.Archived}`,
                actions: ['setArchived', 'clearMiningStatus', 'persist', log()],
              },
            },
          },
        },
      },
      [VotingStatus.Terminating]: {
        initial: 'checkMiningStatus',
        states: {
          checkMiningStatus: {
            on: {
              '': [
                {
                  target: 'submitting',
                  cond: 'shouldSubmit',
                },
                {
                  target: 'mining',
                  cond: 'shouldPollStatus',
                },
                {
                  target: `#${machineId}.invalid`,
                  actions: ['setInvalid', 'persist'],
                },
              ],
            },
          },
          submitting: {
            invoke: {
              src: 'terminateContract',
              onDone: {
                target: 'mining',
                actions: ['applyTx', log()],
              },
              onError: {
                target: `#${machineId}.idle.hist`,
                actions: ['onError', 'restorePrevStatus', log()],
              },
            },
          },
          mining: {
            entry: [
              assign({
                miningStatus: 'mining',
              }),
              'persist',
            ],
            invoke: {
              src: 'pollStatus',
            },
            on: {
              MINED: {
                target: `#${machineId}.idle.${VotingStatus.Terminated}`,
                actions: [
                  'setTerminated',
                  'clearMiningStatus',
                  'persist',
                  log(),
                ],
              },
            },
          },
        },
      },
    },
    on: {
      TX_NULL: {
        target: 'invalid',
        actions: ['setInvalid', 'clearMiningStatus', log()],
      },
    },
  }
}

function votingServices() {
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

async function loadOwnerDeposit({committeeSize}) {
  const networkSize = await fetchNetworkSize()
  return minOwnerDeposit(networkSize, committeeSize)
}

function votingStatusGuards() {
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
    isVoting: isVotingStatus(VotingStatus.Voting),
    isFinishing: isVotingStatus(VotingStatus.Finishing),
    isArchived: isVotingStatus(VotingStatus.Archived),
    isTerminated: isVotingStatus(VotingStatus.Terminated),
    shouldSubmit: ({miningStatus}) => !miningStatus,
    shouldPollStatus: ({miningStatus}) => miningStatus === 'mining',
  }
}
