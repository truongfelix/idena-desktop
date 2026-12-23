/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {
  Box,
  Button,
  Flex,
  HStack,
  Image,
  Spinner,
  Stack,
  Text,
} from '@chakra-ui/react'
import {MAX_POST_MEDIA} from '../contract'
import {
  fittedWidth,
  isCover,
  isPicture,
  keepSize,
  keepStill,
  keptStill,
  knownSize,
  shownKind,
  useMediaSource,
} from '../media-source'
import {MediaKind, playableKind} from '../media-type'
import {videoFrame} from '../image'
import {scrollingParent} from '../scrolling'
import {AudioPlayer, playAlone, takeLostFocus} from './audio-player'
import {PictureIcon, PlayIcon, SoundIcon, VideoIcon} from './icons'
import {Lightbox} from './lightbox'
import {MUTED} from './theme'

// The pictures, videos and sounds of posts and messages. A picture opens over the window (lightbox.js); a video or a
// sound plays where it is, in the lists too, and is fetched there only once clicked; never by itself.

const stop = (e) => e.stopPropagation()

/** The most pictures of a post shown in a list; the last one says how many more there are. */
const LIST_PICTURES = 4

/** Whether what `ref` holds is on screen or about to be (then for good): what is far below is not fetched yet. */
export function useNear(ref, initial) {
  const [near, setNear] = React.useState(initial)
  React.useEffect(() => {
    if (near) return undefined
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true)
      return undefined
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some(({isIntersecting}) => isIntersecting)) setNear(true)
      },
      {root: scrollingParent(ref.current), rootMargin: '600px 0px'}
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [near, ref])
  return near
}

const KIND_ICONS = {
  [MediaKind.Video]: VideoIcon,
  [MediaKind.Audio]: SoundIcon,
}

/** A line in place of a media: what it is or why it is not shown; a button with `onClick`. */
export function MediaNotice({kind, onClick, action = null, children}) {
  const NoticeIcon = KIND_ICONS[kind] ?? PictureIcon
  return (
    <HStack
      as={onClick ? 'button' : 'div'}
      type={onClick ? 'button' : undefined}
      alignSelf="flex-start"
      maxW="full"
      spacing={3}
      px={3}
      py={2.5}
      bg="gray.50"
      borderWidth={1}
      borderColor="gray.300"
      rounded="xl"
      textAlign="left"
      fontSize="sm"
      color={MUTED}
      _hover={onClick ? {borderColor: 'blue.500'} : undefined}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation()
              onClick()
            }
          : undefined
      }
    >
      <NoticeIcon />
      <Text>{children}</Text>
      {action}
    </HStack>
  )
}

/** Why a file is not shown, with Retry when no node had it. */
function SourceNotice({source, kind}) {
  const {t} = useTranslation()
  if (source.state === 'missing')
    return (
      <MediaNotice
        kind={kind}
        action={
          <Button
            variant="link"
            size="sm"
            isLoading={source.retrying}
            onClick={(e) => {
              e.stopPropagation()
              source.retry()
            }}
          >
            {t('Retry')}
          </Button>
        }
      >
        {t('No longer available on IPFS: no node has it.', {nsSeparator: '|'})}
      </MediaNotice>
    )
  return (
    <MediaNotice kind={kind}>{t('This file cannot be shown.')}</MediaNotice>
  )
}

/** The "GIF" mark of a moving picture. */
function GifMark() {
  return (
    <Text
      position="absolute"
      left={2}
      bottom={2}
      px={1.5}
      rounded="md"
      bg="blackAlpha.700"
      color="white"
      fontSize="xs"
      fontWeight={700}
      pointerEvents="none"
    >
      GIF
    </Text>
  )
}

/**
 * A picture; a click opens it. Alone it keeps its shape, at most `maxH` pixels high; a `tile` fills its place in a
 * grid, `more` over it: how many more there are.
 */
function Picture({item, maxH, tile = false, more = 0, onOpen}) {
  const {t} = useTranslation()
  const ref = React.useRef()
  const [size, setSize] = React.useState(() => knownSize(item))
  const near = useNear(ref, size !== null)
  const source = useMediaSource(item, near)
  const [broken, setBroken] = React.useState(false)
  const {state, url} = source
  const failed = broken || state === 'missing' || state === 'unreadable'
  if (failed && !tile)
    return (
      <SourceNotice
        source={broken ? {state: 'unreadable'} : source}
        kind={MediaKind.Picture}
      />
    )
  // Its place while it loads: its own shape when it was seen before.
  let place = {w: 'full', maxW: '360px', h: '200px'}
  if (tile) place = {w: 'full', h: 'full'}
  else if (size)
    place = {
      w: `${fittedWidth(size, maxH)}px`,
      maxW: 'full',
      sx: {aspectRatio: `${size.width} / ${size.height}`},
    }
  return (
    <Box
      ref={ref}
      as="button"
      type="button"
      aria-label={t('Open the picture')}
      disabled={state !== 'ready' || broken}
      position="relative"
      display="block"
      alignSelf="flex-start"
      overflow="hidden"
      bg="gray.50"
      borderWidth={tile ? 0 : 1}
      borderColor="gray.300"
      rounded={tile ? 'none' : 'xl'}
      cursor={state === 'ready' ? 'zoom-in' : 'default'}
      _focusVisible={{boxShadow: 'outline'}}
      {...place}
      onClick={(e) => {
        e.stopPropagation()
        onOpen()
      }}
    >
      {url && !broken ? (
        <Image
          src={url}
          alt=""
          w="full"
          h="full"
          objectFit={tile ? 'cover' : 'contain'}
          onLoad={({target}) => {
            const natural = {
              width: target.naturalWidth,
              height: target.naturalHeight,
            }
            if (!natural.width || !natural.height) return
            keepSize(item, natural)
            setSize(natural)
          }}
          onError={() => setBroken(true)}
        />
      ) : (
        <Flex w="full" h="full" align="center" justify="center" color={MUTED}>
          {failed ? (
            <Box title={t('This file cannot be shown.')}>
              <PictureIcon boxSize={8} opacity={0.5} />
            </Box>
          ) : (
            <Spinner
              size="sm"
              title={t('Loading from IPFS through the node…')}
            />
          )}
        </Flex>
      )}
      {url && shownKind(item) === MediaKind.Animation && more === 0 && (
        <GifMark />
      )}
      {more > 0 && (
        <Flex
          position="absolute"
          inset={0}
          align="center"
          justify="center"
          bg="blackAlpha.600"
          color="white"
          fontSize="28px"
          fontWeight={600}
        >
          {`+${more}`}
        </Flex>
      )}
    </Box>
  )
}

/** The pictures of a post: one in its own shape, more side by side; `total` counts those not read too. */
function Pictures({items, maxH, inThread, total}) {
  const [open, setOpen] = React.useState(null)
  const shown = inThread ? items : items.slice(0, LIST_PICTURES)
  const more = inThread ? 0 : total - shown.length
  const isAlone = items.length === 1
  const rows = Math.ceil(shown.length / 2)
  return (
    <>
      {isAlone ? (
        <Picture item={items[0]} maxH={maxH} onOpen={() => setOpen(0)} />
      ) : (
        <Box
          display="grid"
          gridTemplateColumns="1fr 1fr"
          gridAutoRows={rows === 1 ? '260px' : '180px'}
          gap="3px"
          w="full"
          overflow="hidden"
          rounded="xl"
          borderWidth={1}
          borderColor="gray.300"
        >
          {shown.map((item, index) => (
            <Box
              key={index}
              minW={0}
              minH={0}
              // An odd number: the first takes the height of two.
              gridRow={
                index === 0 && shown.length > 1 && shown.length % 2 === 1
                  ? 'span 2'
                  : undefined
              }
            >
              <Picture
                item={item}
                tile
                more={index === shown.length - 1 ? more : 0}
                onOpen={() => setOpen(index)}
              />
            </Box>
          ))}
        </Box>
      )}
      {open !== null && (
        <Lightbox items={items} start={open} onClose={() => setOpen(null)} />
      )}
    </>
  )
}

/** A cover is small: it is shown as large as its video would be, up to this width (pixels). */
const COVER_WIDTH = 560
const coverWidth = ({width, height}, maxH) =>
  Math.round(Math.min(COVER_WIDTH, (maxH * width) / height))

/** A round ▶ in the middle of a video. */
const playMark = {
  position: 'absolute',
  top: 'calc(50% - 32px)',
  left: 'calc(50% - 32px)',
  w: '64px',
  h: '64px',
  rounded: 'full',
  bg: 'blackAlpha.700',
  color: 'white',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
}

/** Pauses the video of `ref` once it is scrolled out of view, but in its own little window; not unless `enabled`. */
function usePausedOutOfView(ref, enabled) {
  React.useEffect(() => {
    const video = ref.current
    if (!enabled || !video || typeof IntersectionObserver === 'undefined')
      return undefined
    const observer = new IntersectionObserver((entries) => {
      if (
        !entries[entries.length - 1].isIntersecting &&
        document.pictureInPictureElement !== video
      )
        video.pause()
    })
    observer.observe(video)
    return () => observer.disconnect()
  }, [enabled, ref])
}

/**
 * A video (B-229): its first frame (loaded at once: the file is already in memory) with a round ▶ in its middle until
 * it starts; the browser's controls stay for the bar, the volume and the full screen. `inList`: ▶ was clicked on its
 * card, it starts at once, and pauses when it is scrolled away.
 */
function VideoPlayer({item, src, maxH, inList = false}) {
  const {t} = useTranslation()
  const ref = React.useRef()
  usePausedOutOfView(ref, inList)
  React.useEffect(() => {
    if (inList) takeLostFocus(ref.current)
  }, [inList])
  const [paused, setPaused] = React.useState(true)
  const [refused, setRefused] = React.useState(false)
  // A still of it for its card in the lists, when the post brings none: the first picture, then one a second later.
  const stillAt = React.useRef(-1)
  const takeStill = () => {
    const {currentTime} = ref.current
    if (item.cover || stillAt.current >= 1) return
    if (stillAt.current >= 0 && currentTime < 1) return
    stillAt.current = currentTime
    const url = videoFrame(ref.current)?.toDataURL('image/webp', 0.75)
    if (url) keepStill(item, url)
  }
  if (refused)
    return (
      <MediaNotice kind={MediaKind.Video}>
        {t('This computer cannot play this video.')}
      </MediaNotice>
    )
  return (
    <Box
      position="relative"
      alignSelf="flex-start"
      maxW="full"
      overflow="hidden"
      rounded="xl"
      bg="black"
      cursor="default"
      onClick={stop}
    >
      <Box
        as="video"
        ref={ref}
        src={src}
        controls
        preload="auto"
        autoPlay={inList}
        playsInline
        display="block"
        maxH={`${maxH}px`}
        maxW="full"
        onPlay={() => {
          playAlone(ref.current)
          setPaused(false)
        }}
        onPause={() => setPaused(true)}
        onLoadedData={takeStill}
        onTimeUpdate={takeStill}
        onError={() => setRefused(true)}
      />
      {paused && (
        <Box
          as="button"
          type="button"
          aria-label={t('Play the video')}
          {...playMark}
          _hover={{bg: 'blue.solid'}}
          onClick={() => {
            // A codec the browser cannot decode refuses here.
            ref.current?.play()?.catch((error) => {
              if (error?.name === 'NotSupportedError') setRefused(true)
            })
          }}
        >
          <PlayIcon boxSize={8} />
        </Box>
      )}
    </Box>
  )
}

/**
 * A video not played yet: its cover when the post brings one (or when it was played here), else a plain card; the
 * video itself is not fetched. A click calls `onPlay`. `isLoading`: while it is fetched.
 */
function VideoCard({item, maxH, onPlay, isLoading = false}) {
  const {t} = useTranslation()
  const ref = React.useRef()
  const near = useNear(ref, false)
  const cover = useMediaSource(
    {media: item.cover ?? '', mediaType: 'image/webp'},
    near && Boolean(item.cover)
  )
  const [broken, setBroken] = React.useState(false)
  const [size, setSize] = React.useState(null)
  const still =
    cover.url && !broken && isCover(cover.bytes) ? cover.url : keptStill(item)
  return (
    <Box
      ref={ref}
      as={isLoading ? 'div' : 'button'}
      type={isLoading ? undefined : 'button'}
      position="relative"
      display="block"
      alignSelf="flex-start"
      w={still && size ? `${coverWidth(size, maxH)}px` : 'full'}
      maxW={still && size ? 'full' : `${COVER_WIDTH}px`}
      sx={{
        aspectRatio:
          still && size ? `${size.width} / ${size.height}` : '16 / 9',
        '&:hover > [data-play]': {bg: 'blue.solid'},
      }}
      overflow="hidden"
      rounded="xl"
      bg="panel"
      role={isLoading ? 'status' : undefined}
      aria-label={
        isLoading
          ? t('Loading from IPFS through the node…')
          : t('Play the video')
      }
      title={isLoading ? t('Loading from IPFS through the node…') : undefined}
      _focusVisible={{boxShadow: 'outline'}}
      onClick={(e) => {
        e.stopPropagation()
        if (!isLoading) onPlay()
      }}
    >
      {still && (
        <Image
          src={still}
          alt=""
          w="full"
          h="full"
          objectFit="cover"
          onLoad={({target}) =>
            setSize({width: target.naturalWidth, height: target.naturalHeight})
          }
          onError={() => setBroken(true)}
        />
      )}
      <Box {...playMark} data-play={isLoading ? undefined : ''}>
        {isLoading ? <Spinner /> : <PlayIcon boxSize={8} />}
      </Box>
      <HStack
        position="absolute"
        left={2}
        bottom={2}
        spacing={1}
        px={2}
        rounded="md"
        bg="blackAlpha.700"
        color="white"
        fontSize="sm"
        fontWeight={500}
      >
        <VideoIcon boxSize={4} />
        <Text>{t('Video')}</Text>
      </HStack>
    </Box>
  )
}

/** A video or a sound to play, only when its file is what the post declares (B-222); `inList`: it starts at once. */
function Playable({item, maxH, inList = false}) {
  const {t} = useTranslation()
  const kind = shownKind(item)
  const source = useMediaSource(item, true)
  if (
    source.state === 'loading' &&
    (item.cover || (inList && kind === MediaKind.Video))
  )
    return <VideoCard item={item} maxH={maxH} isLoading />
  if (source.state === 'loading')
    return (
      <MediaNotice kind={kind} action={<Spinner size="xs" />}>
        {t('Loading from IPFS through the node…')}
      </MediaNotice>
    )
  if (source.state !== 'ready')
    return <SourceNotice source={source} kind={kind} />
  if (!playableKind(item.mediaType, source.bytes))
    return (
      <MediaNotice kind={kind}>
        {t(
          'This file is not the video or sound the post says: it is not played.',
          {nsSeparator: '|'}
        )}
      </MediaNotice>
    )
  return kind === MediaKind.Video ? (
    <VideoPlayer item={item} src={source.url} maxH={maxH} inList={inList} />
  ) : (
    <AudioPlayer src={source.url} autoPlay={inList} />
  )
}

/** A sound in a list, not fetched yet: ▶ and what it is. */
function SoundCard({onPlay}) {
  const {t} = useTranslation()
  return (
    <HStack
      as="button"
      type="button"
      alignSelf="flex-start"
      spacing={3}
      minW="280px"
      pl={1.5}
      pr={4}
      py={1.5}
      bg="gray.50"
      borderWidth={1}
      borderColor="gray.300"
      rounded="full"
      color={MUTED}
      fontSize="sm"
      _hover={{borderColor: 'blue.500'}}
      _focusVisible={{boxShadow: 'outline'}}
      onClick={(e) => {
        e.stopPropagation()
        onPlay()
      }}
    >
      <Flex
        align="center"
        justify="center"
        boxSize={8}
        rounded="full"
        bg="blue.solid"
        color="white"
      >
        <PlayIcon />
      </Flex>
      <Text flex={1} textAlign="start">
        {t('Play the sound')}
      </Text>
      <SoundIcon />
    </HStack>
  )
}

/** One media that is not a picture. In a list, a video or a sound is fetched and played where it is once clicked. */
function OtherMedia({item, maxH, inThread}) {
  const {t} = useTranslation()
  const [isPlayed, setIsPlayed] = React.useState(false)
  const kind = shownKind(item)
  if (kind === 'svg')
    return <MediaNotice>{t('SVG image, not shown here.')}</MediaNotice>
  if (kind === null) return <MediaNotice>{t('Media')}</MediaNotice>
  if (inThread) return <Playable item={item} maxH={maxH} />
  if (isPlayed) return <Playable item={item} maxH={maxH} inList />
  const play = () => setIsPlayed(true)
  return kind === MediaKind.Video ? (
    <VideoCard item={item} maxH={maxH} onPlay={play} />
  ) : (
    <SoundCard onPlay={play} />
  )
}

/** Media `items` ({media, mediaType, mediaPassword}) with nothing around: the pictures together, then the others. */
export function MediaItems({
  items,
  maxH,
  inThread = true,
  total = items.length,
}) {
  const pictures = items.filter(isPicture)
  const others = items.filter((item) => !isPicture(item))
  return (
    <Stack spacing={2} maxW="full">
      {pictures.length > 0 && (
        <Pictures
          items={pictures}
          maxH={maxH}
          inThread={inThread}
          total={total - others.length}
        />
      )}
      {others.map((item, index) => (
        <OtherMedia key={index} item={item} maxH={maxH} inThread={inThread} />
      ))}
    </Stack>
  )
}

/** A post's media: the first, then those after it (`more`, B-311). */
export const mediaItems = (call) =>
  call.hasMedia
    ? [
        {media: call.media, mediaType: call.mediaType, cover: call.cover},
        ...(call.more || []),
      ]
    : []

/**
 * All of a post's media (B-311), at most `maxH` pixels high. In a list, the first pictures (each fetched as it comes
 * near the screen), and a video or a sound only once clicked; in its thread (`inThread`) all of them, and how many
 * the post holds past those read.
 */
export function PostMediaList({call, maxH, inThread = false}) {
  const {t} = useTranslation()
  const items = mediaItems(call)
  if (items.length === 0) return null
  const total = Math.max(call.mediaCount ?? 0, items.length)
  return (
    <Stack spacing={1} pt={1}>
      <MediaItems items={items} maxH={maxH} inThread={inThread} total={total} />
      {inThread && total > items.length && (
        <Text fontSize="sm" color={MUTED}>
          {t(
            'The post holds {{number}} more media, not shown: the app shows {{most}} a post.',
            {
              number: total - items.length,
              most: MAX_POST_MEDIA,
              nsSeparator: '|',
            }
          )}
        </Text>
      )}
    </Stack>
  )
}

/** Media not asked for yet: what there is, nothing downloaded; a click calls `onShow` (without it, it says to open the post). */
export function MediaToShow({items, count = items.length, onShow = null}) {
  const {t} = useTranslation()
  const kind = count > 1 ? null : shownKind(items[0])
  let text
  if (count > 1)
    text = onShow
      ? t('{{number}} media. Click to show them.', {number: count})
      : t('{{number}} media: open the post to show them.', {
          number: count,
          nsSeparator: '|',
        })
  else if (kind === MediaKind.Video)
    text = onShow
      ? t('A video. Click to show it.')
      : t('A video: open the post to play it.', {nsSeparator: '|'})
  else if (kind === MediaKind.Audio)
    text = onShow
      ? t('A sound. Click to show it.')
      : t('A sound: open the post to play it.', {nsSeparator: '|'})
  else
    text = onShow
      ? t('A picture. Click to show it.')
      : t('A picture: open the post to show it.', {nsSeparator: '|'})
  return (
    <MediaNotice kind={kind} onClick={onShow}>
      {text}
    </MediaNotice>
  )
}
