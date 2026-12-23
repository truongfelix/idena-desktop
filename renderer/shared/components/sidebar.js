/* eslint-disable react/prop-types */
import React from 'react'
import NextLink from 'next/link'
import {useRouter} from 'next/router'
import {Trans, useTranslation} from 'react-i18next'
import {
  Box,
  Flex,
  Button,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  PopoverAnchor,
  PopoverTrigger,
  Stack,
  Text,
  Popover,
  PopoverContent,
  PopoverArrow,
  PopoverBody,
  Link,
  LinkOverlay,
  LinkBox,
  Image,
  Icon,
  Portal,
  useDisclosure,
} from '@chakra-ui/react'
import {useIdentityState} from '../providers/identity-context'
import {useEpochState} from '../providers/epoch-context'
import {useChainState, useSyncStep} from '../providers/chain-context'
import {SyncPhase} from '../utils/sync-steps'
import {NodeStatus, nodeStatus, peerCounts} from '../utils/node-status'
import {isNavItemActive} from '../utils/nav'
import {useAutoUpdate} from '../providers/update-context'
import useRpc from '../hooks/use-rpc'
import {usePoll} from '../hooks/use-interval'
import {loadValidationState} from '../../screens/validation/utils'
import {IdentityStatus, EpochPeriod, OnboardingStep} from '../types'
import {useVotingNotification} from '../providers/voting-notification-context'
import {useOnboarding} from '../providers/onboarding-context'
import {
  onboardingPromotingStep,
  onboardingShowingStep,
} from '../utils/onboarding'
import {
  OnboardingLinkButton,
  OnboardingPopover,
  OnboardingPopoverContent,
  OnboardingPopoverContentIconRow,
} from './onboarding'
import {
  buildNextValidationCalendarLink,
  eitherState,
  formatValidationDate,
} from '../utils/utils'
import {ExternalLink, Tooltip} from './components'
import {useTimingState} from '../providers/timing-context'
import {useNode} from '../providers/node-context'
import {useSettingsState} from '../providers/settings-context'
import {TodoVotingCountBadge} from '../../screens/oracles/components'
import {socialNewsCount} from '../../screens/social/news-count'
import {useSocial} from '../../screens/social/provider'
import {ReleaseNoteDialog} from './release-check'
import {useAgentsState} from '../../screens/agents/menu-state'
import {usePendingActions} from '../../screens/agents/pending-api'
import {
  AdsIcon,
  AgentIcon,
  ClockIcon,
  CommunityIcon,
  ContactsIcon,
  GalleryIcon,
  MoreIcon,
  OracleIcon,
  PlusSolidIcon,
  ProfileIcon,
  SettingsIcon,
  SyncIcon,
  TelegramIcon,
  TestValidationIcon,
  TimerIcon,
  WalletIcon,
} from './icons'

export default function Sidebar({
  isForkAvailable,
  didActivateFork,
  didRejectFork,
  onResetForkVoting,
}) {
  return (
    <Flex
      as="section"
      direction="column"
      justify="space-between"
      bg="panel"
      color="white"
      px={4}
      py={2}
      h="100vh"
      w={200}
      minW={200}
      zIndex={2}
      position="relative"
      overflowX="hidden"
      // Zoomed in, the sidebar is taller than the window: it scrolls instead of hiding its bottom.
      overflowY="auto"
      sx={{scrollbarWidth: 'thin'}}
    >
      <Flex direction="column" align="flex-start" flexShrink={0}>
        <Status />
        <Logo />
        <Navbar />
        <ActionPanel />
      </Flex>
      <Box flexShrink={0} mt={4}>
        <Version
          isForkAvailable={isForkAvailable}
          didActivateFork={didActivateFork}
          didRejectFork={didRejectFork}
          onResetForkVoting={onResetForkVoting}
        />
      </Box>
    </Flex>
  )
}

// The node's peers from net_peers, polled every 5 s: null while unknown (no answer yet, or an error: the node
// serves only bcn_syncing while it opens its database), and how long (ms) the list has been empty.
function useNodePeers() {
  const [{result, error}] = usePoll(useRpc('net_peers'), 5000)
  const peers = error || !Array.isArray(result) ? null : result
  const emptySince = React.useRef(null)
  const empty = Array.isArray(peers) && peers.length === 0
  if (!empty) emptySince.current = null
  else if (emptySince.current === null) emptySince.current = Date.now()
  return {peers, emptyForMs: empty ? Date.now() - emptySince.current : 0}
}

// The status's step from the chain state, the IPFS conversion and the peers (B-245).
function useNodeStatus({peers, emptyForMs}) {
  const {syncing, compacting} = useChainState()
  const {isBehind} = useSyncStep()
  // The node's one-time IPFS conversion (main/ipfs-conversion.js): it does not sync meanwhile. Only the built-in
  // node's, as the sync screen shows it (layout.js SyncingApp).
  const [{ipfsConversion}] = useNode()
  const {runInternalNode, useExternalNode} = useSettingsState()
  const converting =
    Boolean(ipfsConversion) && runInternalNode && !useExternalNode
  return nodeStatus({
    syncing,
    compacting,
    converting,
    isBehind,
    peers,
    emptyForMs,
  })
}

export function Status() {
  const {t} = useTranslation()

  const {loading, syncing, offline} = useChainState()

  const {wrongClientTime} = useTimingState()

  const nodePeers = useNodePeers()
  const {peers} = nodePeers
  const status = useNodeStatus(nodePeers)

  switch (true) {
    case loading:
      return (
        <StatusContent bg="xwhite.010">
          <StatusText color="mutedOnDark">
            {t('Getting node status...')}
          </StatusText>
        </StatusContent>
      )

    case offline:
      return (
        <StatusContent bg="red.020">
          <Tooltip
            label={t('Your node is either offline or unreachable')}
            zIndex="tooltip"
          >
            <StatusText color="red.onDark">{t('Offline')}</StatusText>
          </Tooltip>
        </StatusContent>
      )

    // A wrong clock keeps the node from its peers: its own status says why (below).
    case status === NodeStatus.NoPeers && !wrongClientTime:
      return (
        <StatusContent bg="red.020">
          <ConnectionBandwidth peers={peers} status={status} />
        </StatusContent>
      )

    case syncing || status === NodeStatus.Compacting:
      return (
        <StatusContent bg="orange.020">
          <ConnectionBandwidth peers={peers} status={status} />
        </StatusContent>
      )

    case wrongClientTime:
      return (
        <StatusContent bg="red.020">
          <Popover trigger="hover" usePortal>
            <PopoverTrigger>
              <Stack isInline align="center" spacing={1} color="red.onDark">
                <ClockIcon boxSize="5" />
                <Text fontWeight={500}>{t('Wrong time')}</Text>
              </Stack>
            </PopoverTrigger>
            <PopoverContent
              gutter={10}
              bg="graphite.500"
              border="none"
              boxShadow="none"
              w={205}
              zIndex="popover"
            >
              <PopoverArrow border="none" boxShadow="none" />
              <PopoverBody fontSize="sm" p={2} pb={3}>
                <Stack spacing={1}>
                  <Text color="mutedOnDark">
                    {t(
                      'The time must be synchronized with internet time for the successful validation'
                    )}
                  </Text>
                  <ExternalLink
                    color="white"
                    fontSize="sm"
                    href="https://time.is"
                  >
                    {t('Check immediately')}
                  </ExternalLink>
                </Stack>
              </PopoverBody>
            </PopoverContent>
          </Popover>
        </StatusContent>
      )

    default:
      return (
        <StatusContent bg="green.020">
          <ConnectionBandwidth peers={peers} status={status} />
        </StatusContent>
      )
  }
}

function StatusContent(props) {
  return (
    <Flex align="center" borderRadius="xl" h={6} pl={2} pr={3} {...props} />
  )
}

// eslint-disable-next-line react/display-name
const StatusText = React.forwardRef((props, ref) => (
  <Text ref={ref} fontWeight={500} noOfLines={1} {...props} />
))

// eslint-disable-next-line react/prop-types
function ConnectionBandwidth({peers, status}) {
  const {t} = useTranslation()

  const {syncing, chainBlock, currentBlock, headTime} = useChainState()
  const {step, isBehind} = useSyncStep()

  const counts = peerCounts(peers)
  const peersCount = counts.total

  let blocksLine
  if (!syncing)
    blocksLine = t('Current block: {{currentBlock}}', {
      currentBlock: chainBlock || currentBlock,
      nsSeparator: '!!',
    })
  else if (step.phase === SyncPhase.Headers)
    blocksLine = t('Headers: {{done}} out of {{total}}', {
      done: step.done,
      total: step.total,
      nsSeparator: '!!',
    })
  else if (step.phase === SyncPhase.Snapshot)
    blocksLine = t('Waiting for the snapshot')
  else
    blocksLine = t('Blocks: {{currentBlock}} out of {{highestBlock}}', {
      currentBlock: step.done,
      highestBlock: step.total,
      nsSeparator: '!!',
    })

  return (
    <Tooltip
      label={
        <>
          {status === NodeStatus.Compacting && (
            <Text>
              {t(
                'The node is tidying its database, this can take several minutes; do not close it'
              )}
            </Text>
          )}
          {status !== NodeStatus.Compacting && (
            <Text>
              {counts.directions
                ? t(
                    'Peers: {{peersCount}} (in {{inbound}}, out {{outbound}}, direct {{direct}})',
                    {
                      peersCount,
                      inbound: counts.inbound,
                      outbound: counts.outbound,
                      direct: counts.direct,
                      nsSeparator: '!!',
                    }
                  )
                : t('Peers: {{peersCount}}', {
                    peersCount,
                    nsSeparator: '!!',
                  })}
            </Text>
          )}
          {status === NodeStatus.NoPeers && (
            <Text>
              {t(
                'Your node has no connection: what it sends cannot reach the network',
                {nsSeparator: '|'}
              )}
            </Text>
          )}
          {status !== NodeStatus.Compacting && <Text>{blocksLine}</Text>}
          {isBehind && (
            <Text>
              {t('The newest block is {{minutes}} min old: looking for peers', {
                minutes: Math.floor((Date.now() / 1000 - headTime) / 60),
                nsSeparator: '!!',
              })}
            </Text>
          )}
        </>
      }
      zIndex="tooltip"
    >
      <Stack isInline spacing={1}>
        <Bandwidth
          peersCount={peersCount}
          isSyncing={syncing || isBehind}
          isAlone={status === NodeStatus.NoPeers}
        />
        {status === NodeStatus.Compacting && (
          <StatusText color="orange.onDark">{t('Compacting')}</StatusText>
        )}
        {status === NodeStatus.NoPeers && (
          <StatusText color="red.onDark">{t('No peers')}</StatusText>
        )}
        {status === NodeStatus.Converting && (
          <StatusText color="orange.onDark">{t('Converting')}</StatusText>
        )}
        {status === NodeStatus.Synchronizing && (
          <StatusText color="orange.onDark">{t('Synchronizing')}</StatusText>
        )}
        {status === NodeStatus.Behind && (
          <StatusText color="orange.onDark">{t('Behind')}</StatusText>
        )}
        {status === NodeStatus.Synchronized && (
          <StatusText color="green.onDark">{t('Synchronized')}</StatusText>
        )}
      </Stack>
    </Tooltip>
  )
}

function Bandwidth({peersCount, isSyncing, isAlone, ...props}) {
  return (
    <Box pt="0.5" px="px" pb="3px" h="4" w="4" {...props}>
      <Stack
        isInline
        spacing="0.5"
        justify="space-between"
        alignItems="flex-end"
      >
        {Array.from({length: 4}).map((_, idx) => (
          <BandwidthItem
            key={idx}
            // eslint-disable-next-line no-nested-ternary
            bg={`${isAlone ? 'red' : isSyncing ? 'orange' : 'green'}.${
              idx < peersCount ? '500' : '040'
            }`}
            height={`${(idx + 1) * 3}px`}
          />
        ))}
      </Stack>
    </Box>
  )
}

function BandwidthItem(props) {
  return (
    <Box
      borderRadius="1px"
      w="0.5"
      transition="background 0.3s ease"
      {...props}
    />
  )
}

export function Logo() {
  return (
    <Image src="/static/logo.svg" alt="Idena logo" w="14" my="8" mx="auto" />
  )
}

function Navbar() {
  const {t} = useTranslation()

  const [{todoCount}] = useVotingNotification()
  const socialNews = socialNewsCount(useSocial() || {})
  const toApprove = (usePendingActions() || []).length
  const agents = useAgentsState(toApprove)

  return (
    <Nav>
      <NavItem href="/home" icon={ProfileIcon}>
        {t('My Idena')}
      </NavItem>
      <NavItem href="/wallets" icon={WalletIcon}>
        {t('Wallets')}
      </NavItem>
      <NavItem href="/flips/list" icon={GalleryIcon}>
        {t('Flips')}
      </NavItem>
      <NavItem href="/contacts" icon={ContactsIcon}>
        {t('Contacts')}
      </NavItem>
      <NavItem href="/social" icon={CommunityIcon}>
        {socialNews > 0 ? (
          <Flex flex={1} align="center" justify="space-between">
            <Text as="span">{t('Social')}</Text>
            <TodoVotingCountBadge>
              {socialNews > 99 ? '99+' : socialNews}
            </TodoVotingCountBadge>
          </Flex>
        ) : (
          t('Social')
        )}
      </NavItem>
      <NavItem href="/agents" icon={AgentIcon}>
        <Flex flex={1} align="center" justify="space-between">
          <Flex as="span" align="center" gap={2}>
            <Text as="span">{t('Agents')}</Text>
            {agents.dot && (
              <Box
                as="span"
                w={2}
                h={2}
                borderRadius="full"
                bg={agents.dot === 'waiting' ? 'orange.500' : 'green.500'}
                title={
                  agents.dot === 'waiting'
                    ? t('An agent waits for you')
                    : t('An agent is on')
                }
              />
            )}
          </Flex>
          {toApprove > 0 && (
            <TodoVotingCountBadge aria-label={t('To approve')}>
              {toApprove > 99 ? '99+' : toApprove}
            </TodoVotingCountBadge>
          )}
        </Flex>
      </NavItem>
      <NavItem href="/oracles/list" icon={OracleIcon} display>
        {todoCount > 0 ? (
          <Flex flex={1} align="center" justify="space-between">
            <Text as="span">{t('Oracle voting')}</Text>
            <TodoVotingCountBadge>
              {todoCount > 10 ? '10+' : todoCount}
            </TodoVotingCountBadge>
          </Flex>
        ) : (
          t('Oracle voting')
        )}
      </NavItem>
      <NavItem href="/adn/list" icon={AdsIcon}>
        {t('Ads')}
      </NavItem>
      <NavItem href="/settings/general" icon={SettingsIcon}>
        {t('Settings')}
      </NavItem>
    </Nav>
  )
}

function Nav(props) {
  return <Flex direction="column" w="full" {...props} />
}

function NavItem({href, icon, children}) {
  const {pathname} = useRouter()
  const isActive = isNavItemActive(pathname, href)

  return (
    <LinkBox
      as={Stack}
      direction="row"
      spacing="2"
      alignItems="center"
      bg={isActive ? 'xblack.016' : 'transparent'}
      borderRadius="md"
      color={isActive ? 'white' : 'xwhite.085'}
      fontWeight={500}
      minH={8}
      px={2}
      _hover={{bg: isActive ? 'xblack.016' : 'gray.10', color: 'white'}}
      _active={{
        bg: 'xblack.016',
      }}
      _focus={{outline: 'none'}}
    >
      <Icon as={icon} boxSize="5" />
      {/* The overlay is the link itself, so the whole item opens the page, not only its text. */}
      <LinkOverlay as={NextLink} href={href} display="block" w="full">
        {children}
      </LinkOverlay>
    </LinkBox>
  )
}

function ActionPanel() {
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

function CurrentTask({epoch, period, identity}) {
  const {t} = useTranslation()

  const [currentOnboarding] = useOnboarding()

  if (!period || !identity.state) return null

  switch (period) {
    case EpochPeriod.None: {
      const {
        flips,
        requiredFlips: requiredFlipsNumber,
        availableFlips: availableFlipsNumber,
        state: status,
        canActivateInvite,
      } = identity

      switch (true) {
        case canActivateInvite:
          return status === IdentityStatus.Invite
            ? t('Accept invitation')
            : t('Activate invitation')

        case currentOnboarding.matches(OnboardingStep.ActivateMining): {
          return t('Activate mining status')
        }

        case [
          IdentityStatus.Human,
          IdentityStatus.Verified,
          IdentityStatus.Newbie,
        ].includes(status): {
          const publishedFlipsNumber = (flips || []).length
          const remainingRequiredFlipsNumber =
            requiredFlipsNumber - publishedFlipsNumber
          const optionalFlipsNumber =
            availableFlipsNumber -
            Math.max(requiredFlipsNumber, publishedFlipsNumber)

          const shouldSendFlips = remainingRequiredFlipsNumber > 0

          // eslint-disable-next-line no-nested-ternary
          return shouldSendFlips ? (
            <CurrentTaskLink href="/flips/list">
              {t('Create {{count}} required flips', {
                count: remainingRequiredFlipsNumber,
              })}
            </CurrentTaskLink>
          ) : optionalFlipsNumber > 0 ? (
            t('Wait for validation or create {{count}} optional flips', {
              count: optionalFlipsNumber,
            })
          ) : (
            t('Wait for validation')
          )
        }

        case [
          IdentityStatus.Candidate,
          IdentityStatus.Suspended,
          IdentityStatus.Zombie,
        ].includes(status):
          return t('Wait for validation')

        default:
          return '...'
      }
    }

    case EpochPeriod.ShortSession:
    case EpochPeriod.LongSession: {
      const validationState = loadValidationState()

      switch (true) {
        case [IdentityStatus.Undefined, IdentityStatus.Invite].includes(
          identity.state
        ):
          return t(
            'Can not start validation session because you did not activate invite'
          )

        case [
          IdentityStatus.Candidate,
          IdentityStatus.Suspended,
          IdentityStatus.Zombie,
          IdentityStatus.Newbie,
          IdentityStatus.Verified,
          IdentityStatus.Human,
        ].includes(identity.state): {
          if (validationState) {
            const {
              done,
              context: {epoch: lastValidationEpoch},
            } = validationState

            const isValidated = [
              IdentityStatus.Newbie,
              IdentityStatus.Verified,
              IdentityStatus.Human,
            ].includes(identity.state)

            if (lastValidationEpoch === epoch)
              return done ? (
                t(`Wait for validation end`)
              ) : (
                <CurrentTaskLink href="/validation">
                  {t('Validate')}
                </CurrentTaskLink>
              )

            return isValidated
              ? t(
                  'Can not start validation session because you did not submit flips.'
                )
              : 'Starting your validation session...' // this is not normal thus not localized
          }
          return '...'
        }

        default:
          return '...'
      }
    }

    case EpochPeriod.FlipLottery:
      return t('Shuffling flips...')

    case EpochPeriod.AfterLongSession:
      return t(`Wait for validation end`)

    default:
      return '...'
  }
}

function CurrentTaskLink({href, ...props}) {
  return (
    <NextLink href={href} passHref>
      <Link color="white" _hover={{textDecoration: 'none'}} {...props} />
    </NextLink>
  )
}

export function Version({
  isForkAvailable,
  didActivateFork,
  didRejectFork,
  onResetForkVoting,
}) {
  const {t} = useTranslation()

  const [
    {
      nodeCurrentVersion,
      nodeRemoteVersion,
      nodeUpdating,
      nodeProgress,
      canUpdateNode,
      canUpdateClient,
      uiRemoteVersion,
      uiRelease,
    },
    {updateClient, updateNode},
  ] = useAutoUpdate()

  const releaseNote = useDisclosure()

  return (
    <Stack spacing="2">
      <Stack spacing="px" mx="2">
        <VersionText>
          {t('Client version: {{version}}', {
            version: global.appVersion,
            nsSeparator: '!!',
          })}
        </VersionText>
        <VersionText>
          {t('Node version: {{version}}', {
            version: nodeCurrentVersion,
            nsSeparator: '!!',
          })}
        </VersionText>
      </Stack>
      <Stack>
        {!canUpdateNode && canUpdateClient && (
          // Shows the release note; its Download opens the release page: the app installs nothing by itself.
          <UpdateButton version={uiRemoteVersion} onClick={releaseNote.onOpen}>
            {t('Update Client Version')}
          </UpdateButton>
        )}
        <ReleaseNoteDialog
          release={uiRelease}
          isOpen={releaseNote.isOpen}
          onClose={releaseNote.onClose}
          onDownload={updateClient}
        />

        {nodeUpdating && (
          <Text color="xwhite.085" mx={2}>
            {t('Updating...')}
          </Text>
        )}

        {canUpdateNode &&
          (!nodeProgress || nodeProgress.percentage === 100) && (
            // eslint-disable-next-line react/jsx-no-useless-fragment
            <>
              {isForkAvailable ? (
                // eslint-disable-next-line react/jsx-no-useless-fragment
                <>
                  {didActivateFork || !didRejectFork ? null : (
                    <UpdateButton
                      version={nodeRemoteVersion}
                      onClick={onResetForkVoting}
                    >
                      {t('Update Node Version')}
                    </UpdateButton>
                  )}
                </>
              ) : (
                <UpdateButton version={nodeRemoteVersion} onClick={updateNode}>
                  {t('Update Node Version')}
                </UpdateButton>
              )}
            </>
          )}
      </Stack>
    </Stack>
  )
}

export function VersionText(props) {
  return <Text color="xwhite.085" fontWeight={500} {...props} />
}

export function UpdateButton({version, children, ...props}) {
  return (
    <Button
      bg="surface"
      borderRadius="lg"
      px={4}
      py={2}
      minH={12}
      h="auto"
      whiteSpace="pre-wrap"
      _hover={{
        bg: 'xwhite.090',
      }}
      _disabled={{
        opacity: 0.5,
      }}
      {...props}
    >
      <Stack spacing="1/2">
        {/* The button is white in both themes. */}
        <Text color="panel" fontWeight={500}>
          {children}
        </Text>
        <Text color="panel" fontWeight={400}>
          {version}
        </Text>
      </Stack>
    </Button>
  )
}
