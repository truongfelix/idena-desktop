import {Machine, assign, sendParent} from 'xstate'
import {log} from 'xstate/lib/actions'
import {callRpc, HASH_IN_MEMPOOL} from '../../shared/utils/utils'
import {FlipType} from '../../shared/types'
import {deleteFlip} from '../../shared/api/dna'
import {publishFlip} from './publishing'

export const flipMachine = Machine(
  {
    id: 'flip',
    initial: 'checkType',
    states: {
      checkType: {
        on: {
          '': [
            {
              target: 'publishing.mining',
              cond: ({type}) => type === FlipType.Publishing,
            },
            {
              target: 'deleting.mining',
              cond: ({type}) => type === FlipType.Deleting,
            },
            {
              target: 'missing',
              cond: ({isMissing}) => isMissing,
            },
            {target: 'idle'},
          ],
        },
      },
      missing: {
        on: {
          DELETE: 'deleting',
        },
      },
      idle: {
        on: {
          PUBLISH: 'publishing',
          DELETE: 'deleting',
          ARCHIVE: {
            actions: [
              assign({
                type: FlipType.Archived,
              }),
              sendParent(({id}) => ({
                type: 'ARCHIVED',
                id,
              })),
              'persistFlip',
            ],
          },
        },
      },
      publishing: {
        initial: 'submitting',
        states: {
          submitting: {
            invoke: {
              src: 'publishFlip',
              onDone: {
                target: 'mining',
                actions: [
                  assign((context, {data: {txHash, hash}}) => ({
                    ...context,
                    txHash,
                    hash,
                    type: FlipType.Publishing,
                  })),
                  sendParent(({id}) => ({
                    type: 'PUBLISHING',
                    id,
                  })),
                  'persistFlip',
                  log(),
                ],
              },
              onError: {
                target: 'failure',
                actions: [
                  assign({
                    error: (_, {data: {message}}) => message,
                  }),
                  sendParent(({error}) => ({type: 'PUBLISH_FAILED', error})),
                  log(),
                ],
              },
            },
          },
          mining: {
            invoke: {
              src: 'pollStatus',
            },
          },
          failure: {
            on: {
              PUBLISH: 'submitting',
            },
          },
        },
        on: {
          MINED: {
            target: 'published',
            actions: [
              assign({type: FlipType.Published}),
              sendParent(({id}) => ({
                type: 'PUBLISHED',
                id,
              })),
              'persistFlip',
              log(),
            ],
          },
          TX_NULL: {
            target: 'invalid',
            actions: [
              assign({
                error: 'Publish tx is missing',
                type: FlipType.Invalid,
              }),
              'persistFlip',
            ],
          },
        },
      },
      published: {
        on: {
          DELETE: 'deleting',
        },
      },
      deleting: {
        initial: 'submitting',
        states: {
          submitting: {
            invoke: {
              src: 'deleteFlip',
              onDone: {
                target: 'mining',
                actions: [
                  assign((context, {data}) => ({
                    ...context,
                    txHash: data,
                    type: FlipType.Deleting,
                  })),
                  sendParent(({id, hash}) => ({
                    type: 'DELETING',
                    id,
                    hash,
                  })),
                  'persistFlip',
                  log(),
                ],
              },
              onError: {
                target: 'failure',
                actions: [
                  assign({
                    error: (_, {data: {message}}) => message,
                  }),
                  sendParent(({error}) => ({type: 'DELETE_FAILED', error})),
                  log(),
                ],
              },
            },
          },
          mining: {
            invoke: {
              src: 'pollStatus',
            },
          },
          failure: {
            on: {
              DELETE: 'submitting',
            },
          },
        },
        on: {
          MINED: {
            target: 'deleted',
            actions: [
              assign({type: FlipType.Draft}),
              sendParent(({id, hash}) => ({
                type: 'DELETED',
                id,
                hash,
              })),
              'persistFlip',
            ],
          },
          TX_NULL: {
            target: 'invalid',
            actions: [
              assign({
                type: FlipType.Invalid,
                error: 'Delete tx is missing',
              }),
              'persistFlip',
            ],
          },
        },
      },
      deleted: {
        on: {
          PUBLISH: 'publishing',
        },
      },
      invalid: {},
      removed: {
        type: 'final',
      },
    },
  },
  {
    services: {
      publishFlip: (context) => publishFlip(context),
      deleteFlip: async ({hash}) => {
        const {result, error} = await deleteFlip(hash)
        if (error) throw new Error(error.message)
        return result
      },
      pollStatus:
        ({txHash}) =>
        (cb) => {
          let timeoutId

          const fetchStatus = async () => {
            try {
              const {blockHash} = await callRpc('bcn_transaction', txHash)
              if (blockHash !== HASH_IN_MEMPOOL) cb('MINED')
              else {
                timeoutId = setTimeout(fetchStatus, 10 * 1000)
              }
            } catch {
              cb('TX_NULL')
            }
          }

          fetchStatus()

          return () => {
            clearTimeout(timeoutId)
          }
        },
    },
    actions: {
      persistFlip: (context) => {
        global.flipStore.updateDraft(context)
      },
    },
  }
)
