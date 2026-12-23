import React, {useEffect, useState} from 'react'
import {useRouter} from 'next/router'
import {
  Box,
  Flex,
  useToast,
  Divider,
  useDisclosure,
  Spinner,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {useMachine} from '@xstate/react'
import {useIdentityState} from '../../shared/providers/identity-context'
import {imageSearchMachine} from '../../screens/flips/image-search-machine'
import {Step} from '../../screens/flips/types'
import {
  FlipStoryHelper,
  FlipStoryPrompts,
} from '../../screens/agents/flip-story'
import {
  ImageSearchConsentDialog,
  useAdversarialSearch,
} from '../../screens/flips/components/image-search'
import {
  IconButton2,
  SecondaryButton,
  PrimaryButton,
} from '../../shared/components/button'
import {Toast, FloatDebug, Page} from '../../shared/components/components'
import Layout from '../../shared/components/layout'
import {useChainState} from '../../shared/providers/chain-context'
import {useSettingsState} from '../../shared/providers/settings-context'
import {requestDb, subDb} from '../../shared/utils/db'
import {useFailToast} from '../../shared/hooks/use-toast'
import {InfoIcon, RefreshIcon} from '../../shared/components/icons'
import {eitherState} from '../../shared/utils/utils'
import {useRpc, useTrackTx} from '../../shared/hooks/use-node-query'
import {BadFlipDialog} from '../../screens/validation/components/bad-flip-dialog'
import {prepareAdversarialImages} from '../../screens/flips/adversarial'
import {protectFlip} from '../../screens/flips/protection'
import {newFlipKeywords} from '../../screens/flips/keywords'
import {publishFlip} from '../../screens/flips/publishing'
import {flipMasterMachine} from '../../screens/flips/flip-master-machine'
import {
  FlipMasterFooter,
  FlipPageTitle,
  FlipMaster,
  FlipMasterNavbar,
  FlipMasterNavbarItem,
  FlipStoryStep,
  FlipStepBody,
  FlipStoryAside,
  FlipPrepareFailed,
} from '../../screens/flips/components/master'
import {
  FlipKeywordPanel,
  FlipKeywordTranslationSwitch,
  FlipKeyword,
  FlipKeywordName,
} from '../../screens/flips/components/keywords'
import {
  CommunityTranslations,
  CommunityTranslationUnavailable,
} from '../../screens/flips/components/translations'
import {PublishFlipDrawer} from '../../screens/flips/components/drawers'
import {FlipEditorStep} from '../../screens/flips/components/editor-step'
import {FlipProtectStep} from '../../screens/flips/components/protect-step'
import {FlipShuffleStep} from '../../screens/flips/components/shuffle-step'
import {FlipSubmitStep} from '../../screens/flips/components/submit-step'

export default function NewFlipPage() {
  const {t, i18n} = useTranslation()

  const router = useRouter()

  const toast = useToast()

  const {syncing, offline} = useChainState()

  const {address, flipKeyWordPairs} = useIdentityState()

  const failToast = useFailToast()

  const {flipAdversarialSource} = useSettingsState()

  const [didShowShuffleAdversarial, setDidShowShuffleAdversarial] =
    useState(false)

  const [currentSearch, sendSearch] = useMachine(imageSearchMachine, {
    actions: {
      onError: () => {},
    },
  })

  const {loadAdversarial, consent: imageSearchConsent} = useAdversarialSearch(
    currentSearch,
    sendSearch
  )

  const [current, send] = useMachine(flipMasterMachine, {
    context: {
      locale: i18n.language,
    },
    services: {
      prepareFlip: async () => {
        // eslint-disable-next-line no-shadow
        let didShowBadFlip

        try {
          didShowBadFlip = await subDb(requestDb(), 'flips').get(
            'didShowBadFlipNew'
          )
        } catch {
          didShowBadFlip = false
        }

        return {
          ...newFlipKeywords(flipKeyWordPairs, global.flipStore?.getFlips()),
          didShowBadFlip,
        }
      },
      protectFlip: async (flip) =>
        protectFlip({...flip, adversarialSource: flipAdversarialSource}),
      loadAdversarial,
      submitFlip: async (flip) => publishFlip(flip),
    },
    actions: {
      onMined: () => {
        router.replace('/flips/list')
      },
      onError: (
        _,
        {data, error = data.response?.data?.error ?? data.message}
      ) => {
        failToast(
          data.response?.status === 413
            ? t('Cannot submit flip, content is too big')
            : error
        )
      },
    },
  })

  useEffect(() => {
    if (eitherState(currentSearch, 'done')) {
      prepareAdversarialImages(currentSearch.context.images, send).catch(
        () => {}
      )
    }
  }, [currentSearch, send])

  const {
    availableKeywords,
    keywordPairId,
    keywords,
    images,
    scenes,
    protectedImages,
    adversarialImages,
    adversarialImage,
    noise,
    adversarialImageId,
    story,
    originalOrder,
    order,
    showTranslation,
    isCommunityTranslationsExpanded,
    didShowBadFlip,
    txHash,
  } = current.context

  // Pictures the agent drew into the slots (B-236 Make the images): the editor is mounted again after each.
  const [drawnPictures, setDrawnPictures] = useState(0)
  const onStory = React.useCallback(
    (next) => send('CHANGE_STORY', {story: next}),
    [send]
  )

  const not = (state) => !current.matches({editing: state})
  const is = (state) => current.matches({editing: state})
  const either = (...states) =>
    eitherState(current, ...states.map((s) => ({editing: s})))

  const isOffline = is('keywords.loaded.fetchTranslationsFailed')

  const {
    isOpen: isOpenBadFlipDialog,
    onOpen: onOpenBadFlipDialog,
    onClose: onCloseBadFlipDialog,
  } = useDisclosure()

  const publishDrawerDisclosure = useDisclosure()

  useTrackTx(txHash, {
    onMined: React.useCallback(() => {
      send({type: 'FLIP_MINED'})
    }, [send]),
  })

  // The flip is prepared once the epoch and the identity are known: its keyword pairs come with the identity (B-201).
  const [epochNumber, setEpochNumber] = useState(null)
  useRpc('dna_epoch', [], {
    // A node just started answers only bcn_ calls for a few seconds: ask until it answers, or the page stays blank.
    retry: true,
    retryDelay: 2000,
    onSuccess: (data) => {
      setEpochNumber(data.epoch)
    },
  })
  const isIdentityLoaded = Boolean(address)
  useEffect(() => {
    if (epochNumber !== null && isIdentityLoaded) {
      send({type: 'SET_EPOCH_NUMBER', epochNumber})
    }
  }, [epochNumber, isIdentityLoaded, send])

  return (
    <Layout>
      <Page p={0}>
        <Flex
          direction="column"
          flex={1}
          alignSelf="stretch"
          px={20}
          pb={36}
          overflowY="auto"
        >
          <FlipPageTitle
            onClose={() => {
              if (images.some((x) => x))
                toast({
                  status: 'success',
                  // eslint-disable-next-line react/display-name
                  render: () => (
                    <Toast title={t('Flip has been saved to drafts')} />
                  ),
                })
              router.replace('/flips/list')
            }}
          >
            {t('New flip')}
          </FlipPageTitle>
          {(current.matches('idle') || current.matches('prepare')) && (
            <Flex justify="center" mt={20}>
              <Spinner color="muted" />
            </Flex>
          )}
          {current.matches('prepareFailed') && (
            <FlipPrepareFailed onRetry={() => send('RETRY')} />
          )}
          {current.matches('editing') && (
            <FlipMaster>
              <FlipMasterNavbar>
                <FlipMasterNavbarItem
                  step={is('keywords') ? Step.Active : Step.Completed}
                >
                  {t('Think up a story')}
                </FlipMasterNavbarItem>
                <FlipMasterNavbarItem
                  step={
                    // eslint-disable-next-line no-nested-ternary
                    is('images')
                      ? Step.Active
                      : is('keywords')
                      ? Step.Next
                      : Step.Completed
                  }
                >
                  {t('Select images')}
                </FlipMasterNavbarItem>
                <FlipMasterNavbarItem
                  step={
                    // eslint-disable-next-line no-nested-ternary
                    is('protect')
                      ? Step.Active
                      : is('keywords') || is('images')
                      ? Step.Next
                      : Step.Completed
                  }
                >
                  {t('Protect images')}
                </FlipMasterNavbarItem>
                <FlipMasterNavbarItem
                  step={
                    // eslint-disable-next-line no-nested-ternary
                    is('shuffle')
                      ? Step.Active
                      : not('submit')
                      ? Step.Next
                      : Step.Completed
                  }
                >
                  {t('Shuffle images')}
                </FlipMasterNavbarItem>
                <FlipMasterNavbarItem
                  step={is('submit') ? Step.Active : Step.Next}
                >
                  {t('Submit flip')}
                </FlipMasterNavbarItem>
              </FlipMasterNavbar>
              {is('keywords') && (
                <FlipStoryStep>
                  <FlipStepBody minH="180px">
                    <Box>
                      <FlipKeywordPanel>
                        {is('keywords.loaded') && (
                          <>
                            <FlipKeywordTranslationSwitch
                              keywords={keywords}
                              showTranslation={showTranslation}
                              locale={i18n.language}
                              onSwitchLocale={() => send('SWITCH_LOCALE')}
                            />
                            {(i18n.language || 'en').toUpperCase() !== 'EN' &&
                              !isOffline && (
                                <>
                                  <Divider
                                    borderColor="gray.300"
                                    mx={-10}
                                    mt={4}
                                    mb={6}
                                  />
                                  <CommunityTranslations
                                    keywords={keywords}
                                    onVote={(e) => send('VOTE', e)}
                                    onSuggest={(e) => send('SUGGEST', e)}
                                    isOpen={isCommunityTranslationsExpanded}
                                    isPending={is(
                                      'keywords.loaded.fetchedTranslations.suggesting'
                                    )}
                                    onToggle={() =>
                                      send('TOGGLE_COMMUNITY_TRANSLATIONS')
                                    }
                                  />
                                </>
                              )}
                          </>
                        )}
                        {is('keywords.failure') && (
                          <FlipKeyword>
                            <FlipKeywordName>
                              {t('Missing keywords')}
                            </FlipKeywordName>
                          </FlipKeyword>
                        )}
                      </FlipKeywordPanel>
                      {isOffline && <CommunityTranslationUnavailable />}
                      {is('keywords.loaded') && (
                        <FlipStoryHelper
                          keywords={keywords}
                          story={story}
                          onStory={onStory}
                        />
                      )}
                    </Box>
                    <FlipStoryAside>
                      <IconButton2
                        icon={<RefreshIcon />}
                        isDisabled={
                          availableKeywords.length < 2 || is('keywords.loading')
                        }
                        onClick={() => send('CHANGE_KEYWORDS')}
                      >
                        {t('Change words')}{' '}
                        {availableKeywords.length > 1
                          ? `(#${keywordPairId + 1})`
                          : null}
                      </IconButton2>
                      <IconButton2
                        icon={<InfoIcon />}
                        onClick={onOpenBadFlipDialog}
                      >
                        {t('What is a bad flip')}
                      </IconButton2>
                    </FlipStoryAside>
                  </FlipStepBody>
                </FlipStoryStep>
              )}
              {is('images') && (
                <FlipEditorStep
                  key={`editor-${drawnPictures}`}
                  keywords={keywords}
                  showTranslation={showTranslation}
                  originalOrder={originalOrder}
                  images={images}
                  scenes={scenes}
                  adversarialImageId={adversarialImageId}
                  onChangeImage={(image, currentIndex, scene) =>
                    send('CHANGE_IMAGES', {image, currentIndex, scene})
                  }
                  // eslint-disable-next-line no-shadow
                  onChangeOriginalOrder={(order) =>
                    send('CHANGE_ORIGINAL_ORDER', {order})
                  }
                  onPainting={() => send('PAINTING')}
                  onChangeAdversarialId={(newIndex) => {
                    send('CHANGE_ADVERSARIAL_ID', {newIndex})
                  }}
                />
              )}
              {is('images') && (
                <FlipStoryPrompts
                  keywords={keywords}
                  story={story}
                  onStory={onStory}
                  images={images}
                  originalOrder={originalOrder}
                  adversarialImageId={adversarialImageId}
                  onImage={(slot, image) => {
                    send('CHANGE_IMAGES', {
                      image,
                      currentIndex: slot,
                      scene: null,
                    })
                    // Each slot's editor reads its picture when it mounts: a new one makes them read the drawn one.
                    setDrawnPictures((n) => n + 1)
                  }}
                />
              )}
              {is('protect') && (
                <FlipProtectStep
                  keywords={keywords}
                  showTranslation={showTranslation}
                  originalOrder={originalOrder}
                  images={images}
                  protectedImages={protectedImages}
                  adversarialImages={adversarialImages}
                  adversarialImage={adversarialImage}
                  noise={noise}
                  adversarialImageId={adversarialImageId}
                  didShowShuffleAdversarial={didShowShuffleAdversarial}
                  onProtecting={() => send('PROTECTING')}
                  onProtectFailed={() => send('PROTECT_FAILED')}
                  onProtectImage={(image, currentIndex, effects) =>
                    send('CHANGE_PROTECTED_IMAGES', {
                      image,
                      currentIndex,
                      effects,
                    })
                  }
                  onChangeAdversarial={(image) =>
                    send('CHANGE_ADVERSARIAL_IMAGE', {image})
                  }
                  onShowAdversarialShuffle={() =>
                    setDidShowShuffleAdversarial(true)
                  }
                  onLoadSearchPictures={() =>
                    loadAdversarial(current.context, {force: true})
                  }
                />
              )}
              {is('shuffle') && (
                <FlipShuffleStep
                  images={protectedImages}
                  originalOrder={originalOrder}
                  order={order}
                  onShuffle={() => send('SHUFFLE')}
                  onManualShuffle={(nextOrder) =>
                    send('MANUAL_SHUFFLE', {order: nextOrder})
                  }
                  onReset={() => send('RESET_SHUFFLE')}
                />
              )}
              {is('submit') && (
                <FlipSubmitStep
                  keywords={keywords}
                  showTranslation={showTranslation}
                  locale={i18n.language}
                  onSwitchLocale={() => send('SWITCH_LOCALE')}
                  originalOrder={originalOrder}
                  order={order}
                  images={protectedImages}
                />
              )}
            </FlipMaster>
          )}
        </Flex>
        <FlipMasterFooter>
          {not('keywords') && (
            <SecondaryButton
              isDisabled={
                is('images.painting') ||
                is('protect.protecting') ||
                is('protect.shuffling') ||
                is('protect.preparing')
              }
              onClick={() => send('PREV')}
            >
              {t('Previous step')}
            </SecondaryButton>
          )}
          {not('submit') && (
            <PrimaryButton
              isDisabled={
                is('images.painting') ||
                is('protect.protecting') ||
                is('protect.shuffling') ||
                is('protect.preparing') ||
                is('keywords.loading')
              }
              onClick={() => send('NEXT')}
            >
              {t('Next step')}
            </PrimaryButton>
          )}
          {is('submit') && (
            <PrimaryButton
              isDisabled={is('submit.submitting')}
              isLoading={is('submit.submitting')}
              loadingText={t('Publishing')}
              onClick={() => {
                if (syncing) {
                  failToast('Can not submit flip while node is synchronizing')
                  return
                }
                if (offline) {
                  failToast('Can not submit flip. Node is offline')
                  return
                }
                publishDrawerDisclosure.onOpen()
              }}
            >
              {t('Submit')}
            </PrimaryButton>
          )}
        </FlipMasterFooter>

        <BadFlipDialog
          isOpen={isOpenBadFlipDialog || !didShowBadFlip}
          title={t('What is a bad flip?')}
          subtitle={t(
            'Please read the rules carefully. You can lose all your validation rewards if any of your flips is reported.'
          )}
          onClose={async () => {
            await subDb(requestDb(), 'flips').put('didShowBadFlipNew', 1)
            send('SKIP_BAD_FLIP')
            onCloseBadFlipDialog()
          }}
        />

        <ImageSearchConsentDialog {...imageSearchConsent} />

        <PublishFlipDrawer
          {...publishDrawerDisclosure}
          isPending={either('submit.submitting', 'submit.mining')}
          flip={{
            keywords: showTranslation ? keywords.translations : keywords.words,
            images: protectedImages,
            originalOrder,
            order,
          }}
          onSubmit={() => {
            send('SUBMIT')
          }}
        />

        {global.isDev && (
          <FloatDebug>{JSON.stringify(current.value)}</FloatDebug>
        )}
      </Page>
    </Layout>
  )
}
