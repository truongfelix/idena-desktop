import {Machine, assign, spawn} from 'xstate'
import {log} from 'xstate/lib/actions'
import {loadKeyword} from '../../shared/utils/utils'
import {FlipType, FlipFilter} from '../../shared/types'
import {persistState} from '../../shared/utils/persist'
import {missingFlipPairs} from './missing-flips'
import {handleOutdatedFlips} from './archive'
import {updateFlipType, updateFlipTypeByHash} from './publishing'
import {flipMachine} from './flip-machine'

export const flipsMachine = Machine(
  {
    id: 'flips',
    context: {
      flips: null,
      epoch: null,
      knownFlips: [],
      flipsWithPair: [],
      availableKeywords: [],
      canSubmitFlips: undefined,
    },
    on: {
      EPOCH: {
        actions: [
          assign({
            flips: [],
          }),
          log(),
        ],
      },
    },
    initial: 'initializing',
    states: {
      initializing: {
        invoke: {
          src: async ({knownFlips, flipsWithPair, availableKeywords}) => {
            handleOutdatedFlips()

            const flipDb = global.flipStore

            const persistedFlips = flipDb
              .getFlips()
              .map(
                ({pics, compressedPics, hint, images, keywords, ...flip}) => ({
                  ...flip,
                  images: images || compressedPics || pics,
                  keywords: keywords || hint || [],
                  pics,
                  compressedPics,
                  hint,
                })
              )

            const persistedHashes = persistedFlips.map((flip) => flip.hash)

            let missingFlips = knownFlips.filter(
              (hash) => !persistedHashes.includes(hash)
            )

            if (missingFlips.length) {
              missingFlips = await Promise.all(
                missingFlipPairs(
                  missingFlips,
                  flipsWithPair,
                  availableKeywords
                ).map(async ({hash, pair}) => ({
                  hash,
                  // Unknown pair: no keywords, so that the card says "Missing keywords" (pages/flips/list.js)
                  // rather than show a guess.
                  keywords: pair
                    ? {
                        id: pair.id,
                        words: await Promise.all(pair.words.map(loadKeyword)),
                      }
                    : null,
                  images: Array.from({length: 4}),
                  protectedImages: Array.from({length: 4}),
                  adversarialImages: Array.from({length: 8}),
                }))
              )
            }

            return {persistedFlips, missingFlips}
          },
          onDone: [
            {
              target: 'ready.pristine',
              actions: log(),
              cond: (
                {canSubmitFlips},
                {data: {persistedFlips, missingFlips}}
              ) =>
                !canSubmitFlips &&
                persistedFlips.concat(missingFlips).length === 0,
            },
            {
              target: 'ready.dirty',
              actions: [
                assign({
                  flips: (_, {data: {persistedFlips}}) =>
                    persistedFlips.map((flip) => ({
                      ...flip,
                      ref: spawn(
                        // eslint-disable-next-line no-use-before-define
                        flipMachine.withContext(flip),
                        `flip-${flip.id}`
                      ),
                    })),
                  missingFlips: (_, {data: {missingFlips}}) =>
                    missingFlips.map((flip) => ({
                      ...flip,
                      isMissing: true,
                      ref: spawn(
                        // eslint-disable-next-line no-use-before-define
                        flipMachine.withContext({...flip, isMissing: true}),
                        `flip-${flip.id}`
                      ),
                    })),
                }),
                log(),
              ],
            },
          ],
          onError: [
            {
              target: 'ready.pristine',
              actions: [
                assign({
                  flips: [],
                }),
                log(),
              ],
              cond: (_, {data: error}) => error.notFound,
            },
            {
              target: 'failure',
              actions: [
                assign({
                  flips: [],
                }),
                log(),
              ],
            },
          ],
        },
      },
      ready: {
        initial: 'pristine',
        states: {
          pristine: {
            on: {
              FILTER: {
                actions: [
                  assign({
                    filter: (_, {filter}) => filter,
                  }),
                  'persistFilter',
                ],
              },
            },
          },
          dirty: {
            on: {
              FILTER: {
                target: '.unknown',
                actions: [
                  assign({
                    filter: (_, {filter}) => filter,
                  }),
                  'persistFilter',
                  log(),
                ],
              },
              PUBLISHING: {
                actions: [
                  assign({
                    flips: ({flips}, {id}) =>
                      updateFlipType(flips, {id, type: FlipType.Publishing}),
                  }),
                  log(),
                ],
              },
              PUBLISHED: {
                actions: [
                  assign({
                    flips: ({flips}, {id}) =>
                      updateFlipType(flips, {id, type: FlipType.Published}),
                  }),
                  log(),
                ],
              },
              PUBLISH_FAILED: {
                actions: ['onError'],
              },
              DELETING: {
                actions: [
                  assign({
                    flips: ({flips}, {id}) =>
                      updateFlipType(flips, {id, type: FlipType.Deleting}),
                    missingFlips: ({missingFlips}, {hash}) =>
                      updateFlipTypeByHash(missingFlips, {
                        hash,
                        type: FlipType.Deleting,
                      }),
                  }),
                  log(),
                ],
              },
              DELETED: {
                actions: [
                  assign({
                    flips: ({flips}, {id}) =>
                      updateFlipType(flips, {id, type: FlipType.Draft}),
                    missingFlips: ({missingFlips}, {hash}) =>
                      missingFlips.filter((flip) => flip.hash !== hash),
                  }),
                  log(),
                ],
              },
              DELETE_FAILED: {
                actions: ['onError'],
              },
              ARCHIVED: {
                actions: [
                  assign({
                    flips: ({flips}, {id}) =>
                      updateFlipType(flips, {id, type: FlipType.Archived}),
                  }),
                  log(),
                ],
              },
              REMOVED: {
                actions: [
                  assign({
                    flips: ({flips}, {id}) =>
                      flips.filter((flip) => flip.id !== id),
                  }),
                  log(),
                ],
              },
            },
            initial: 'unknown',
            states: {
              unknown: {
                on: {
                  '': [
                    {
                      target: 'active',
                      cond: ({filter}) => filter === FlipFilter.Active,
                    },
                    {
                      target: 'draft',
                      cond: ({filter}) => filter === FlipFilter.Draft,
                    },
                    {
                      target: 'archived',
                      cond: ({filter}) => filter === FlipFilter.Archived,
                    },
                  ],
                },
              },
              active: {},
              draft: {},
              archived: {},
            },
          },
        },
      },
      failure: {
        entry: log(),
      },
    },
  },
  {
    actions: {
      persistFilter: ({filter}) => persistState('flipFilter', filter),
    },
  }
)
