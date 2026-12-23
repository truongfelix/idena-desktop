/* eslint-disable react/prop-types */
import {useEffect, useRef} from 'react'
import {
  Box,
  Flex,
  Text,
  useTheme,
  Modal,
  ModalOverlay,
  ModalContent,
  AspectRatio,
  useDisclosure,
  ModalBody,
  IconButton,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import useHover from '@react-hook/hover'
import mousetrap from 'mousetrap'
import {reorderList} from '../../../shared/utils/arr'
import {rem} from '../../../shared/theme'
import {AnswerType} from '../../../shared/types'
import {EmptyFlipImage} from '../../flips/components/image-list'
import {CrossSmallIcon, ZoomFlipIcon} from '../../../shared/components/icons'
import {AGENT_COLORS} from '../agent/picks'
import {ValidationTimer} from './timer'
import {
  FlipHolder,
  LoadingFlip,
  FailedFlip,
  FlipBlur,
  FlipImage,
} from './flip-parts'

const Scroll = require('react-scroll')

const {ScrollElement} = Scroll
const {scroller} = Scroll
const ElementFlipImage = ScrollElement(AspectRatio)

export function Flip({
  hash,
  images,
  orders,
  fetched,
  failed,
  decoded,
  option,
  variant,
  onChoose,
  onImageFail,
  timerDetails,
  agentPick,
}) {
  const {colors} = useTheme()
  const {t} = useTranslation()

  const refContainer = useRef(null)
  const refFlipHover = useRef(null)
  const refZoomIconHover = useRef(null)
  const isFlipHovered = useHover(refFlipHover.current)
  const isZoomIconHovered = useHover(refZoomIconHover.current)
  const initialRef = useRef(null)

  const {
    isOpen: isOpenFlipZoom,
    onOpen: onOpenFlipZoom,
    onClose: onCloseFlipZoom,
  } = useDisclosure()

  useEffect(() => {
    mousetrap.bind(
      'esc',
      () => {
        if (isOpenFlipZoom) onCloseFlipZoom()
      },
      'keyup'
    )

    return () => mousetrap.unbind('esc', 'keyup')
  }, [isOpenFlipZoom, onCloseFlipZoom])

  const scrollToZoomedFlip = (flipId) => {
    scroller.scrollTo(`flipId-${flipId}`, {
      container: refContainer.current?.firstChild,
      horizontal: false,
      offset: -120,
    })
  }

  const focusColor = timerDetails.isShortSession
    ? colors.blue.onDark
    : colors.blue[500]

  if ((fetched && !decoded) || failed) return <FailedFlip />
  if (!fetched) return <LoadingFlip />

  // The agent's pick (Suggest): ringed in its color until the person chooses.
  const agentColor = agentPick?.isDark ? AGENT_COLORS.dark : AGENT_COLORS.themed

  return (
    <Box
      ref={refFlipHover}
      position="relative"
      borderRadius="lg"
      sx={{
        // Around the story, which fades when the other one is chosen.
        '&:has([data-story]:focus-visible)': {
          outline: 'solid 3px',
          outlineColor: focusColor,
          outlineOffset: '2px',
        },
      }}
    >
      {agentPick && (
        <Text
          position="absolute"
          top={-3}
          left="50%"
          transform="translateX(-50%)"
          zIndex={3}
          whiteSpace="nowrap"
          fontSize="sm"
          fontWeight={600}
          color={agentPick.isDark ? AGENT_COLORS.onDark : AGENT_COLORS.onThemed}
          bg={agentColor}
          borderRadius="md"
          px={2}
          py={1}
        >
          {/* eslint-disable-next-line no-nested-ternary */}
          {agentPick.best
            ? t("Agent's pick · it would mark this flip best")
            : agentPick.report
            ? t(
                "Agent's pick · {{percent}}% sure · it would report this flip",
                {
                  percent: agentPick.percent,
                }
              )
            : t("Agent's pick · {{percent}}% sure", {
                percent: agentPick.percent,
              })}
        </Text>
      )}
      <FlipHolder
        isZoomHovered={isZoomIconHovered}
        role="button"
        tabIndex={0}
        aria-label={
          variant === AnswerType.Left ? t('Left story') : t('Right story')
        }
        aria-pressed={option === variant}
        data-story={variant}
        outline="none"
        onKeyDown={(e) => {
          if (!['Enter', ' '].includes(e.key) || e.repeat) return
          e.preventDefault()
          onChoose(hash)
        }}
        {...(agentPick && !option ? {border: `solid 2px ${agentColor}`} : {})}
        // eslint-disable-next-line no-nested-ternary
        {...(option
          ? option === variant
            ? {
                border: `solid 2px ${colors.blue[500]}`,
                boxShadow: `0 0 2px ${rem(3)} ${colors.blue['025']}`,
                transition: 'all .3s cubic-bezier(.5, 0, .5, 1)',
              }
            : {
                opacity: 0.3,
                transform: 'scale(0.98)',
                transition: 'all .3s cubic-bezier(.5, 0, .5, 1)',
                transitionProperty: 'opacity, transform',
                willChange: 'opacity, transform',
              }
          : {})}
      >
        {reorderList(images, orders[variant - 1]).map((src, idx) => (
          <Box
            key={idx}
            height="calc((100vh - 260px) / 4)"
            position="relative"
            overflow="hidden"
            onClick={(e) => {
              if (e.ctrlKey || e.metaKey) {
                onOpenFlipZoom()
                setTimeout(() => scrollToZoomedFlip(idx), 100)
              } else {
                onChoose(hash)
              }
            }}
          >
            <FlipBlur src={src} />
            <FlipImage
              src={src}
              objectFit="contain"
              height="full"
              width="full"
              position="relative"
              zIndex={1}
              onError={onImageFail}
            />
          </Box>
        ))}
      </FlipHolder>
      <Box
        ref={refZoomIconHover}
        position="absolute"
        top="10px"
        right="20px"
        zIndex={2}
      >
        <IconButton
          aria-label={t('Enlarge the story')}
          icon={<ZoomFlipIcon boxSize="5" />}
          minW={8}
          h={8}
          w={8}
          borderRadius="8px"
          color="white"
          bg="rgba(17, 17, 17, 0.5)"
          opacity={isFlipHovered ? 0.5 : 0}
          _hover={{opacity: 1}}
          _active={{opacity: 1}}
          _focusVisible={{opacity: 1, boxShadow: 'outline'}}
          onClick={onOpenFlipZoom}
        />
      </Box>
      <Modal
        initialFocusRef={initialRef}
        size="xl"
        isOpen={isOpenFlipZoom}
        onClose={onCloseFlipZoom}
      >
        <ModalOverlay />
        <Flex
          ref={initialRef}
          zIndex={1401}
          position="fixed"
          top={0}
          left={0}
          right={0}
          h={20}
          justify="center"
          align="center"
          backgroundColor="gray.980"
        >
          <Box />
          <Flex zIndex={2} justify="center">
            <ValidationTimer
              validationStart={timerDetails.validationStart}
              duration={
                timerDetails.shortSessionDuration -
                10 +
                (timerDetails.isShortSession
                  ? 0
                  : timerDetails.longSessionDuration)
              }
              color="white"
            />
          </Flex>
          <IconButton
            aria-label={t('Close')}
            icon={<CrossSmallIcon boxSize={8} />}
            variant="unstyled"
            position="absolute"
            right={6}
            top={6}
            minW={8}
            h={8}
            color="white"
            onClick={onCloseFlipZoom}
          />
        </Flex>
        <Box marginTop="80px" ref={refContainer}>
          <ModalContent
            aria-label={
              variant === AnswerType.Left ? t('Left story') : t('Right story')
            }
            bg="transparent"
            border="none"
            boxShadow="none"
          >
            <ModalBody py={6}>
              <Flex h="100%" w="100%" direction="column" align="center">
                <Box w="100%">
                  {reorderList(images, orders[variant - 1]).map((src, idx) => (
                    <ElementFlipImage
                      name={`flipId-${idx}`}
                      ratio={4 / 3}
                      bg="gray.50"
                    >
                      {src ? (
                        <Box position="relative">
                          <Box
                            style={{
                              background: `center center / cover no-repeat url(${src})`,
                              filter: `blur(${rem(24)})`,
                              zIndex: 1,
                            }}
                          />
                          <FlipImage
                            src={src}
                            alt="current-flip"
                            height="100%"
                            width="100%"
                            style={{
                              position: 'relative',
                              zIndex: 1,
                            }}
                            onError={onImageFail}
                          />
                        </Box>
                      ) : (
                        <EmptyFlipImage />
                      )}
                    </ElementFlipImage>
                  ))}
                </Box>
              </Flex>
            </ModalBody>
          </ModalContent>
        </Box>
      </Modal>
    </Box>
  )
}
