/* eslint-disable react/prop-types */
/* eslint-disable no-nested-ternary */
import {useTranslation} from 'react-i18next'
import {useActor} from '@xstate/react'
import {
  Box,
  Stack,
  Text,
  Flex,
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverArrow,
  PopoverHeader,
  PopoverBody,
} from '@chakra-ui/react'
import dayjs from 'dayjs'
import {eitherState} from '../../../shared/utils/utils'
import {VotingStatus} from '../../../shared/types'
import {InfoButton} from '../../../shared/components/button'
import {hasWinner, hasQuorum} from './utils'

export function VotingPhase({canFinish, canProlong, canTerminate, service}) {
  const {t} = useTranslation()

  const [current] = useActor(service)

  const {
    createDate,
    startDate,
    finishDate,
    finishCountingDate,
    votes = [],
    votesCount,
    voteProofsCount,
    winnerThreshold,
    quorum,
    committeeSize,
    estimatedTerminationTime,
    terminationTime,
  } = current.context

  const eitherIdleState = (...states) =>
    eitherState(current, ...states.map((s) => `idle.${s}`.toLowerCase()))

  const didDetermineWinner = hasWinner({
    votes,
    votesCount: voteProofsCount,
    winnerThreshold,
    quorum,
    committeeSize,
    finishCountingDate,
  })

  const didReachQuorum = hasQuorum({votesCount, quorum, committeeSize})

  // eslint-disable-next-line no-nested-ternary
  const [nextPhaseLabel, nextPhaseDate] = eitherIdleState(
    VotingStatus.Deploying,
    VotingStatus.Pending,
    VotingStatus.Starting
  )
    ? [t('Start voting'), startDate]
    : // eslint-disable-next-line no-nested-ternary
    eitherIdleState(VotingStatus.Open, VotingStatus.Voting, VotingStatus.Voted)
    ? [t('End voting'), finishDate]
    : // eslint-disable-next-line no-nested-ternary
    eitherIdleState(
        VotingStatus.Counting,
        VotingStatus.Prolonging,
        VotingStatus.Finishing
      )
    ? // eslint-disable-next-line no-nested-ternary
      dayjs().isBefore(finishCountingDate)
      ? [t('End counting'), finishCountingDate]
      : // eslint-disable-next-line no-nested-ternary
      didReachQuorum
      ? [
          // eslint-disable-next-line no-nested-ternary
          didDetermineWinner
            ? canTerminate
              ? t('Waiting for rewards distribution or termination')
              : t('Waiting for rewards distribution')
            : canTerminate
            ? t('Waiting for refunds or termination')
            : t('Waiting for refunds'),
          null,
        ]
      : // eslint-disable-next-line no-nested-ternary
      canProlong
      ? [
          canTerminate
            ? t('Waiting for prolongation or termination')
            : t('Waiting for prolongation'),
          null,
        ]
      : canTerminate
      ? [t('Waiting for termination'), null]
      : []
    : // eslint-disable-next-line no-nested-ternary
    eitherIdleState(VotingStatus.CanBeProlonged)
    ? [canFinish ? t('End counting') : t('Waiting for prolongation'), null]
    : // eslint-disable-next-line no-nested-ternary
    eitherIdleState(VotingStatus.Archived, VotingStatus.Terminating)
    ? [t('Waiting for termination'), estimatedTerminationTime]
    : eitherIdleState(VotingStatus.Terminated)
    ? [t('Terminated'), terminationTime]
    : []

  return (
    <Flex align="center" justify="space-between">
      <Box fontWeight={500}>
        <Text color="muted">{nextPhaseLabel}</Text>
        {nextPhaseDate && (
          <Text>
            {new Date(nextPhaseDate).toLocaleString()}
            {eitherIdleState(
              VotingStatus.Open,
              VotingStatus.Voted,
              VotingStatus.Counting
            ) && <Text as="span"> ({dayjs().to(nextPhaseDate)})</Text>}
          </Text>
        )}
      </Box>
      <Popover placement="top">
        <PopoverTrigger>
          <InfoButton aria-label={t('Voting timeline')} display="inline-flex" />
        </PopoverTrigger>
        <PopoverContent
          bg="graphite.500"
          border="none"
          zIndex="popover"
          w="2xs"
          px={4}
          py={2}
          pb={4}
        >
          <PopoverArrow bg="graphite.500" />
          <PopoverHeader borderBottom="none" p={0} mb={3}>
            <Text color="white" fontWeight={500}>
              {t('Voting timeline')}
            </Text>
          </PopoverHeader>
          <PopoverBody p={0}>
            <Stack spacing="10px" fontSize="sm">
              <VotingPhase.ListItem
                isActive={false}
                label={t('Created')}
                value={new Date(createDate).toLocaleString()}
              />
              <VotingPhase.ListItem
                isActive={eitherIdleState(VotingStatus.Pending)}
                label={t('Start voting')}
                value={
                  eitherIdleState(VotingStatus.Pending)
                    ? '--'
                    : new Date(startDate).toLocaleString()
                }
              />
              <VotingPhase.ListItem
                isActive={eitherIdleState(
                  VotingStatus.Pending,
                  VotingStatus.Open,
                  VotingStatus.Voted
                )}
                label={t('End voting')}
                value={
                  eitherIdleState(VotingStatus.Pending)
                    ? '--'
                    : new Date(finishDate).toLocaleString()
                }
              />
              <VotingPhase.ListItem
                isActive={eitherIdleState(
                  VotingStatus.Pending,
                  VotingStatus.Open,
                  VotingStatus.Voted,
                  VotingStatus.Counting
                )}
                label={t('End counting')}
                value={
                  eitherIdleState(VotingStatus.Pending)
                    ? '--'
                    : new Date(finishCountingDate).toLocaleString()
                }
              />
            </Stack>
          </PopoverBody>
        </PopoverContent>
      </Popover>
    </Flex>
  )
}

VotingPhase.ListItem = VotingMilestoneListItem

export function VotingMilestoneListItem({label, value, isActive, ...props}) {
  const colorScheme = isActive
    ? {
        bg: 'xwhite.016',
        borderColor: 'gray.100',
        color: 'white',
      }
    : {
        bg: 'transparent',
        borderColor: 'xwhite.040',
        color: 'white',
      }

  return (
    <Flex justify="space-between" color="white" {...props}>
      <Stack isInline spacing={2} align="center">
        <Box
          {...colorScheme}
          borderRadius="full"
          borderWidth="1px"
          w="10px"
          h="10px"
        />
        <Text opacity={isActive ? 1 : 0.4}>{label}</Text>
      </Stack>
      <Text ml="auto" opacity={isActive ? 1 : 0.4}>
        {value}
      </Text>
    </Flex>
  )
}
