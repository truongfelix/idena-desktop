/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {
  Box,
  Flex,
  HStack,
  IconButton,
  Image,
  Modal,
  ModalContent,
  ModalOverlay,
  Spinner,
  Text,
} from '@chakra-ui/react'
import {savedName, useMediaSource} from '../media-source'
import {BackIcon, CloseIcon, ForwardIcon, SaveIcon} from './icons'

const stop = (e) => e.stopPropagation()

/** A round button over the picture. */
function OverButton({label, icon, ...props}) {
  return (
    <IconButton
      isRound
      variant="unstyled"
      display="inline-flex"
      boxSize={10}
      minW={10}
      color="white"
      bg="rgba(40, 40, 40, 0.85)"
      _hover={{bg: 'blue.solid'}}
      _focus={{boxShadow: 'outline'}}
      aria-label={label}
      title={label}
      icon={icon}
      {...props}
    />
  )
}

/** One picture, whole in the window; a click shows it at its own size when that is larger, another click back. */
function FullPicture({item, onSource}) {
  const {t} = useTranslation()
  const source = useMediaSource(item, true)
  const {state, url, bytes} = source
  const [zoomed, setZoomed] = React.useState(false)
  const [canZoom, setCanZoom] = React.useState(false)
  React.useEffect(() => {
    onSource(url ? {url, bytes} : null)
    return () => onSource(null)
  }, [bytes, onSource, url])
  if (state === 'loading') return <Spinner color="white" />
  if (state !== 'ready')
    return (
      <Text color="white">
        {state === 'missing'
          ? t('No longer available on IPFS: no node has it.', {
              nsSeparator: '|',
            })
          : t('This picture cannot be shown.')}
      </Text>
    )
  let cursor = 'default'
  if (canZoom) cursor = zoomed ? 'zoom-out' : 'zoom-in'
  return (
    <Image
      src={url}
      alt=""
      // Centred by its margins: a picture larger than the window can then be scrolled to all its edges.
      m="auto"
      flexShrink={0}
      maxW={zoomed ? 'none' : 'full'}
      maxH={zoomed ? 'none' : 'full'}
      objectFit="contain"
      cursor={cursor}
      onLoad={({target}) =>
        setCanZoom(
          target.naturalWidth > target.clientWidth + 1 ||
            target.naturalHeight > target.clientHeight + 1
        )
      }
      onClick={(e) => {
        e.stopPropagation()
        if (canZoom) setZoomed(!zoomed)
      }}
    />
  )
}

/**
 * The pictures `items` over the whole window, from the one at `start`: the arrows (keys too) go through them, Escape or
 * a click beside the picture closes, and Save keeps the file.
 */
export function Lightbox({items, start, onClose}) {
  const {t} = useTranslation()
  const [index, setIndex] = React.useState(start)
  const [source, setSource] = React.useState(null)
  const move = (step) =>
    setIndex((current) =>
      Math.min(items.length - 1, Math.max(0, current + step))
    )
  return (
    // What is clicked here is not a click on the post it was opened from (events cross React's portals).
    <Box onClick={stop} position="absolute">
      <Modal isOpen onClose={onClose} size="full" motionPreset="none">
        <ModalOverlay bg="rgba(0, 0, 0, 0.9)" />
        <ModalContent
          bg="transparent"
          boxShadow="none"
          m={0}
          p={0}
          h="100vh"
          minH={0}
          rounded="none"
          aria-label={t('Picture')}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') move(1)
            if (e.key === 'ArrowLeft') move(-1)
          }}
        >
          <Flex
            w="full"
            h="full"
            px={20}
            py={16}
            overflow="auto"
            onClick={onClose}
          >
            <Flex
              m="auto"
              maxW="full"
              maxH="full"
              sx={{'&:has(img)': {display: 'contents'}}}
            >
              <FullPicture
                key={index}
                item={items[index]}
                onSource={setSource}
              />
            </Flex>
          </Flex>
          <HStack position="fixed" top={3} right={6} spacing={2}>
            {items.length > 1 && (
              <Text
                color="white"
                bg="rgba(40, 40, 40, 0.85)"
                rounded="full"
                px={3}
                py={1}
              >
                {`${index + 1} / ${items.length}`}
              </Text>
            )}
            {source && (
              <OverButton
                as="a"
                href={source.url}
                download={savedName(source.bytes)}
                label={t('Save the picture')}
                icon={<SaveIcon />}
              />
            )}
            <OverButton
              label={t('Close')}
              icon={<CloseIcon />}
              onClick={onClose}
            />
          </HStack>
          {index > 0 && (
            <OverButton
              position="fixed"
              left={6}
              top="calc(50% - 20px)"
              label={t('Previous picture')}
              icon={<BackIcon />}
              onClick={() => move(-1)}
            />
          )}
          {index < items.length - 1 && (
            <OverButton
              position="fixed"
              right={6}
              top="calc(50% - 20px)"
              label={t('Next picture')}
              icon={<ForwardIcon />}
              onClick={() => move(1)}
            />
          )}
        </ModalContent>
      </Modal>
    </Box>
  )
}
