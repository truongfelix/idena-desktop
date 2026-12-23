/* eslint-disable react/prop-types */
import {useEffect, useState} from 'react'
import {Box, Flex, Tooltip} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {RelevanceType} from '../../../shared/types'
import {
  DeleteIcon,
  NewStarIcon,
  TickIcon,
} from '../../../shared/components/icons'
import {Spinner} from './spinner'
import {FlipImage} from './flip-parts'

const thumbBorderWidth = 2

const thumbMargin = 4

const thumbWidth = 32

const totalThumbWidth = thumbBorderWidth * 2 + thumbMargin * 2 + thumbWidth

export function ThumbnailList({currentIndex, ...props}) {
  return (
    <Flex
      align="center"
      minH={12}
      position="relative"
      zIndex={1}
      transform={`translateX(50%) translateX(-${
        totalThumbWidth * (currentIndex + 1 / 2)
      }px)`}
      transition="transform .3s ease-out"
      {...props}
    />
  )
}

export function Thumbnail({
  number,
  images,
  fetched,
  decoded,
  failed,
  option,
  relevance,
  isCurrent,
  isBest,
  onPick,
}) {
  const {t} = useTranslation()

  const isQualified = !!relevance
  const hasIrrelevantWords = relevance === RelevanceType.Irrelevant

  const [bestRewardTooltipShowed, setBestRewardTooltipShowed] = useState(false)
  const [bestRewardTooltipOpen, setBestRewardTooltipOpen] = useState(false)
  useEffect(() => {
    if (isBest && isCurrent && !bestRewardTooltipShowed) {
      setBestRewardTooltipOpen(true)
      setBestRewardTooltipShowed(true)
    }
  }, [isBest, isCurrent, bestRewardTooltipShowed])
  useEffect(() => {
    if (!isCurrent || !isBest) {
      setBestRewardTooltipOpen(false)
    }
    if (bestRewardTooltipOpen) {
      setTimeout(() => {
        setBestRewardTooltipOpen(false)
      }, 5000)
    }
  }, [bestRewardTooltipOpen, isBest, isCurrent])

  // What the small picture shows, in words.
  const label = [
    t('Flip {{number}}', {number}),
    ((fetched && !decoded) || failed) && t('Failed flip'),
    option && t('Answered'),
    relevance === RelevanceType.Relevant && t('Approved'),
    hasIrrelevantWords && t('Reported'),
    isBest && t('Best flip'),
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <ThumbnailHolder
      aria-label={label}
      aria-current={isCurrent}
      isCurrent={isCurrent}
      isBest={isBest}
      borderColor={
        // eslint-disable-next-line no-nested-ternary
        isCurrent
          ? // eslint-disable-next-line no-nested-ternary
            isQualified
            ? hasIrrelevantWords
              ? 'red.500'
              : 'blue.500'
            : 'blue.500'
          : 'transparent'
      }
      onClick={onPick}
    >
      {((fetched && !decoded) || failed) && <FailedThumbnail />}
      {!fetched && !failed && <LoadingThumbnail />}
      {fetched && decoded && (
        <>
          {(option || isQualified) && (
            <ThumbnailOverlay
              option={option}
              isQualified={isQualified}
              hasIrrelevantWords={hasIrrelevantWords}
            />
          )}
          <Flex
            justify="center"
            align={['flex-end', 'flex-start']}
            w="100%"
            h="100%"
            position="absolute"
          >
            <Box>
              <Tooltip
                isOpen={bestRewardTooltipOpen}
                label={t(
                  'This flip will be rewarded with an 8x reward if other members also mark it as the best'
                )}
                fontSize="mdx"
                fontWeight={400}
                mb={2}
                px={3}
                py="10px"
                placement="top-start"
                openDelay={100}
                hasArrow
              >
                {' '}
              </Tooltip>
            </Box>
          </Flex>
          <FlipImage
            src={images[0]}
            objectFit="cover"
            border={isCurrent ? 'transparent' : 'solid 1px rgb(83 86 92 /0.16)'}
            borderRadius="xl"
            height={8}
            width={8}
          />
        </>
      )}
    </ThumbnailHolder>
  )
}

function ThumbnailHolder({isCurrent, isBest, children, ...props}) {
  return (
    <Flex
      as="button"
      type="button"
      justify="center"
      align="center"
      outline="none"
      _focusVisible={{boxShadow: 'outline'}}
      borderWidth={thumbBorderWidth}
      borderColor={isCurrent ? 'blue.500' : 'transparent'}
      borderRadius="xl"
      {...props}
    >
      <Flex
        justify="center"
        align="center"
        h={8}
        w={8}
        m={1}
        position="relative"
      >
        {isBest && (
          <Flex
            position="absolute"
            top="-8px"
            right="-8px"
            w={5}
            h={5}
            align="center"
            justify="center"
            borderRadius="50%"
            backgroundColor="white"
            zIndex={2}
          >
            <NewStarIcon w={2} h={2} color="white" />
          </Flex>
        )}
        {children}
      </Flex>
    </Flex>
  )
}

function LoadingThumbnail() {
  return <Spinner />
}

function FailedThumbnail() {
  return (
    <Flex
      justify="center"
      align="center"
      position="absolute"
      top={0}
      left={0}
      right={0}
      bottom={0}
      bg="rgb(89 89 89 / 0.95)"
      borderRadius="xl"
    >
      <DeleteIcon boxSize="5" color="white" />
    </Flex>
  )
}

function ThumbnailOverlay({option, isQualified, hasIrrelevantWords}) {
  return (
    <Flex
      justify="center"
      align="center"
      position="absolute"
      top={0}
      left={0}
      right={0}
      bottom={0}
      zIndex={1}
      bg={
        // eslint-disable-next-line no-nested-ternary
        isQualified
          ? hasIrrelevantWords
            ? 'red.090'
            : 'blue.090'
          : 'rgb(150 153 158 / 0.8)'
      }
      borderRadius="xl"
    >
      {option && <TickIcon boxSize="5" color="white" />}
    </Flex>
  )
}
