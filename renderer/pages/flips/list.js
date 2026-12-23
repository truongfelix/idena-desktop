/* eslint-disable react/prop-types */
import React from 'react'
import {useMachine} from '@xstate/react'
import {
  Flex,
  Box,
  Alert,
  Image,
  useDisclosure,
  useTheme,
  PopoverAnchor,
  Text,
  Stack,
  HStack,
  Button,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import dayjs from 'dayjs'
import NextLink from 'next/link'
import {judgeAgentOf} from '../../screens/flips/agent-note'
import {useAgents} from '../../screens/agents/use-agents'
import {
  IconLink,
  FloatDebug,
  Page,
  PageTitle,
} from '../../shared/components/components'
import {
  FlipType,
  IdentityStatus,
  FlipFilter as FlipFilterType,
  OnboardingStep,
} from '../../shared/types'
import {useIdentityState} from '../../shared/providers/identity-context'
import {loadPersistentState} from '../../shared/utils/persist'
import {useChainState} from '../../shared/providers/chain-context'
import Layout from '../../shared/components/layout'
import {EmptyState} from '../../shared/components/states'
import {PrimaryButton} from '../../shared/components/button'
import {useOnboarding} from '../../shared/providers/onboarding-context'
import {
  OnboardingPopover,
  OnboardingPopoverContent,
  OnboardingPopoverContentIconRow,
} from '../../shared/components/onboarding'
import {onboardingShowingStep} from '../../shared/utils/onboarding'
import {eitherState} from '../../shared/utils/utils'
import {useFailToast} from '../../shared/hooks/use-toast'
import {
  DeleteIcon,
  GalleryIcon,
  InfoIcon,
  InfoSolidIcon,
  PenaltyIcon,
  PlusSolidIcon,
  RewardIcon,
} from '../../shared/components/icons'
import {formatKeywords} from '../../screens/flips/keywords'
import {flipsMachine} from '../../screens/flips/flips-machine'
import {
  FlipCardTitle,
  FlipCardSubtitle,
  RequiredFlipPlaceholder,
  OptionalFlipPlaceholder,
  FlipCardList,
  EmptyFlipBox,
  FlipCard,
  FlipCardMenu,
  FlipCardMenuItem,
  FlipCardMenuItemIcon,
  FlipOverlay,
  FlipOverlayStatus,
  FlipOverlayText,
} from '../../screens/flips/components/card'
import {DeleteFlipDrawer} from '../../screens/flips/components/drawers'

export default function FlipListPage() {
  const {t} = useTranslation()

  const {
    isOpen: isOpenDeleteForm,
    onOpen: openDeleteForm,
    onClose: onCloseDeleteForm,
  } = useDisclosure()

  const {colors} = useTheme()

  const {syncing, offline, loading} = useChainState()
  const {
    flips: knownFlips,
    flipsWithPair,
    requiredFlips: requiredFlipsNumber,
    availableFlips: availableFlipsNumber,
    flipKeyWordPairs: availableKeywords,
    state: status,
  } = useIdentityState()

  const [selectedFlip, setSelectedFlip] = React.useState()
  // The agent a draft's Evaluate asks (B-284); none: the cards have no Evaluate.
  const judge = judgeAgentOf(useAgents().list)

  const canSubmitFlips = [
    IdentityStatus.Verified,
    IdentityStatus.Human,
    IdentityStatus.Newbie,
  ].includes(status)

  const failToast = useFailToast()

  const [current, send] = useMachine(flipsMachine, {
    context: {
      knownFlips: knownFlips || [],
      flipsWithPair: flipsWithPair || [],
      availableKeywords: availableKeywords || [],
      filter: loadPersistentState('flipFilter') || FlipFilterType.Active,
      canSubmitFlips,
    },
    actions: {
      onError: (_, {error}) => failToast(error),
    },
  })

  const {flips, missingFlips, filter} = current.context

  const filterFlips = () => {
    switch (filter) {
      case FlipFilterType.Active:
        return flips.filter(({type}) =>
          [
            FlipType.Publishing,
            FlipType.Published,
            FlipType.Deleting,
            FlipType.Invalid,
          ].includes(type)
        )
      case FlipType.Draft:
        return flips
          .filter(({type}) => type === FlipType.Draft)
          .slice()
          .sort((d1, d2) =>
            dayjs(d2.modifiedAt ?? d2.createdAt).isAfter(
              d1.modifiedAt ?? d1.createdAt
            )
              ? 1
              : -1
          )
      case FlipType.Archived:
        return flips.filter(({type}) =>
          [FlipType.Archived, FlipType.Deleted].includes(type)
        )
      default:
        return []
    }
  }

  const madeFlipsNumber = (knownFlips || []).length

  const remainingRequiredFlips = requiredFlipsNumber - madeFlipsNumber
  const remainingOptionalFlips =
    availableFlipsNumber - Math.max(requiredFlipsNumber, madeFlipsNumber)

  // The flips are not read yet before `ready`.
  const shownFlips = flips ? filterFlips() : []

  // What the Active tab shows beside the flips made: the ones missing here and the places of the ones to make.
  const hasActivePlaces =
    current.matches('ready.dirty.active') &&
    (missingFlips.length > 0 ||
      remainingRequiredFlips > 0 ||
      remainingOptionalFlips > 0)

  const isFilterEmpty =
    current.matches('ready.dirty') &&
    shownFlips.length === 0 &&
    !hasActivePlaces

  const [currentOnboarding, {dismissCurrentTask}] = useOnboarding()

  const eitherOnboardingState = (...states) =>
    eitherState(currentOnboarding, ...states)

  return (
    <Layout syncing={syncing} offline={offline} loading={loading}>
      <Page>
        <PageTitle>{t('My Flips')}</PageTitle>
        <Flex justify="space-between" align="center" alignSelf="stretch" mb="8">
          <HStack spacing="2">
            <Button
              variant="tab"
              onClick={() => send('FILTER', {filter: FlipFilterType.Active})}
              isActive={filter === FlipFilterType.Active}
            >
              {t('Active')}
            </Button>
            <Button
              variant="tab"
              onClick={() => send('FILTER', {filter: FlipFilterType.Draft})}
              isActive={filter === FlipFilterType.Draft}
            >
              {t('Drafts')}
            </Button>
            <Button
              variant="tab"
              onClick={() => send('FILTER', {filter: FlipFilterType.Archived})}
              isActive={filter === FlipFilterType.Archived}
            >
              {t('Archived')}
            </Button>
          </HStack>
          <Box alignSelf="flex-end">
            <OnboardingPopover
              isOpen={eitherOnboardingState(
                onboardingShowingStep(OnboardingStep.CreateFlips)
              )}
            >
              <PopoverAnchor>
                <Box>
                  <IconLink
                    href="/flips/new"
                    icon={<PlusSolidIcon boxSize="5" />}
                    bg="surface"
                    position="relative"
                    zIndex={2}
                  >
                    {t('New flip')}
                  </IconLink>
                </Box>
              </PopoverAnchor>
              <OnboardingPopoverContent
                title={t('Create required flips')}
                onDismiss={dismissCurrentTask}
              >
                <Stack>
                  <Text>
                    {t(`You need to create at least 3 flips per epoch to participate
                    in the next validation ceremony. Follow step-by-step
                    instructions.`)}
                  </Text>
                  <OnboardingPopoverContentIconRow icon={RewardIcon}>
                    {t(
                      `You'll get rewarded for every successfully qualified flip.`
                    )}
                  </OnboardingPopoverContentIconRow>
                  <OnboardingPopoverContentIconRow icon={PenaltyIcon}>
                    {t(`Read carefully "What is a bad flip" rules to avoid
                      penalty.`)}
                  </OnboardingPopoverContentIconRow>
                </Stack>
              </OnboardingPopoverContent>
            </OnboardingPopover>
          </Box>
        </Flex>

        {(current.matches('ready.dirty.active') ||
          (current.matches('ready.pristine') &&
            filter === FlipFilterType.Active)) &&
          canSubmitFlips &&
          (remainingRequiredFlips > 0 || remainingOptionalFlips > 0) && (
            <Box alignSelf="stretch" mb={8}>
              <Alert
                status="success"
                bg="green.010"
                borderWidth="1px"
                borderColor="green.050"
                fontWeight={500}
                rounded="md"
                px={3}
                py={2}
              >
                <InfoIcon color="green.500" boxSize={5} mr={3} />
                {remainingRequiredFlips > 0
                  ? t(`Please submit required flips.`, {remainingRequiredFlips})
                  : null}{' '}
                {remainingOptionalFlips > 0
                  ? t(`You can also submit optional flips if you want.`, {
                      remainingOptionalFlips,
                    })
                  : null}
              </Alert>
            </Box>
          )}

        {!canSubmitFlips && (
          <Box alignSelf="stretch" mb={8}>
            <Alert
              status="error"
              bg="red.010"
              borderWidth="1px"
              borderColor="red.050"
              fontWeight={500}
              rounded="md"
              px={3}
              py={2}
            >
              <InfoIcon color="red.500" boxSize={5} mr={3} />
              {t('You can not submit flips. Please get validated first. ')}
            </Alert>
          </Box>
        )}

        {(current.matches('ready.pristine') || isFilterEmpty) && (
          <EmptyFlipList filter={filter} canSubmitFlips={canSubmitFlips} />
        )}

        {current.matches('ready.dirty') && !isFilterEmpty && (
          <FlipCardList>
            {shownFlips.map((flip) => (
              <FlipCard
                key={flip.id}
                flipService={flip.ref}
                judge={judge}
                onDelete={() => {
                  if (
                    flip.type === FlipType.Published &&
                    (knownFlips || []).includes(flip.hash)
                  ) {
                    setSelectedFlip(flip)
                    openDeleteForm()
                  } else flip.ref.send('ARCHIVE')
                }}
              />
            ))}
            {current.matches('ready.dirty.active') && (
              <>
                {missingFlips.map(({keywords, ...flip}, idx) => (
                  <Box key={idx} w={150}>
                    <EmptyFlipBox position="relative">
                      {[FlipType.Deleting, FlipType.Invalid].some(
                        (x) => x === flip.type
                      ) && (
                        <FlipOverlay
                          backgroundImage={
                            // eslint-disable-next-line no-nested-ternary
                            flip.type === FlipType.Deleting
                              ? `linear-gradient(to top, ${colors.warning[500]}, transparent)`
                              : flip.type === FlipType.Invalid
                              ? `linear-gradient(to top, ${colors.red[500]}, transparent)`
                              : ''
                          }
                        >
                          <FlipOverlayStatus>
                            <InfoSolidIcon boxSize="5" />
                            <FlipOverlayText>
                              {flip.type === FlipType.Deleting &&
                                t('Deleting...')}
                            </FlipOverlayText>
                          </FlipOverlayStatus>
                        </FlipOverlay>
                      )}
                      <Image src="/static/flips-cant-icn.svg" alt="" />
                    </EmptyFlipBox>
                    <Flex
                      justifyContent="space-between"
                      alignItems="flex-start"
                      mt={4}
                    >
                      <Box>
                        <FlipCardTitle>
                          {keywords
                            ? formatKeywords(keywords.words)
                            : t('Missing keywords')}
                        </FlipCardTitle>
                        <FlipCardSubtitle>
                          {t('Missing on client')}
                        </FlipCardSubtitle>
                      </Box>
                      <FlipCardMenu>
                        <FlipCardMenuItem
                          onClick={() => {
                            setSelectedFlip(flip)
                            openDeleteForm()
                          }}
                        >
                          <HStack spacing="2">
                            <FlipCardMenuItemIcon
                              icon={DeleteIcon}
                              color="red.500"
                            />
                            <Text as="span">{t('Delete flip')}</Text>
                          </HStack>
                        </FlipCardMenuItem>
                      </FlipCardMenu>
                    </Flex>
                  </Box>
                ))}
                {Array.from({length: remainingRequiredFlips}, (flip, idx) => (
                  <RequiredFlipPlaceholder
                    key={idx}
                    title={`Flip #${madeFlipsNumber + idx + 1}`}
                    {...flip}
                  />
                ))}
                {Array.from({length: remainingOptionalFlips}, (flip, idx) => (
                  <OptionalFlipPlaceholder
                    key={idx}
                    title={`Flip #${
                      availableFlipsNumber - (remainingOptionalFlips - idx - 1)
                    }`}
                    {...flip}
                    isDisabled={remainingRequiredFlips > 0}
                  />
                ))}
              </>
            )}
          </FlipCardList>
        )}

        <DeleteFlipDrawer
          hash={selectedFlip?.hash}
          cover={
            selectedFlip?.isMissing
              ? '/static/flips-cant-icn.svg'
              : selectedFlip?.images[selectedFlip.originalOrder[0]]
          }
          isMissing={selectedFlip?.isMissing}
          isOpen={isOpenDeleteForm}
          onClose={onCloseDeleteForm}
          onDelete={() => {
            selectedFlip.ref.send('DELETE')
            onCloseDeleteForm()
          }}
        />

        {global.isDev && <FloatDebug>{current.value}</FloatDebug>}
      </Page>
    </Layout>
  )
}

/** A tab of My Flips with no flip in it: what the tab is for, and the way to make a flip. */
function EmptyFlipList({filter, canSubmitFlips}) {
  const {t} = useTranslation()

  const [title, description] = {
    [FlipFilterType.Draft]: [
      t('No drafts'),
      t('A flip you started and did not submit is kept here.'),
    ],
    [FlipFilterType.Archived]: [
      t('No archived flips'),
      t('The flips of the past epochs and the ones you deleted are kept here.'),
    ],
  }[filter] ?? [
    t('No flips yet'),
    t(
      'A flip is a short story told with 4 pictures. People solve it during the validation, and a good flip earns you a reward.'
    ),
  ]

  return (
    <EmptyState icon={GalleryIcon} title={title} description={description}>
      {canSubmitFlips && filter !== FlipFilterType.Archived && (
        <NextLink href="/flips/new">
          <PrimaryButton>{t('New flip')}</PrimaryButton>
        </NextLink>
      )}
    </EmptyState>
  )
}
