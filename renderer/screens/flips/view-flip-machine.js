import {Machine, assign} from 'xstate'
import {log, send} from 'xstate/lib/actions'
import {callRpc} from '../../shared/utils/utils'
import {FlipType} from '../../shared/types'
import {fetchKeywordTranslations} from './keyword-translations'

export const createViewFlipMachine = (id) =>
  Machine(
    {
      context: {
        id,
        keywords: {
          words: [],
          translations: [],
        },
        order: [],
        originalOrder: [],
      },
      initial: 'loading',
      states: {
        loading: {
          invoke: {
            src: 'loadFlip',
            onDone: {
              target: 'fetchingTranslations',
              actions: [
                assign((context, {data}) => ({...context, ...data})),
                log(),
              ],
            },
          },
        },
        fetchingTranslations: {
          invoke: {
            src: 'loadTranslations',
            onDone: {
              target: 'loaded',
              actions: [
                assign({
                  keywords: ({keywords}, {data}) => ({
                    ...keywords,
                    translations: data,
                  }),
                  showTranslation: ({locale}, {data}) =>
                    locale?.toLowerCase() !== 'en' &&
                    data?.every((w) => w?.some((t) => t?.confirmed)),
                }),
                send('LOADED'),
                log(),
              ],
            },
            onError: 'loaded',
          },
        },
        loaded: {
          on: {
            DELETE: '.deleting',
            ARCHIVE: {
              actions: [
                assign({
                  type: FlipType.Archived,
                }),
                'onDeleted',
                'persistFlip',
              ],
            },
            SWITCH_LOCALE: {
              actions: [
                assign({
                  showTranslation: ({showTranslation}) => !showTranslation,
                }),
              ],
            },
          },
          initial: 'idle',
          states: {
            idle: {},
            deleting: {
              initial: 'submitting',
              states: {
                submitting: {
                  invoke: {
                    src: 'deleteFlip',
                    onDone: {
                      actions: [
                        assign((context, {data}) => ({
                          ...context,
                          txHash: data,
                          type: FlipType.Deleting,
                        })),
                        'persistFlip',
                        'onDeleted',
                        log(),
                      ],
                    },
                    onError: {
                      target: 'failure',
                      actions: [
                        assign({
                          error: (_, {data: {message}}) => message,
                        }),
                        'onDeleteFailed',
                        log(),
                      ],
                    },
                  },
                },
                failure: {
                  on: {
                    DELETE: 'submitting',
                  },
                },
              },
            },
          },
        },
      },
    },
    {
      services: {
        deleteFlip: async ({hash}) => callRpc('flip_delete', hash),
        loadTranslations: async ({keywords, locale}) =>
          fetchKeywordTranslations(
            (keywords?.words ?? []).map(({id: wordId}) => wordId),
            locale
          ),
      },
      actions: {
        persistFlip: (context) => {
          global.flipStore.updateDraft(context)
        },
      },
    }
  )
