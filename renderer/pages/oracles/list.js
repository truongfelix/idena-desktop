import React from 'react'
import NextLink from 'next/link'
import {
  Button,
  Flex,
  Stack,
  Text,
  useToast,
  Wrap,
  WrapItem,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {useMachine} from '@xstate/react'
import {
  IconLink,
  FloatDebug,
  HDivider,
  Toast,
  VDivider,
  Page,
} from '../../shared/components/components'
import {
  VotingCardSkeleton,
  VotingSkeleton,
  ScrollToTop,
  VotingFilter,
} from '../../screens/oracles/votings/components'
import {useEpochState} from '../../shared/providers/epoch-context'
import {useIdentityState} from '../../shared/providers/identity-context'
import {eitherState} from '../../shared/utils/utils'
import {VotingListFilter} from '../../screens/oracles/votings/types'
import {
  humanError,
  mapVotingStatus,
  votingStatuses,
} from '../../screens/oracles/votings/utils'
import {OraclesSectionHeader} from '../../screens/oracles/section-header'
import Layout from '../../shared/components/layout'
import {EmptyState, ErrorState} from '../../shared/components/states'
import {PrimaryButton, OutlineButton} from '../../shared/components/button'
import {useChainState} from '../../shared/providers/chain-context'
import {IdentityStatus} from '../../shared/types'
import {useVotingNotification} from '../../shared/providers/voting-notification-context'
import {
  OracleIcon,
  PlusSolidIcon,
  UserIcon,
} from '../../shared/components/icons'
import {CountBadge} from '../../shared/components/count-badge'
import {votingListMachine} from '../../screens/oracles/votings/voting-list-machine'
import {LaunchVotingDrawer} from '../../screens/oracles/votings/launch-drawers'
import {VotingCard} from '../../screens/oracles/votings/voting-card'

export default function VotingListPage() {
  const {t} = useTranslation()

  const toast = useToast()

  const pageRef = React.useRef()

  const {offline, syncing} = useChainState()
  const {address, state} = useIdentityState()
  const {epoch} = useEpochState() ?? {epoch: -1}

  const [, {resetLastVotingTimestamp}] = useVotingNotification()

  const [current, send] = useMachine(votingListMachine, {
    context: {epoch, address},
    actions: {
      onError: (context, {data: {message}}) => {
        toast({
          status: 'error',
          // eslint-disable-next-line react/display-name
          render: () => (
            <Toast title={humanError(message, context)} status="error" />
          ),
        })
      },
      onResetLastVotingTimestamp: resetLastVotingTimestamp,
    },
  })

  React.useEffect(() => {
    send('IDENTITY', {address, epoch})
  }, [address, epoch, send])

  const {votings, filter, statuses, continuationToken, startingVotingRef} =
    current.context

  const [{todoCount}] = useVotingNotification()

  return (
    <Layout syncing={syncing} offline={offline}>
      <Page ref={pageRef}>
        <OraclesSectionHeader />
        <Stack isInline spacing={20} w="full" flex={1}>
          <Stack spacing={8}>
            <VotingSkeleton isLoaded={!current.matches('preload')}>
              <Flex wrap="wrap" align="center" gap="2">
                <Button
                  variant="tab"
                  isActive={filter === VotingListFilter.Todo}
                  onClick={() => send('FILTER', {value: VotingListFilter.Todo})}
                >
                  {todoCount > 0 ? (
                    <Stack isInline spacing={1} align="center">
                      <Text as="span">{t('To Do')}</Text>
                      <CountBadge>{todoCount}</CountBadge>
                    </Stack>
                  ) : (
                    t('To Do')
                  )}
                </Button>
                <Button
                  variant="tab"
                  isActive={filter === VotingListFilter.Voting}
                  onClick={() =>
                    send('FILTER', {value: VotingListFilter.Voting})
                  }
                >
                  {t('Running')}
                </Button>
                <Button
                  variant="tab"
                  isActive={filter === VotingListFilter.Closed}
                  onClick={() =>
                    send('FILTER', {value: VotingListFilter.Closed})
                  }
                >
                  {t('Closed')}
                </Button>
                <Button
                  variant="tab"
                  isActive={filter === 'all'}
                  onClick={() => send('FILTER', {value: 'all'})}
                >
                  {t('All')}
                </Button>
                <VDivider />
                <Button
                  variant="tab"
                  isActive={filter === VotingListFilter.Own}
                  onClick={() => send('FILTER', {value: VotingListFilter.Own})}
                >
                  <Stack isInline>
                    <UserIcon boxSize="4" />
                    <Text>{t('My votings')}</Text>
                  </Stack>
                </Button>
              </Flex>
            </VotingSkeleton>
            <Stack spacing={6} w="md" flex={1}>
              {current.matches('failure') && (
                <ErrorState
                  title={t('The votings could not be read from your node.')}
                  error={current.context.errorMessage}
                  isRetrying={current.matches('failure.retrying')}
                  onRetry={() => send('RETRY')}
                />
              )}

              {eitherState(current, 'loading.late') &&
                Array.from({length: 5}).map((_, idx) => (
                  <VotingCardSkeleton key={idx} />
                ))}

              {current.matches('loaded') && address && votings.length === 0 && (
                <EmptyState
                  icon={OracleIcon}
                  title={
                    filter === VotingListFilter.Own
                      ? t(`There are no votings yet.`)
                      : t(`There are no votings for you`)
                  }
                  description={
                    filter === VotingListFilter.Own ||
                    [
                      IdentityStatus.Newbie,
                      IdentityStatus.Verified,
                      IdentityStatus.Human,
                    ].includes(state)
                      ? t(
                          'A voting asks validated people a question about a fact, and pays the ones who answer with the majority.'
                        )
                      : t(
                          `There are no votings for you because your status is not validated.`
                        )
                  }
                >
                  <NextLink href="/oracles/new">
                    <PrimaryButton>{t('Create new voting')}</PrimaryButton>
                  </NextLink>
                </EmptyState>
              )}

              {current.matches('loaded') &&
                votings.map(({id, ref}, idx) => (
                  <Stack key={id} spacing={6}>
                    <VotingCard votingRef={ref} />
                    {idx < votings.length - 1 && <HDivider mt={0} mb={0} />}
                  </Stack>
                ))}

              {current.matches('loaded') && continuationToken && (
                <OutlineButton
                  alignSelf="center"
                  isLoading={current.matches('loaded.loadingMore')}
                  loadingText={t('Loading')}
                  onClick={() => send('LOAD_MORE')}
                >
                  {t('Load more votings')}
                </OutlineButton>
              )}
            </Stack>
          </Stack>
          <VotingSkeleton
            isLoaded={!current.matches('preload')}
            flexShrink={0}
            w={48}
          >
            <Stack spacing={8} align="flex-start" w={48}>
              <IconLink
                href="/oracles/new"
                icon={<PlusSolidIcon boxSize="5" />}
                ml={-2}
              >
                {t('New voting')}
              </IconLink>
              <Stack>
                <Text fontWeight={500}>{t('Tags')}</Text>
                {!current.matches('preload') && (
                  <Wrap spacing={2}>
                    {votingStatuses(filter).map((status) => (
                      <WrapItem key={status}>
                        <VotingFilter
                          isChecked={statuses.includes(status)}
                          status={status}
                          cursor="pointer"
                          onClick={() => {
                            send('TOGGLE_STATUS', {value: status})
                          }}
                        >
                          {t(mapVotingStatus(status))}
                        </VotingFilter>
                      </WrapItem>
                    ))}
                  </Wrap>
                )}
              </Stack>
            </Stack>
          </VotingSkeleton>
        </Stack>

        {startingVotingRef && (
          <LaunchVotingDrawer votingService={startingVotingRef} />
        )}

        <ScrollToTop scrollableRef={pageRef}>{t('Back to top')}</ScrollToTop>

        {global.isDev && <FloatDebug>{current.value}</FloatDebug>}
      </Page>
    </Layout>
  )
}
