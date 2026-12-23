import {Machine, assign} from 'xstate'
import {log, send} from 'xstate/lib/actions'
import {nanoid} from 'nanoid'
import {loadKeyword} from '../../shared/utils/utils'
import {shuffle} from '../../shared/utils/arr'
import {FlipType} from '../../shared/types'
import {placeAdversarial} from './adversarial'
import {
  fetchKeywordTranslations,
  voteForKeywordTranslation,
  suggestKeywordTranslation,
} from './keyword-translations'
import {DEFAULT_FLIP_ORDER} from './publishing'

/** A flip's draft as the editor saves it (persistFlip's fields), for the story saved before any picture (B-236). */
export function draftOf({
  id,
  type,
  createdAt,
  keywordPairId,
  originalOrder,
  order,
  orderPermutations,
  images,
  scenes,
  protectedImages,
  noise,
  adversarialImageId,
  adversarialPlaced,
  keywords,
  story,
}) {
  return {
    id,
    type,
    createdAt,
    keywordPairId,
    originalOrder,
    order,
    orderPermutations,
    images,
    scenes,
    protectedImages,
    noise,
    adversarialImageId,
    adversarialPlaced,
    keywords,
    story,
  }
}

// A flip being sent, or waiting for its block, takes neither: going back to it and submitting again sent it twice.
const BEFORE_SENT = {
  SUBMIT: 'submitting',
  PREV: '#flipMaster.editing.shuffle',
}

export const flipMasterMachine = Machine(
  {
    id: 'flipMaster',
    context: {
      keywordPairId: 0,
      keywords: {
        words: [],
        translations: [[], []],
      },
      images: Array.from({length: 4}),
      // Each frame's pictures, kept editable (B-211): see savedScene in image-editor-model.js.
      scenes: Array.from({length: 4}),
      protectedImages: Array.from({length: 4}),
      // Each protected picture's noise effects (B-213), for the Protect step's controls.
      noise: Array.from({length: 4}),
      adversarialImage: '',
      adversarialImages: Array.from({length: 8}),
      originalOrder: DEFAULT_FLIP_ORDER,
      order: DEFAULT_FLIP_ORDER,
      orderPermutations: DEFAULT_FLIP_ORDER,
      adversarialImageId: 3,
      // The story an agent wrote for this flip (B-236): kept with the draft, on this computer only, never submitted.
      story: null,
      // The nonsense picture got its slot (B-210): it is placed once, on the way into the editor, and never moved after.
      adversarialPlaced: false,
      didShowBadFlip: true,
    },
    on: {
      SWITCH_LOCALE: {
        actions: [
          assign({
            showTranslation: ({showTranslation}) => !showTranslation,
          }),
        ],
      },
      SET_EPOCH_NUMBER: {
        actions: ['assignEpochNumber', log()],
      },
    },
    initial: 'idle',
    states: {
      idle: {
        on: {
          SET_EPOCH_NUMBER: {
            target: 'prepare',
            actions: 'assignEpochNumber',
          },
        },
      },
      prepare: {
        invoke: {
          src: 'prepareFlip',
          onDone: {
            target: 'editing',
            actions: [
              assign((context, {data}) => ({
                ...context,
                ...data,
              })),
              log(),
            ],
          },
          // A failed prepare shows its error and a retry (B-201): it used to stay here, a blank page.
          onError: {
            target: 'prepareFailed',
            actions: [log()],
          },
        },
      },
      prepareFailed: {
        on: {
          RETRY: 'prepare',
        },
      },
      editing: {
        initial: 'keywords',
        states: {
          keywords: {
            on: {
              CHANGE_KEYWORDS: {
                target: '.loading',
                actions: assign({
                  keywordPairId: ({keywordPairId, availableKeywords}) => {
                    if (availableKeywords.length === 0) return 0

                    const currentIdx = availableKeywords.findIndex(
                      // eslint-disable-next-line no-shadow
                      ({id}) => id === keywordPairId
                    )
                    const nextIdx = (currentIdx + 1) % availableKeywords.length
                    const {id} = availableKeywords[nextIdx]
                    return id
                  },
                  adversarialImage: '',
                  adversarialImages: Array.from({length: 8}),
                }),
              },
              TOGGLE_COMMUNITY_TRANSLATIONS: {
                actions: [
                  assign({
                    isCommunityTranslationsExpanded: ({
                      isCommunityTranslationsExpanded,
                    }) => !isCommunityTranslationsExpanded,
                  }),
                ],
              },
              NEXT: 'images',
            },
            initial: 'loading',
            states: {
              loading: {
                invoke: {
                  src: 'loadKeywords',
                  onDone: {
                    target: 'loaded',
                    actions: [
                      assign({
                        keywords: ({keywords}, {data}) => ({
                          ...keywords,
                          words: data,
                        }),
                      }),
                      log(),
                    ],
                  },
                  onError: 'failure',
                },
              },
              loaded: {
                initial: 'fetchingTranslations',
                states: {
                  fetchingTranslations: {
                    invoke: {
                      src: 'loadTranslations',
                      onDone: {
                        target: 'fetchedTranslations',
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
                          log(),
                        ],
                      },
                      onError: 'fetchTranslationsFailed',
                    },
                  },
                  fetchedTranslations: {
                    on: {
                      REFETCH: 'fetchingTranslations',
                    },
                    initial: 'idle',
                    states: {
                      idle: {
                        on: {
                          VOTE: 'voting',
                          SUGGEST: 'suggesting',
                        },
                      },
                      voting: {
                        invoke: {
                          src: 'voteForKeywordTranslation',
                          onDone: {
                            target: 'idle',
                            actions: [send('REFETCH'), log()],
                          },
                          onError: {
                            target: 'idle',
                            actions: ['onError', log()],
                          },
                        },
                      },
                      suggesting: {
                        invoke: {
                          src: 'suggestKeywordTranslation',
                          onDone: {
                            target: 'idle',
                            actions: [send('REFETCH'), log()],
                          },
                          onError: {
                            target: 'idle',
                            actions: ['onError', log()],
                          },
                        },
                      },
                    },
                  },
                  fetchTranslationsFailed: {},
                },
              },
              failure: {
                entry: [log()],
              },
            },
          },
          images: {
            entry: ['assignAdversarialSlot'],
            on: {
              CHANGE_IMAGES: {
                target: '.persisting',
                actions: [
                  assign({
                    images: ({images}, {image, currentIndex}) => [
                      ...images.slice(0, currentIndex),
                      image,
                      ...images.slice(currentIndex + 1),
                    ],
                    scenes: ({scenes}, {scene, currentIndex}) =>
                      Array.from(
                        {length: 4},
                        (_, idx) =>
                          (idx === currentIndex ? scene : scenes?.[idx]) ?? null
                      ),
                    // The nonsense picture may be made of the story pictures: made again after a change (B-213).
                    adversarialImage: '',
                  }),
                  log(),
                ],
              },
              CHANGE_ORIGINAL_ORDER: {
                target: '.persisting',
                actions: [
                  assign({
                    originalOrder: (_, {order}) => order,
                    order: (_, {order}) => order,
                  }),
                  log(),
                ],
              },
              CHANGE_ADVERSARIAL_ID: {
                actions: assign({
                  adversarialImageId: (_, {newIndex}) => newIndex,
                }),
              },
              PAINTING: '.painting',
              NEXT: [
                {
                  target: 'protect',
                },
              ],
              PREV: 'keywords',
            },
            initial: 'loading',
            states: {
              idle: {},
              loading: {
                invoke: {
                  src: 'loadAdversarial',
                  onDone: {
                    target: 'idle',
                  },
                },
              },
              painting: {},
              persisting: {
                invoke: {
                  id: 'persistFlip',
                  src: 'persistFlip',
                },
                on: {
                  PERSISTED: {
                    target: 'idle',
                    actions: [
                      assign((context, {flip}) => ({...context, ...flip})),
                      log(),
                    ],
                  },
                },
              },
            },
          },
          protect: {
            on: {
              // Protection gave no image (an empty slot, too few images for the nonsense picture, an error):
              // leave "protecting", which disables Prev and Next.
              PROTECT_FAILED: '.idle',
              CHANGE_PROTECTED_IMAGES: {
                target: '.idle',
                actions: [
                  assign({
                    protectedImages: (
                      {protectedImages},
                      {image, currentIndex}
                    ) => [
                      ...protectedImages.slice(0, currentIndex),
                      image,
                      ...protectedImages.slice(currentIndex + 1),
                    ],
                    noise: ({noise = []}, {effects, currentIndex}) => [
                      ...noise.slice(0, currentIndex),
                      effects ?? null,
                      ...noise.slice(currentIndex + 1),
                    ],
                  }),
                  log(),
                ],
              },
              CHANGE_ADVERSARIAL_IMAGE: {
                actions: [
                  assign({
                    adversarialImage: (_, {image}) => image,
                  }),
                  log(),
                ],
              },
              CHANGE_ADVERSARIAL_POSITION: {
                actions: [
                  assign({
                    originalOrder: (_, {order}) => order,
                    order: (_, {order}) => order,
                  }),
                  log(),
                ],
              },
              PROTECTING: '.protecting',
              NEXT: 'shuffle',
              PREV: {
                target: 'images',
                actions: [
                  assign({
                    protectedImages: Array.from({length: 4}),
                  }),
                ],
              },
            },
            initial: 'idle',
            states: {
              idle: {
                on: {
                  '': [
                    {
                      target: 'preparing',
                      cond: ({images, protectedImages}) =>
                        images.some((x) => x) &&
                        !protectedImages.some((x) => x),
                    },
                  ],
                },
              },
              protecting: {},
              preparing: {
                invoke: {
                  src: 'protectFlip',
                  onDone: {
                    target: 'idle',
                    actions: [
                      assign(
                        (
                          context,
                          {data: {protectedImages, adversarialImage, noise}}
                        ) => ({
                          ...context,
                          protectedImages,
                          adversarialImage,
                          noise,
                        })
                      ),
                      log(),
                    ],
                  },
                },
              },
            },
          },
          shuffle: {
            on: {
              SHUFFLE: {
                actions: [
                  send(({order}) => ({
                    type: 'CHANGE_ORDER',
                    order: shuffle(order.slice()),
                  })),
                  log(),
                ],
              },
              MANUAL_SHUFFLE: {
                actions: [
                  send((_, {order}) => ({
                    type: 'CHANGE_ORDER',
                    order,
                  })),
                  log(),
                ],
              },
              RESET_SHUFFLE: {
                actions: [
                  send(({originalOrder}) => ({
                    type: 'CHANGE_ORDER',
                    order: originalOrder,
                  })),
                  log(),
                ],
              },
              CHANGE_ORDER: {
                target: '.persisting',
                actions: ['changeOrder', log()],
              },
              NEXT: 'submit',
              PREV: [
                {
                  target: 'protect',
                },
              ],
            },
            initial: 'idle',
            states: {
              idle: {},
              persisting: {
                invoke: {
                  id: 'persistFlip',
                  src: 'persistFlip',
                },
                on: {
                  PERSISTED: {
                    target: 'idle',
                    actions: [
                      assign((context, {flip}) => ({...context, ...flip})),
                      log(),
                    ],
                  },
                },
              },
            },
          },
          submit: {
            initial: 'idle',
            states: {
              idle: {on: BEFORE_SENT},
              submitting: {
                invoke: {
                  src: 'submitFlip',
                  onDone: {
                    target: 'mining',
                    actions: [
                      assign((context, {data: {txHash, hash}}) => ({
                        ...context,
                        txHash,
                        hash,
                        type: FlipType.Publishing,
                        // The editable frames are not needed once the flip is sent (B-211).
                        scenes: null,
                      })),
                      'persistFlip',
                    ],
                  },
                  onError: {target: 'failure', actions: [log()]},
                },
              },
              mining: {
                on: {
                  FLIP_MINED: 'done',
                },
              },
              done: {
                entry: ['onMined', log()],
              },
              failure: {entry: ['onError'], on: BEFORE_SENT},
            },
          },
        },
        on: {
          // A story written by the agent (B-236), in any step: kept in the draft, which it creates when there is none.
          CHANGE_STORY: {
            actions: [
              assign((context, {story}) =>
                context.id
                  ? {story}
                  : {
                      story,
                      id: nanoid(),
                      createdAt: new Date().toISOString(),
                      type: FlipType.Draft,
                    }
              ),
              'persistStory',
              log(),
            ],
          },
          PICK_IMAGES: '.images',
          PICK_PROTECT: '.protect',
          PICK_KEYWORDS: '.keywords',
          PICK_SHUFFLE: '.shuffle',
          PICK_SUBMIT: '.submit',
          SKIP_BAD_FLIP: {actions: [assign({didShowBadFlip: () => true})]},
          CHANGE_ADVERSARIAL: {
            actions: [
              assign({
                adversarialImages: (
                  {adversarialImages},
                  {image, currentIndex}
                ) => [
                  ...adversarialImages.slice(0, currentIndex),
                  image,
                  ...adversarialImages.slice(currentIndex + 1),
                ],
              }),
              log(),
            ],
          },
        },
      },
    },
  },
  {
    services: {
      loadKeywords: async ({availableKeywords, keywordPairId}) => {
        const {words} = availableKeywords.find(({id}) => id === keywordPairId)
        return Promise.all(
          words.map(async (id) => ({id, ...(await loadKeyword(id))}))
        )
      },
      loadTranslations: async ({availableKeywords, keywordPairId, locale}) => {
        const {words} = availableKeywords.find(({id}) => id === keywordPairId)
        return fetchKeywordTranslations(words, locale)
      },
      persistFlip:
        (
          {
            id,
            keywordPairId,
            originalOrder,
            order,
            orderPermutations,
            images,
            scenes,
            protectedImages,
            noise,
            adversarialImageId,
            adversarialPlaced,
            keywords,
            story,
            type,
            createdAt,
          },
          event
        ) =>
        (cb) => {
          const persistingEventTypes = [
            'CHANGE_IMAGES',
            'CHANGE_ORIGINAL_ORDER',
            'CHANGE_ORDER',
            'CHANGE_ADVERSARIAL_ID',
            'CHANGE_PROTECTED_IMAGES',
          ]

          if (persistingEventTypes.includes(event.type)) {
            let nextFlip = {
              keywordPairId,
              originalOrder,
              order,
              orderPermutations,
              images,
              scenes,
              protectedImages,
              noise,
              adversarialImageId,
              adversarialPlaced,
              keywords,
              story,
            }

            nextFlip = id
              ? {
                  ...nextFlip,
                  id,
                  type,
                  createdAt,
                  modifiedAt: new Date().toISOString(),
                }
              : {
                  ...nextFlip,
                  id: nanoid(),
                  createdAt: new Date().toISOString(),
                  type: FlipType.Draft,
                }

            if (id) global.flipStore.updateDraft(nextFlip)
            else global.flipStore.addDraft(nextFlip)

            cb({type: 'PERSISTED', flip: nextFlip})
          }
        },
      voteForKeywordTranslation: async (_, e) => voteForKeywordTranslation(e),
      suggestKeywordTranslation: async (
        {keywords: {words}, locale},
        {name, desc, wordIdx}
      ) =>
        suggestKeywordTranslation({
          wordId: words[wordIdx].id,
          name,
          desc,
          locale,
        }),
    },
    actions: {
      changeOrder: assign({
        order: (_, {order}) => order,
        orderPermutations: ({originalOrder}, {order}) =>
          order.map((n) => originalOrder.findIndex((o) => o === n)),
      }),
      persistFlip: (context) => {
        global.flipStore.updateDraft(context)
      },
      // The story with the draft (B-236): the fields persistFlip writes, the draft added when it is new.
      persistStory: (context) => {
        const draft = draftOf(context)
        if (global.flipStore.getFlip(context.id))
          global.flipStore.updateDraft({
            ...draft,
            modifiedAt: new Date().toISOString(),
          })
        else global.flipStore.addDraft(draft)
      },
      assignEpochNumber: assign({
        epochNumber: (_, {epochNumber}) => epochNumber,
      }),
      // Once per flip (B-210). A draft of an older version already shuffled keeps its order: moving the picture
      // there would drop the user's shuffle.
      assignAdversarialSlot: assign((context) => {
        if (context.adversarialPlaced) return {}
        const shuffled =
          JSON.stringify(context.order) !==
          JSON.stringify(context.originalOrder)
        const placed = shuffled ? {} : placeAdversarial(context)
        return {
          ...placed,
          ...(placed.order && {
            orderPermutations: placed.order.map((_, idx) => idx),
          }),
          adversarialPlaced: true,
        }
      }),
    },
  }
)
