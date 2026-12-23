/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {
  Box,
  Button,
  HStack,
  IconButton,
  Slider,
  SliderFilledTrack,
  SliderThumb,
  SliderTrack,
  Text,
} from '@chakra-ui/react'
import {playTime} from '../voice'
import {PauseIcon, PlayIcon} from './icons'
import {LINK, MUTED} from './theme'

const stop = (e) => e.stopPropagation()

let playing = null
/** One player at a time: the one that starts pauses the other. */
export function playAlone(element) {
  if (playing && playing !== element) playing.pause()
  playing = element
}

/** Gives the keyboard's place to `element` when the button it was on is gone: the ▶ the player takes the place of. */
export function takeLostFocus(element) {
  if (document.activeElement === document.body)
    element?.focus({preventScroll: true})
}

const SPEEDS = [1, 1.5, 2]

/**
 * A sound: play or pause, where it is (moved with the pointer or the arrows), its length and its speed. `autoPlay`: it
 * was asked for by a click, it starts once its length is known.
 */
export function AudioPlayer({src, autoPlay = false}) {
  const {t} = useTranslation()
  const ref = React.useRef()
  const buttonRef = React.useRef()
  const [isPlaying, setIsPlaying] = React.useState(false)
  const [refused, setRefused] = React.useState(false)
  const [at, setAt] = React.useState(0)
  const [length, setLength] = React.useState(0)
  const [speed, setSpeed] = React.useState(1)
  const [isMeasured, setIsMeasured] = React.useState(false)

  // A recording has no length written in it (Infinity): asked for its far end, the browser finds it.
  const measuring = React.useRef(false)
  const readLength = () => {
    const {duration} = ref.current
    if (Number.isFinite(duration)) {
      setLength(duration)
      setIsMeasured(true)
      if (measuring.current) {
        measuring.current = false
        ref.current.currentTime = 0
      }
    } else if (!measuring.current) {
      measuring.current = true
      ref.current.currentTime = Number.MAX_SAFE_INTEGER
    }
  }
  React.useEffect(() => {
    if (!autoPlay || !isMeasured) return
    takeLostFocus(buttonRef.current)
    ref.current.play()?.catch((error) => {
      // Paused at once by another player: it can still be played.
      if (error?.name !== 'AbortError') setRefused(true)
    })
  }, [autoPlay, isMeasured])
  React.useEffect(() => {
    if (ref.current) ref.current.playbackRate = speed
  }, [speed, isPlaying])
  React.useEffect(() => {
    const element = ref.current
    return () => {
      if (playing === element) playing = null
    }
  }, [])

  const toggle = () => {
    if (isPlaying) ref.current.pause()
    else ref.current.play()?.catch(() => setRefused(true))
  }
  return (
    <HStack
      spacing={3}
      w="full"
      maxW="400px"
      minW="280px"
      bg="gray.50"
      borderWidth={1}
      borderColor="gray.300"
      rounded="full"
      pl={1.5}
      pr={3}
      py={1.5}
      cursor="default"
      onClick={stop}
    >
      <Box
        as="audio"
        ref={ref}
        src={src}
        preload="metadata"
        display="none"
        onLoadedMetadata={readLength}
        onDurationChange={readLength}
        onTimeUpdate={() => {
          if (!measuring.current) setAt(ref.current.currentTime)
        }}
        onPlay={() => {
          playAlone(ref.current)
          setIsPlaying(true)
        }}
        onPause={() => setIsPlaying(false)}
        onError={() => setRefused(true)}
      />
      <IconButton
        ref={buttonRef}
        isRound
        size="sm"
        colorScheme="blue"
        isDisabled={refused}
        aria-label={isPlaying ? t('Pause') : t('Play')}
        title={isPlaying ? t('Pause') : t('Play')}
        icon={isPlaying ? <PauseIcon /> : <PlayIcon />}
        onClick={toggle}
      />
      {refused ? (
        <Text fontSize="sm" color={MUTED}>
          {t('This computer cannot play this sound.')}
        </Text>
      ) : (
        <>
          <Slider
            aria-label={t('Position in the sound')}
            focusThumbOnChange={false}
            flex={1}
            min={0}
            max={length || 1}
            step={0.1}
            value={Math.min(at, length || 1)}
            isDisabled={!length}
            onChange={(value) => {
              ref.current.currentTime = value
              setAt(value)
            }}
          >
            <SliderTrack bg="gray.100">
              <SliderFilledTrack bg={LINK} />
            </SliderTrack>
            <SliderThumb boxSize={3} bg={LINK} />
          </Slider>
          <Text
            fontSize="sm"
            color={MUTED}
            whiteSpace="nowrap"
            sx={{fontVariantNumeric: 'tabular-nums'}}
          >
            {at > 0
              ? `${playTime(at * 1000)} / ${playTime(length * 1000)}`
              : playTime(length * 1000)}
          </Text>
          <Button
            variant="ghost"
            size="xs"
            rounded="full"
            minW={9}
            color={MUTED}
            aria-label={t('Speed')}
            title={t('Speed')}
            onClick={() =>
              setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])
            }
          >
            {speed}×
          </Button>
        </>
      )}
    </HStack>
  )
}
