import {assign, spawn, createMachine} from 'xstate'
import {choose, log} from 'xstate/lib/actions'
import {votingStatuses, mapVoting} from './utils'
import {epochDb, requestDb, subDb} from '../../../shared/utils/db'
import {VotingListFilter} from './types'
import {fetchVotings, fetchLastOpenVotings} from './contract-calls'
import {RETRY_AFTER_MS, withNodeTimeout} from './machine-helpers'
import {withPendingTx} from './pending-tx'
import {votingMachine} from './voting-card-machine'

/** The time of the newest voting this computer has shown in To Do. */
async function lastVotingTimestamp() {
  try {
    return await subDb(requestDb(), 'votings').get('lastVotingTimestamp')
  } catch (error) {
    if (error.notFound) return new Date(0)
  }
}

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
      REFRESH: {target: 'loading', actions: ['forgetSeenBefore']},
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
            continuationToken: null,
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
        on: {
          // A tab clicked before the list is there: that one is loaded instead. What is new stays new, as
          // nothing was shown.
          FILTER: {target: 'loading', actions: ['setFilter', 'persistFilter']},
        },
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
        on: {
          // A tab clicked before the list is there: that one is loaded instead. What is new stays new, as
          // nothing was shown.
          FILTER: {target: 'loading', actions: ['setFilter', 'persistFilter']},
          TOGGLE_STATUS: {
            target: 'loading',
            actions: ['applyStatuses', 'persistFilter'],
          },
        },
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
              'forgetSeenBefore',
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
          FILTER: {
            target: 'loading',
            actions: ['setFilter', 'forgetSeenBefore', 'persistFilter'],
          },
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
            ref: spawn(votingMachine.withContext({...voting, epoch, address})),
          })),
        continuationToken: (_, {data: {continuationToken}}) =>
          continuationToken,
        seenBefore: (_, {data: {seenBefore}}) => seenBefore,
      }),
      applyMoreVotings: assign({
        votings: ({votings, epoch, address}, {data: {votings: nextVotings}}) =>
          votings.concat(
            nextVotings.map((voting) => ({
              ...voting,
              ref: spawn(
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
      // What was already seen when the list opened: a list that starts again must not take what it has just shown
      // for seen.
      forgetSeenBefore: assign({seenBefore: null}),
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
      loadVotings: async ({
        address,
        filter,
        statuses,
        continuationToken,
        seenBefore: knownSeenBefore,
      }) => {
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

        const seenBefore = knownSeenBefore ?? (await lastVotingTimestamp())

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
        }

        return {
          votings: await Promise.all(
            knownVotings.map(async ({id, ...voting}) => ({
              ...(await db.load(id)),
              ...(await withPendingTx({...voting, id})),
              isNew:
                filter === VotingListFilter.Todo &&
                new Date(voting.createDate) > new Date(seenBefore),
            }))
          ),
          continuationToken: nextContinuationToken,
          seenBefore,
        }
      },
      preload: async ({seenBefore: knownSeenBefore}) => {
        const seenBefore = knownSeenBefore ?? (await lastVotingTimestamp())
        try {
          return {
            ...JSON.parse(await subDb(requestDb(), 'votings').get('filter')),
            seenBefore,
          }
        } catch (error) {
          if (!error.notFound) throw new Error(error)
          return {seenBefore}
        }
      },
    },
  }
)
