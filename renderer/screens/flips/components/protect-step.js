/* eslint-disable react/prop-types */
import React, {useEffect} from 'react'
import {
  Image,
  Text,
  Box,
  Flex,
  Stack,
  Radio,
  RadioGroup,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {randomNoiseEffects} from '../noise'
import {NoiseControls} from './noise-controls'
import {resizeImageToDataUrl} from '../../../shared/utils/image-canvas'
import {Tooltip} from '../../../shared/components/components'
import {FlatCycleIcon} from '../../../shared/components/icons'
import {
  useSettingsDispatch,
  useSettingsState,
} from '../../../shared/providers/settings-context'
import {
  adversarialSearchNeeded,
  adversarialSourceChoice,
  adversarialSources,
} from '../adversarial'
import {protectFlipImage} from '../protection'
import {FlipImageList, SelectableItem, FlipImageListItem} from './image-list'
import {
  FlipStep,
  FlipStepHeader,
  FlipStepTitle,
  FlipStepSubtitle,
} from './master'
import {getAdversarialImage} from '../adversarial-image'

export function FlipProtectStep({
  originalOrder,
  images,
  protectedImages,
  adversarialImages,
  adversarialImage,
  noise,
  adversarialImageId,
  didShowShuffleAdversarial,
  onProtecting,
  onProtectFailed,
  onProtectImage,
  onChangeAdversarial,
  onShowAdversarialShuffle,
  onLoadSearchPictures,
}) {
  const {t} = useTranslation()
  const BLANK_IMAGE_DATAURL =
    'data:image/png;base64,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'

  const [currentIndex, setCurrentIdx] = React.useState(0)

  const {flipAdversarialSource} = useSettingsState()
  const {setFlipAdversarialSource} = useSettingsDispatch()
  const adversarialSource = adversarialSourceChoice(flipAdversarialSource)

  // `source`: a new choice of what the nonsense picture is made from, before the settings show it.
  // The latest regeneration of each picture: an earlier one of the same picture that ends after it (two quick
  // choices) is dropped, its failure included.
  const regenerationRef = React.useRef({})

  // `effects`: the noise chosen with the controls (B-213), on the same picture (the nonsense one included); without
  // them, new random noise and, for the nonsense picture, a new picture.
  const regenerateImage = React.useCallback(
    async (source, effects) => {
      if (!images.some((x) => x)) {
        return
      }
      const picture = originalOrder[currentIndex]
      const regeneration = (regenerationRef.current[picture] || 0) + 1
      regenerationRef.current[picture] = regeneration
      const isLatest = () => regenerationRef.current[picture] === regeneration
      onProtecting()
      try {
        let advImageScr
        let imageSrc
        if (
          originalOrder[currentIndex] === adversarialImageId &&
          effects &&
          adversarialImage
        ) {
          imageSrc = adversarialImage
        } else if (originalOrder[currentIndex] === adversarialImageId) {
          advImageScr = await getAdversarialImage(
            await adversarialSources(adversarialImages, images, {
              source: typeof source === 'string' ? source : adversarialSource,
            })
          )
          imageSrc = advImageScr.slice()
        } else {
          imageSrc = images[originalOrder[currentIndex]]
        }

        if (!imageSrc) {
          if (isLatest()) onProtectFailed()
          return false
        }

        const nextEffects = effects || randomNoiseEffects()
        const regeneratedImageSrc = await protectFlipImage(
          imageSrc,
          nextEffects
        )

        const compressedImage = await resizeImageToDataUrl(
          regeneratedImageSrc,
          {
            width: 240,
            height: 180,
            type: 'image/jpeg',
            quality: 0.6,
            exact: true,
          }
        )
        if (!isLatest()) return false
        if (advImageScr) {
          onChangeAdversarial(advImageScr)
        }
        onProtectImage(
          compressedImage,
          originalOrder[currentIndex],
          nextEffects
        )
        return true
      } catch (error) {
        global.logger?.error?.(
          'error while protecting a flip image',
          error?.message
        )
        if (isLatest()) onProtectFailed()
        return false
      }
    },
    [
      adversarialImage,
      adversarialImageId,
      adversarialImages,
      adversarialSource,
      currentIndex,
      images,
      onChangeAdversarial,
      onProtectFailed,
      onProtectImage,
      onProtecting,
      originalOrder,
    ]
  )

  // A choice waiting for the search's pictures (see the choice's onChange): they arrive one by one, so the
  // nonsense picture is made again once none came for a second, if it is still the picture shown.
  const awaitedSourceRef = React.useRef(null)
  const searchPictures = adversarialImages.filter(Boolean).length
  useEffect(() => {
    const source = awaitedSourceRef.current
    if (!source || !searchPictures) return undefined
    const timer = setTimeout(() => {
      if (awaitedSourceRef.current !== source) return
      awaitedSourceRef.current = null
      if (originalOrder[currentIndex] === adversarialImageId) {
        regenerateImage(source)
      }
    }, 1000)
    return () => clearTimeout(timer)
  }, [
    adversarialImageId,
    currentIndex,
    originalOrder,
    regenerateImage,
    searchPictures,
  ])

  useEffect(() => {
    if (!didShowShuffleAdversarial) {
      setTimeout(() => {
        onShowAdversarialShuffle()
      }, 5000)
    }
  }, [didShowShuffleAdversarial, onShowAdversarialShuffle])

  return (
    <FlipStep>
      <FlipStepHeader>
        <FlipStepTitle>
          {t('Protect your flip with anti-bot techniques')}
        </FlipStepTitle>
        <FlipStepSubtitle>
          {t(
            `Adversarial noise makes your flip more resistant to bots. Please make sure your images are still recognizable.`
          )}
        </FlipStepSubtitle>
      </FlipStepHeader>
      <Stack isInline spacing={10}>
        <FlipImageList>
          {originalOrder.map((num, idx) => (
            <SelectableItem
              key={num}
              isActive={idx === currentIndex}
              isFirst={idx === 0}
              isLast={idx === images.length - 1}
              onClick={() => setCurrentIdx(idx)}
            >
              <Flex
                justify="flex-end"
                align="center"
                w="100%"
                h="100%"
                position="absolute"
              >
                <Box>
                  <Tooltip
                    isOpen={
                      !didShowShuffleAdversarial &&
                      originalOrder[idx] === adversarialImageId &&
                      protectedImages.some((x) => x) &&
                      images.some((x) => x)
                    }
                    label={t('Nonsense image is successfully generated')}
                    fontSize="mdx"
                    fontWeight={400}
                    mt={[2, 0]}
                    mb={[0, 2]}
                    px={3}
                    py={[2, '10px']}
                    w={['228px', 'auto']}
                    placement="right"
                    openDelay={100}
                  >
                    {' '}
                  </Tooltip>
                </Box>
              </Flex>
              <FlipImageListItem
                key={num}
                src={protectedImages[num]}
                isFirst={idx === 0}
                isLast={idx === images.length - 1}
                isLocked={num === adversarialImageId}
                onClick={() => setCurrentIdx(idx)}
              />
            </SelectableItem>
          ))}
        </FlipImageList>
        <Box minH="330px" minW="440px">
          <Image
            alt=""
            h="330px"
            w="440px"
            borderRadius="8px"
            border="solid 1px rgba(83, 86, 92, 0.16)"
            src={
              protectedImages[originalOrder[currentIndex]] ||
              BLANK_IMAGE_DATAURL
            }
          />
          <Flex justify="space-between" mt={2}>
            <Text fontSize="md" fontWeight={500}>
              {originalOrder[currentIndex] === adversarialImageId
                ? t('Nonsense image')
                : t('Adversarial noise')}
            </Text>
            <Tooltip
              label={
                originalOrder[currentIndex] === adversarialImageId
                  ? t('Regenerate nonsense image')
                  : t('Regenerate adversarial noise')
              }
            >
              <Flex
                onClick={() => regenerateImage()}
                align="center"
                cursor="pointer"
              >
                <FlatCycleIcon boxSize={3} color="blue.500" />
                <Text ml="6px" fontSize="md" fontWeight={500} color="blue.500">
                  {t('Regenerate')}
                </Text>
              </Flex>
            </Tooltip>
          </Flex>
          <NoiseControls
            key={originalOrder[currentIndex]}
            effects={noise?.[originalOrder[currentIndex]]}
            // Unknown effects (a draft of an older version) or nonsense picture: Regenerate first.
            isDisabled={
              !protectedImages[originalOrder[currentIndex]] ||
              !noise?.[originalOrder[currentIndex]] ||
              (originalOrder[currentIndex] === adversarialImageId &&
                !adversarialImage)
            }
            onChange={(effects) => regenerateImage(undefined, effects)}
          />
          {originalOrder[currentIndex] === adversarialImageId && (
            <Box mt={3}>
              <Text fontSize="md" color="muted" mb={1}>
                {t('Made from')}
              </Text>
              <RadioGroup
                value={adversarialSource}
                onChange={(value) => {
                  setFlipAdversarialSource(value)
                  regenerateImage(value)
                  // With My pictures the search did not run for this flip: run it now, and make the nonsense
                  // picture again once its pictures are in.
                  if (
                    adversarialSearchNeeded(value) &&
                    !adversarialImages.some(Boolean)
                  ) {
                    awaitedSourceRef.current = value
                    if (onLoadSearchPictures) onLoadSearchPictures()
                  } else {
                    awaitedSourceRef.current = null
                  }
                }}
              >
                <Stack isInline spacing={6}>
                  {[
                    ['story', t('My pictures')],
                    ['search', t('Search pictures')],
                    ['both', t('Both')],
                  ].map(([value, label]) => (
                    // Not before the step's first nonsense picture is shown: it would replace the chosen one.
                    <Radio
                      key={value}
                      value={value}
                      isDisabled={!protectedImages[adversarialImageId]}
                    >
                      {label}
                    </Radio>
                  ))}
                </Stack>
              </RadioGroup>
            </Box>
          )}
        </Box>
      </Stack>
    </FlipStep>
  )
}
