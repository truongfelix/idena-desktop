/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Box, Flex, HStack, Image, Text} from '@chakra-ui/react'
import {useSocial} from '../provider'
import {useIpfsContent} from '../hooks'
import {ipfsCid} from '../calls'
import {fullTime} from '../format'
import {
  isCover,
  isPicture,
  keptStill,
  shownKind,
  useMediaSource,
} from '../media-source'
import {MediaKind} from '../media-type'
import {HeldPicture, heldPicture} from '../profile-page'
import {mediaItems, useNear} from './media'
import {PictureIcon, PlayIcon, SoundIcon, VideoIcon} from './icons'

const textDecoder = new TextDecoder()

const KIND_ICONS = {
  [MediaKind.Video]: VideoIcon,
  [MediaKind.Audio]: SoundIcon,
}

/** A mark in a corner of a picture. */
function Mark({children, ...props}) {
  return (
    <HStack
      position="absolute"
      spacing={1}
      px={1.5}
      rounded="md"
      bg="blackAlpha.700"
      color="white"
      fontSize="xs"
      fontWeight={700}
      pointerEvents="none"
      {...props}
    >
      {children}
    </HStack>
  )
}

/**
 * A post's first media as a square; a click opens the post. Fetched as it comes near the screen: the picture, or a
 * video's cover (never the video), and neither where the post would not show it (heldPicture).
 */
function MediaTile({call, onOpen}) {
  const {t, i18n} = useTranslation()
  const {me, hidden} = useSocial()
  const ref = React.useRef()
  const near = useNear(ref, false)
  const [broken, setBroken] = React.useState(false)
  const items = mediaItems(call)
  const [first] = items
  const total = Math.max(call.mediaCount ?? 0, items.length)
  const kind = shownKind(first)
  const isVideo = kind === MediaKind.Video

  // The text decides with hidden words only: read from IPFS then, as the post's body reads it.
  const cid = ipfsCid(call.message)
  const readsText = near && !hidden.words.isEmpty && call.author !== me
  const content = useIpfsContent(readsText ? cid : null)
  let text = call.message.startsWith('ipfs://') ? '' : call.message
  if (cid && content.data) text = textDecoder.decode(content.data)
  else if (cid && content.data === undefined && !content.isError)
    text = undefined
  const held = heldPicture({call, me, hidden, text})

  let file = null
  if (isPicture(first)) file = first
  else if (isVideo && first.cover)
    file = {media: first.cover, mediaType: 'image/webp'}
  const source = useMediaSource(
    file ?? {media: '', mediaType: ''},
    near && held === null && file !== null
  )
  let url = broken ? null : source.url
  if (isVideo && held === null && (!url || !isCover(source.bytes)))
    url = keptStill(first)

  const when = fullTime(call.time, i18n?.language)
  let label = `${t('Media')} · ${when}`
  if (isPicture(first)) label = `${t('Picture')} · ${when}`
  else if (isVideo) label = `${t('Video')} · ${when}`
  if (held === HeldPicture.ByUser) label = t('Hidden by you. Click to show.')
  else if (held === HeldPicture.ByWord)
    label = t('Hidden: a word of your list. Click to show.', {
      nsSeparator: '|',
    })
  else if (held === HeldPicture.TapToShow && isPicture(first))
    label = t('A picture: open the post to show it.', {nsSeparator: '|'})
  const KindIcon = KIND_ICONS[kind] ?? PictureIcon
  return (
    <Box
      ref={ref}
      as="button"
      type="button"
      aria-label={label}
      title={label}
      position="relative"
      display="block"
      w="full"
      minW={0}
      overflow="hidden"
      bg="gray.50"
      sx={{aspectRatio: '1'}}
      _hover={{opacity: 0.9}}
      _focusVisible={{boxShadow: 'outline', zIndex: 1}}
      onClick={onOpen}
    >
      {url ? (
        <Image
          src={url}
          alt=""
          position="absolute"
          inset={0}
          w="full"
          h="full"
          objectFit="cover"
          onError={() => setBroken(true)}
        />
      ) : (
        <Flex
          position="absolute"
          inset={0}
          align="center"
          justify="center"
          color="muted"
        >
          {!isVideo && <KindIcon boxSize={8} opacity={0.6} />}
        </Flex>
      )}
      {isVideo && (
        <Flex
          position="absolute"
          top="calc(50% - 20px)"
          left="calc(50% - 20px)"
          boxSize={10}
          rounded="full"
          bg="blackAlpha.700"
          color="white"
          align="center"
          justify="center"
        >
          <PlayIcon boxSize={5} />
        </Flex>
      )}
      {kind === MediaKind.Animation && (
        <Mark left={1.5} bottom={1.5}>
          <Text>GIF</Text>
        </Mark>
      )}
      {total > 1 && (
        <Mark right={1.5} top={1.5}>
          <PictureIcon boxSize={3.5} />
          <Text>{total}</Text>
        </Mark>
      )}
    </Box>
  )
}

/** The posts with media of a profile (`items` of socialProfile) as a grid of squares; `onOpen(item)` opens one. */
export function MediaGrid({items, onOpen}) {
  return (
    <Box
      display="grid"
      gridTemplateColumns="repeat(auto-fill, minmax(150px, 1fr))"
      gap="3px"
      w="full"
    >
      {items.map((item) => (
        <MediaTile
          key={item.node.id}
          call={item.node.call}
          onOpen={() => onOpen(item)}
        />
      ))}
    </Box>
  )
}
