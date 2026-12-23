/* eslint-disable react/prop-types */
import {useRouter} from 'next/router'
import {Trans, useTranslation} from 'react-i18next'
import {
  Box,
  Button,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  PopoverAnchor,
  Stack,
  Text,
  Portal,
} from '@chakra-ui/react'
import {useIdentityState} from '../../providers/identity-context'
import {useEpochState} from '../../providers/epoch-context'
import {useChainState} from '../../providers/chain-context'
import {IdentityStatus, EpochPeriod, OnboardingStep} from '../../types'
import {useOnboarding} from '../../providers/onboarding-context'
import {
  onboardingPromotingStep,
  onboardingShowingStep,
} from '../../utils/onboarding'
import {
  OnboardingLinkButton,
  OnboardingPopover,
  OnboardingPopoverContent,
  OnboardingPopoverContentIconRow,
} from '../onboarding'
import {
  buildNextValidationCalendarLink,
  eitherState,
  formatValidationDate,
} from '../../utils/utils'
import {
  GalleryIcon,
  MoreIcon,
  PlusSolidIcon,
  SyncIcon,
  TelegramIcon,
  TestValidationIcon,
  TimerIcon,
} from '../icons'
import {CurrentTask} from './current-task'

export function ActionPanel() {
  const {
    t,
    i18n: {language},
  } = useTranslation()

  const router = useRouter()

  const {syncing} = useChainState()
  const identity = useIdentityState()
  const epoch = useEpochState()

  const [currentOnboarding, {showCurrentTask, dismissCurrentTask}] =
    useOnboarding()

  if (syncing || !epoch) {
    return null
  }

  const {currentPeriod, nextValidation} = epoch

  const eitherOnboardingState = (...states) =>
    eitherState(currentOnboarding, ...states)

  const isPromotingNextOnboardingStep =
    currentPeriod === EpochPeriod.None &&
    (eitherOnboardingState(
      onboardingPromotingStep(OnboardingStep.ActivateInvite),
      onboardingPromotingStep(OnboardingStep.ActivateMining)
    ) ||
      (eitherOnboardingState(
        onboardingPromotingStep(OnboardingStep.Validate)
      ) &&
        [IdentityStatus.Candidate, IdentityStatus.Newbie].includes(
          identity.state
        )) ||
      (eitherOnboardingState(
        onboardingPromotingStep(OnboardingStep.CreateFlips)
      ) &&
        [IdentityStatus.Newbie].includes(identity.state)))

  return (
    <Box w="full" position="relative">
      <Stack spacing="1px" borderRadius="md" overflow="hidden" mt={6}>
        {currentPeriod !== EpochPeriod.None && (
          <ActionItem title={t('Current period')}>{currentPeriod}</ActionItem>
        )}

        <Box
          cursor={isPromotingNextOnboardingStep ? 'pointer' : 'default'}
          onClick={() => {
            if (
              eitherOnboardingState(
                OnboardingStep.ActivateInvite,
                OnboardingStep.ActivateMining
              )
            )
              router.push('/home')
            if (eitherOnboardingState(OnboardingStep.CreateFlips))
              router.push('/flips/list')

            showCurrentTask()
          }}
        >
          <PulseFrame isActive={isPromotingNextOnboardingStep}>
            <ActionItem title={t('My current task')}>
              <CurrentTask
                epoch={epoch.epoch}
                period={currentPeriod}
                identity={identity}
              />
            </ActionItem>
          </PulseFrame>
        </Box>

        {currentPeriod === EpochPeriod.None && (
          <OnboardingPopover
            isOpen={eitherOnboardingState(
              onboardingShowingStep(OnboardingStep.Validate)
            )}
            placement="right"
          >
            <PopoverAnchor>
              <Box
                bg={
                  eitherOnboardingState(
                    onboardingShowingStep(OnboardingStep.Validate)
                  )
                    ? 'rgba(216, 216, 216, .1)'
                    : 'transparent'
                }
                position="relative"
                zIndex={9}
              >
                <ActionItem title={t('Next validation')}>
                  {formatValidationDate(nextValidation, language)}
                </ActionItem>
              </Box>
            </PopoverAnchor>
            <Portal>
              <OnboardingPopoverContent
                title={t('Schedule your next validation')}
                maxW="sm"
                additionFooterActions={
                  <Button
                    variant="unstyled"
                    onClick={() => {
                      global.openExternal(
                        'https://medium.com/idena/how-do-i-start-using-idena-c49418e01a06'
                      )
                    }}
                  >
                    {t('Read more')}
                  </Button>
                }
                onDismiss={dismissCurrentTask}
              >
                <Stack spacing={5}>
                  <OnboardingPopoverContentIconRow icon={TelegramIcon}>
                    {/* The community's channel: the original team's announcements channel is not ours (Q-21). */}
                    <Trans i18nKey="onboardingValidateCommunity" t={t}>
                      <OnboardingLinkButton href="https://t.me/IdenaNetworkPublic">
                        Join
                      </OnboardingLinkButton>{' '}
                      the Idena community on Telegram
                    </Trans>
                  </OnboardingPopoverContentIconRow>
                  <OnboardingPopoverContentIconRow icon={SyncIcon}>
                    {t(
                      `Keep your node synchronized in 45-60 minutes before the validation starts.`
                    )}
                  </OnboardingPopoverContentIconRow>
                  <OnboardingPopoverContentIconRow icon={TimerIcon}>
                    {t(
                      `Solve the flips quickly when validation starts. The first 6 flips must be submitted in less than 2 minutes.`
                    )}
                  </OnboardingPopoverContentIconRow>
                  <OnboardingPopoverContentIconRow icon={GalleryIcon}>
                    <Trans i18nKey="onboardingValidateTest" t={t}>
                      <OnboardingLinkButton
                        onClick={() => router.push('/validation/practice')}
                      >
                        Test yourself
                      </OnboardingLinkButton>{' '}
                      before the validation
                    </Trans>
                  </OnboardingPopoverContentIconRow>
                </Stack>
              </OnboardingPopoverContent>
            </Portal>
          </OnboardingPopover>
        )}
      </Stack>

      {currentPeriod === EpochPeriod.None && (
        <Menu autoSelect={false} placement="bottom-end">
          <MenuButton
            rounded="md"
            py="1.5"
            px="0.5"
            position="absolute"
            bottom="6"
            right="1"
            zIndex="popover"
            _hover={{bg: 'unset'}}
            _expanded={{bg: 'panel'}}
            _focus={{outline: 0}}
            _focusVisible={{boxShadow: 'outline'}}
            aria-label={t('More')}
          >
            <MoreIcon boxSize="5" />
          </MenuButton>
          <MenuList
            border="none"
            shadow="0 4px 6px 0 rgba(83, 86, 92, 0.24), 0 0 2px 0 rgba(83, 86, 92, 0.2)"
            rounded="lg"
            py={2}
            minWidth="145px"
            zIndex="popover"
          >
            <MenuItem
              color="gray.500"
              fontWeight={500}
              px="3"
              py="2"
              _hover={{bg: 'gray.50'}}
              _focus={{bg: 'gray.50'}}
              _selected={{bg: 'gray.50'}}
              _active={{bg: 'gray.50'}}
              onClick={() => {
                global.openExternal(
                  buildNextValidationCalendarLink(nextValidation)
                )
              }}
            >
              <PlusSolidIcon boxSize="5" mr="3" color="blue.500" />
              {t('Add to calendar')}
            </MenuItem>
            <MenuItem
              color="gray.500"
              fontWeight={500}
              px="3"
              py="2"
              _hover={{bg: 'gray.50'}}
              _focus={{bg: 'gray.50'}}
              _selected={{bg: 'gray.50'}}
              _active={{bg: 'gray.50'}}
              onClick={() => router.push('/validation/practice')}
            >
              <TestValidationIcon boxSize="5" mr="3" color="blue.500" />
              {t('Practice validation')}
            </MenuItem>
          </MenuList>
        </Menu>
      )}
    </Box>
  )
}

function PulseFrame({isActive, children, ...props}) {
  return (
    <Box roundedTop="md" {...props}>
      {isActive ? (
        <Box
          roundedTop="md"
          shadow="inset 0 0 0 2px #578fff"
          animation="pulseFrame 1.2s infinite"
        >
          {children}
          {/* eslint-disable-next-line react/no-unknown-property */}
          <style jsx global>{`
            @keyframes pulseFrame {
              0% {
                box-shadow: inset 0 0 0 2px rgba(87, 143, 255, 0),
                  inset 0 0 0 6px rgba(87, 143, 255, 0);
              }

              40% {
                box-shadow: inset 0 0 0 2px rgba(87, 143, 255, 1),
                  inset 0 0 0 6px rgba(87, 143, 255, 0.3);
              }

              50% {
                box-shadow: inset 0 0 0 2px rgba(87, 143, 255, 1),
                  inset 0 0 0 6px rgba(87, 143, 255, 0.3);
              }

              100% {
                box-shadow: inset 0 0 0 2px rgba(87, 143, 255, 0),
                  inset 0 0 0 6px rgba(87, 143, 255, 0);
              }
            }
          `}</style>
        </Box>
      ) : (
        children
      )}
    </Box>
  )
}

function ActionItem({title, children, value = children, ...props}) {
  return (
    <Box bg="gray.10" fontWeight={500} p={3} pt={2} {...props}>
      <Text color="xwhite.085">{title}</Text>
      <Box color="white">{value}</Box>
    </Box>
  )
}
