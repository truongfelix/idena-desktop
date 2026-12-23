/* eslint-disable react/prop-types */
import Link from 'next/link'
import {useRouter} from 'next/router'
import {useTranslation} from 'react-i18next'
import {useActor} from '@xstate/react'
import {Box, Stack, Text, Flex, Divider} from '@chakra-ui/react'
import {toLocaleDna, eitherState} from '../../../shared/utils/utils'
import {Avatar, Tooltip} from '../../../shared/components/components'
import {VotingStatus} from '../../../shared/types'
import {VotingBadge, VotingStatusBadge} from './components'
import {PrimaryButton} from '../../../shared/components/button'
import {
  hasWinner,
  viewVotingHref,
  votingFinishDate,
  mapVotingStatus,
  sumAccountableVotes,
  isKnownAmount,
} from './utils'
import {
  StarIcon,
  UserIcon,
  UserTickIcon,
} from '../../../shared/components/icons'
import {useFormatDna} from '../../../shared/hooks/hooks'
import {VotingResult} from './voting-result'

export function VotingCard({votingRef, ...props}) {
  const router = useRouter()

  const {t, i18n} = useTranslation()

  const [current, send] = useActor(votingRef)

  const {
    id,
    title,
    desc,
    contractHash,
    status,
    startDate,
    votingDuration,
    publicVotingDuration,
    finishDate = votingFinishDate({
      startDate,
      votingDuration,
      publicVotingDuration,
    }),
    votes = [],
    voteProofsCount,
    prevStatus,
    votingMinPayment,
    winnerThreshold,
    quorum,
    committeeSize,
    isOracle,
    totalReward,
    estimatedTotalReward,
    isNew,
  } = current.context

  const formatPrizePool = useFormatDna({
    maximumFractionDigits: 4,
  })

  const viewHref = viewVotingHref(id)

  const isMining = eitherState(current, 'mining')

  const sameString = (a) => (b) => a?.toLowerCase() === b?.toLowerCase()

  const eitherIdleState = (...states) =>
    eitherState(current, ...states.map((s) => `idle.${s}`.toLowerCase())) ||
    states.some(sameString(status)) ||
    (isMining && states.some(sameString(prevStatus)))

  const isClosed = eitherIdleState(
    VotingStatus.Archived,
    VotingStatus.Terminated
  )

  const prize = isClosed ? totalReward : estimatedTotalReward

  return (
    <Box position="relative" {...props}>
      {isNew && (
        <Box
          bg="gray.50"
          rounded="lg"
          position="absolute"
          top="-4"
          left="-4"
          right="-4"
          bottom="-4"
          opacity={0.5}
          zIndex="base"
        />
      )}
      <Box position="relative" zIndex={1}>
        <Stack isInline spacing={2} mb={3} align="center">
          <VotingStatusBadge status={status}>
            {t(mapVotingStatus(status))}
          </VotingStatusBadge>
          <VotingBadge
            align="center"
            bg="gray.50"
            color="muted"
            cursor="pointer"
            pl="0.5"
            onClick={() => {
              router.push(viewHref)
            }}
          >
            <Avatar
              address={contractHash}
              bg="surface"
              borderColor="brandGray.016"
              borderWidth="1px"
              borderRadius="full"
              w={5}
              h={5}
              mr={1}
            />
            <Text as="span">{contractHash}</Text>
          </VotingBadge>
        </Stack>
        <Link href={viewHref}>
          <Text
            isTruncated
            fontSize="base"
            fontWeight={500}
            cursor="pointer"
            mb={2}
          >
            {title}
          </Text>
        </Link>
        <Text isTruncated color="muted" mb={4}>
          {desc}
        </Text>
        {eitherIdleState(
          VotingStatus.Archived,
          VotingStatus.Terminated,
          VotingStatus.Counting
        ) && (
          <Stack spacing={2} mb={6}>
            <Text color="muted" fontSize="sm">
              {t('Results')}
            </Text>
            <VotingResult votingService={votingRef} />
          </Stack>
        )}
        {(isKnownAmount(prize) || !isClosed) && (
          <Stack
            isInline
            spacing={2}
            align="center"
            bg="orange.010"
            borderColor="orange.050"
            borderWidth="1px"
            borderRadius="md"
            py={2}
            px={3}
            mb={6}
          >
            <StarIcon boxSize="5" color="white" />
            {isKnownAmount(prize) && (
              <Text fontWeight={500}>
                {isClosed ? t('Oracles rewards paid') : t('Prize pool')}:{' '}
                {formatPrizePool(prize)}
              </Text>
            )}
            {!isClosed && (
              <Text color="orange.text">
                {Number(votingMinPayment) > 0
                  ? t(`Lock {{amount}} for voting`, {
                      amount: toLocaleDna(i18n.language)(votingMinPayment),
                    })
                  : t('Free voting')}
              </Text>
            )}
          </Stack>
        )}
        <Flex justify="space-between" align="center">
          <Stack isInline spacing={2}>
            {eitherIdleState(VotingStatus.Pending) && (
              <PrimaryButton
                isDisabled={isMining}
                loadingText={t('Launching')}
                onClick={() => {
                  send('REVIEW_START_VOTING')
                }}
              >
                {t('Launch')}
              </PrimaryButton>
            )}

            {eitherIdleState(VotingStatus.Open) &&
              (isOracle ? (
                <PrimaryButton onClick={() => router.push(viewHref)}>
                  {t('Vote')}
                </PrimaryButton>
              ) : (
                <Tooltip
                  label={t(
                    'This vote is not available to you. Only validated identities randomly selected to the committee can vote.'
                  )}
                  placement="top"
                  zIndex="tooltip"
                >
                  {/* TODO: pretending to be a Box until https://github.com/chakra-ui/chakra-ui/pull/2272 caused by https://github.com/facebook/react/issues/11972 */}
                  <PrimaryButton as={Box} isDisabled>
                    {t('Vote')}
                  </PrimaryButton>
                </Tooltip>
              ))}
            {eitherIdleState(
              VotingStatus.Voted,
              VotingStatus.Archived,
              VotingStatus.Terminated,
              VotingStatus.Counting,
              VotingStatus.CanBeProlonged
            ) && (
              <PrimaryButton onClick={() => router.push(viewHref)}>
                {t('View')}
              </PrimaryButton>
            )}
          </Stack>
          {!eitherIdleState(VotingStatus.Pending) && (
            <Stack isInline spacing={3}>
              <Text>
                <Text as="span" color="muted">
                  {t('Deadline')}:
                </Text>{' '}
                <Text as="span">
                  {new Date(finishDate).toLocaleString(i18n.language, {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </Text>
              </Text>
              <Divider
                orientation="vertical"
                borderColor="gray.300"
                borderLeft="1px"
              />
              <Stack isInline spacing={2} align="center">
                {eitherIdleState(
                  VotingStatus.Archived,
                  VotingStatus.Terminated
                ) &&
                hasWinner({
                  votes,
                  votesCount: voteProofsCount,
                  winnerThreshold,
                  quorum,
                  committeeSize,
                }) ? (
                  <UserTickIcon boxSize="4" color="muted" />
                ) : (
                  <UserIcon boxSize="4" color="muted" />
                )}

                <Text as="span">
                  {t('{{count}} votes', {
                    count: eitherIdleState(
                      VotingStatus.Pending,
                      VotingStatus.Open,
                      VotingStatus.Voting,
                      VotingStatus.Voted,
                      VotingStatus.CanBeProlonged
                    )
                      ? voteProofsCount
                      : sumAccountableVotes(votes),
                  })}{' '}
                  {eitherIdleState(VotingStatus.Counting) &&
                    t('out of {{count}}', {count: voteProofsCount})}
                </Text>
              </Stack>
            </Stack>
          )}
        </Flex>
      </Box>
    </Box>
  )
}
