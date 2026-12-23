/* eslint-disable react/prop-types */
import React, {useEffect} from 'react'
import {Box, Stack, Text, Button} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import dayjs from 'dayjs'
import durationPlugin from 'dayjs/plugin/duration'
import {rem} from '../../../shared/theme'
import {ClockIcon} from '../../../shared/components/icons'
import {useTimer} from '../../../shared/hooks/use-timer'
import {adjustDurationInSeconds} from '../utils'

dayjs.extend(durationPlugin)

export function FlipWordsTimer({validationStart, duration, onSkip}) {
  const {t} = useTranslation()
  const adjustedDuration = React.useMemo(
    () => adjustDurationInSeconds(validationStart, duration) * 1000,
    [duration, validationStart]
  )

  const [{remaining}, {reset}] = useTimer(adjustedDuration)

  useEffect(() => {
    reset(adjustedDuration)
  }, [adjustedDuration, reset])

  return remaining > 0 ? (
    <Box style={{fontVariantNumeric: 'tabular-nums', minWidth: rem(37)}}>
      <Text color="gray.500" fontSize="md" fontWeight={500}>
        {dayjs.duration(remaining).format('mm:ss')}
      </Text>
    </Box>
  ) : (
    <Button
      variant="outline"
      borderColor="gray.200"
      color="gray.500"
      onClick={() => onSkip?.()}
      _active={{
        bg: 'unset',
      }}
    >
      {t('Skip')}
    </Button>
  )
}

export function ValidationTimer({validationStart, duration, color}) {
  const adjustedDuration = React.useMemo(
    () => adjustDurationInSeconds(validationStart, duration) * 1000,
    [duration, validationStart]
  )

  return (
    <Timer>
      <TimerIcon color="red.500" />
      <TimerClock duration={adjustedDuration} color={color} />
    </Timer>
  )
}

export function Timer(props) {
  return (
    <Stack
      isInline
      align="center"
      bg="red.024"
      borderRadius={16}
      px={2}
      pr={3}
      py="3/2"
      {...props}
    />
  )
}

export function TimerIcon(props) {
  return <ClockIcon boxSize={5} {...props} />
}

export function TimerClock({duration, color}) {
  const [{remaining, isStopped, isRunning}, {reset}] = useTimer(duration)

  React.useEffect(() => {
    reset(duration)
  }, [duration, reset])

  return (
    <Box style={{fontVariantNumeric: 'tabular-nums', minWidth: 37}}>
      <Text color={color ?? 'red.500'} fontSize="md" fontWeight={600}>
        {isStopped && '00:00'}
        {isRunning && dayjs.duration(remaining).format('mm:ss')}
      </Text>
    </Box>
  )
}
