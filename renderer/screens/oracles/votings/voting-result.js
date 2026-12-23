/* eslint-disable react/prop-types */
import {useActor} from '@xstate/react'
import {Box, Stack, Text, Flex} from '@chakra-ui/react'
import {
  eitherState,
  toPercent,
  areSameCaseInsensitive,
} from '../../../shared/utils/utils'
import {VotingStatus} from '../../../shared/types'
import {hasWinner, sumAccountableVotes} from './utils'
import {OkIcon} from '../../../shared/components/icons'

export function VotingResult({votingService, ...props}) {
  const [current] = useActor(votingService)

  const {
    status,
    options,
    votes = options.map(({id}) => ({option: id, count: 0})),
    voteProofsCount,
    winnerThreshold,
    committeeSize,
    quorum,
    selectedOption = -1,
    finishCountingDate,
  } = current.context

  const didDetermineWinner = hasWinner({
    votes,
    votesCount: voteProofsCount,
    winnerThreshold,
    quorum,
    committeeSize,
    finishCountingDate,
  })

  const eitherIdleState = (...states) =>
    eitherState(current, ...states.map((s) => `idle.${s}`.toLowerCase())) ||
    states.some((s) => areSameCaseInsensitive(status, s))

  const max = Math.max(...votes.map(({count}) => count))

  return (
    <Stack {...props}>
      {options.map(({id, value}) => {
        const currentValue = votes.find((v) => v.option === id)?.count ?? 0
        return (
          <VotingResultBar
            key={id}
            label={value}
            value={currentValue}
            max={max}
            isMine={id === selectedOption}
            didVote={selectedOption > -1}
            isWinner={
              eitherIdleState(VotingStatus.Archived, VotingStatus.Terminated) &&
              didDetermineWinner &&
              currentValue === max
            }
            votesCount={sumAccountableVotes(votes)}
          />
        )
      })}
    </Stack>
  )
}

function VotingResultBar({
  label,
  value,
  max,
  isMine,
  isWinner,
  votesCount,
  didVote,
  ...props
}) {
  const percentage = value / max

  return (
    <Flex
      align="center"
      justify="space-between"
      textTransform="capitalize"
      position="relative"
      px={2}
      h={6}
      w="full"
      {...props}
    >
      <Box
        borderRadius="md"
        bg={isWinner ? 'blue.012' : 'gray.50'}
        h={6}
        width={percentage > 0 ? `${percentage * 100}%` : 2}
        position="absolute"
        left={0}
        top={0}
        bottom={0}
        zIndex="base"
      />
      <Stack isInline spacing={2} align="center" zIndex={1}>
        {didVote && (
          <Flex
            align="center"
            justify="center"
            bg={isMine ? 'blue.solid' : 'transparent'}
            borderRadius="full"
            borderWidth={isMine ? 0 : '4px'}
            borderColor="gray.100"
            color="white"
            w={4}
            h={4}
          >
            {isMine && <OkIcon boxSize="3" />}
          </Flex>
        )}
        <Text isTruncated maxW="sm" title={label.length > 50 ? label : ''}>
          {label}
        </Text>
      </Stack>
      <Text fontWeight={500} textTransform="initial" zIndex={1}>
        {votesCount === 0
          ? toPercent(0)
          : toPercent(value / Number(votesCount))}{' '}
        ({value})
      </Text>
    </Flex>
  )
}
