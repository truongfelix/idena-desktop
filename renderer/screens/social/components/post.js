/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {
  Box,
  Button,
  HStack,
  Image,
  SimpleGrid,
  Stack,
  Text,
} from '@chakra-ui/react'
import {SmallText} from '../../../shared/components/components'
import {useIpfsContent} from '../hooks'
import {ipfsCid} from '../calls'
import {useSocial} from '../provider'
import {HiddenLine, PostMenu} from './hide-menu'
import {ActionBar} from './actions'
import {IdentityLabel, NameLink} from './identity'
import {MUTED} from './theme'
import {RichText, TimeAgo, unlessSelecting} from './rich-text'
import {postTopic} from '../topics'
import {PicturesMode} from '../hiding'
import {ModeratedAnswers, ModeratedLine} from './moderated'
import {TopicTag} from './topic'
import {PersonAvatar} from './profile-public'
import {MediaKind, kindOfType, playableKind} from '../media-type'
import {MAX_POST_MEDIA} from '../contract'

const textDecoder = new TextDecoder()

/** A post's text, from IPFS when idena.social stored it there; `lines` clamps it. */
export function PostText({message, lines, fontSize = 'md'}) {
  const {t} = useTranslation()
  const cid = ipfsCid(message)
  const {data, isLoading, isError, isFetching, refetch} = useIpfsContent(cid)
  if (cid) {
    if (isLoading)
      return (
        <SmallText>
          {t('Loading the text from IPFS through the node…')}
        </SmallText>
      )
    if (isError || data === null)
      return (
        <HStack spacing={2}>
          <SmallText>
            {t('No longer available on IPFS: no node has it.', {
              nsSeparator: '|',
            })}
          </SmallText>
          <Button
            variant="link"
            size="sm"
            isLoading={isFetching}
            onClick={(e) => {
              e.stopPropagation()
              refetch()
            }}
          >
            {t('Retry')}
          </Button>
        </HStack>
      )
  }
  const shown = cid ? textDecoder.decode(data) : message
  if (!shown) return null
  return <RichText text={shown} fontSize={fontSize} noOfLines={lines} />
}

/** In place of the media where only a post's text is shown: a post that is a picture alone is not a blank line. */
export function MediaHint({call}) {
  const {t} = useTranslation()
  if (!call.hasMedia || call.message) return null
  return <SmallText>{t('🖼 Media')}</SmallText>
}

// A click on a player plays it, and does not open the post.
const stop = (e) => e.stopPropagation()

/**
 * A post's video (B-229): its first frame (loaded at once: the file is already in memory) with a round ▶ in its middle
 * while paused, as other social apps do; the browser's controls stay for the bar and the volume.
 */
function VideoPlayer({src, maxH}) {
  const {t} = useTranslation()
  const ref = React.useRef()
  const [paused, setPaused] = React.useState(true)
  const [refused, setRefused] = React.useState(false)
  return (
    <Box position="relative" alignSelf="flex-start" maxW="full" onClick={stop}>
      {refused && (
        <SmallText>{t('🎞 This computer cannot play this video.')}</SmallText>
      )}
      <Box
        as="video"
        ref={ref}
        src={src}
        controls
        preload="auto"
        display="block"
        maxH={maxH}
        maxW="full"
        rounded="lg"
        onPlay={() => setPaused(false)}
        onPause={() => setPaused(true)}
      />
      {paused && (
        <Box
          as="button"
          type="button"
          aria-label={t('Play the video')}
          position="absolute"
          top="50%"
          left="50%"
          transform="translate(-50%, -50%)"
          w="64px"
          h="64px"
          rounded="full"
          bg="blackAlpha.600"
          color="white"
          fontSize="28px"
          display="flex"
          alignItems="center"
          justifyContent="center"
          onClick={(e) => {
            e.stopPropagation()
            // A codec the browser cannot decode refuses here.
            ref.current?.play()?.catch(() => setRefused(true))
          }}
        >
          ▶
        </Box>
      )}
    </Box>
  )
}

/**
 * A post's media from `src`: a picture (a GIF or an animated WebP moves), or a video or a sound in the browser's
 * player, never playing by itself, and only when its file `bytes` is what the post declares (B-222).
 */
function MediaElement({src, type, maxH, bytes}) {
  const {t} = useTranslation()
  const kind = kindOfType(type)
  if (kind === MediaKind.Video || kind === MediaKind.Audio) {
    const playable = playableKind(type, bytes)
    if (!playable)
      return (
        <SmallText>
          {t(
            '🎞 This file is not the video or sound the post says: it is not played.',
            {nsSeparator: '|'}
          )}
        </SmallText>
      )
    return playable === MediaKind.Video ? (
      <VideoPlayer src={src} maxH={maxH} />
    ) : (
      <Box as="audio" src={src} controls w="full" maxW="md" onClick={stop} />
    )
  }
  if (type.startsWith('image/'))
    return (
      <Image
        src={src}
        alt=""
        maxH={maxH}
        maxW="full"
        objectFit="contain"
        rounded="lg"
        alignSelf="flex-start"
      />
    )
  return null
}

function IpfsMedia({cid, type, maxH}) {
  const {t} = useTranslation()
  const {data, isLoading, isError, isFetching, refetch} = useIpfsContent(cid)
  const url = React.useMemo(
    () => (data ? URL.createObjectURL(new Blob([data], {type})) : null),
    [data, type]
  )
  React.useEffect(() => () => url && URL.revokeObjectURL(url), [url])
  if (isLoading)
    return (
      <SmallText>
        {kindOfType(type) === MediaKind.Picture ||
        kindOfType(type) === MediaKind.Animation
          ? t('Loading the image from IPFS through the node…')
          : t('Loading from IPFS through the node…')}
      </SmallText>
    )
  if (isError || !url)
    return (
      <HStack spacing={2}>
        <SmallText>
          {t('No longer available on IPFS: no node has it.', {
            nsSeparator: '|',
          })}
        </SmallText>
        <Button
          variant="link"
          size="sm"
          isLoading={isFetching}
          onClick={(e) => {
            e.stopPropagation()
            refetch()
          }}
        >
          {t('Retry')}
        </Button>
      </HStack>
    )
  return <MediaElement src={url} type={type} maxH={maxH} bytes={data} />
}

/**
 * A post's first media: inline (base64) or on IPFS. A video or a sound plays in its thread only (`inThread`): in a
 * list, a line says to open the post, and nothing is fetched.
 */
export function PostMedia({
  call: {hasMedia, media, mediaType},
  maxH,
  inThread = false,
}) {
  const {t} = useTranslation()
  if (!hasMedia) return null
  const type = String(mediaType).toLowerCase()
  if (type === 'image/svg+xml')
    return <SmallText>{t('🖼 SVG image, not shown here.')}</SmallText>
  const kind = kindOfType(type)
  const playable = kind === MediaKind.Video || kind === MediaKind.Audio
  if ((!type.startsWith('image/') && !playable) || !media)
    return <SmallText>{t('🖼 Media')}</SmallText>
  if (playable && !inThread)
    return (
      <SmallText>
        {kind === MediaKind.Video
          ? t('🎞 A video: open the post to play it.', {nsSeparator: '|'})
          : t('🎵 A sound: open the post to play it.', {nsSeparator: '|'})}
      </SmallText>
    )
  const cid = ipfsCid(media)
  if (cid) return <IpfsMedia cid={cid} type={type} maxH={maxH} />
  if (media.startsWith('ipfs://')) return null
  return <InlineMedia media={media} type={type} maxH={maxH} />
}

/** A post's media as PostMedia reads each: the first, then those after it (`more`, B-311). */
export const mediaItems = (call) =>
  call.hasMedia
    ? [
        {hasMedia: true, media: call.media, mediaType: call.mediaType},
        ...(call.more || []).map((item) => ({hasMedia: true, ...item})),
      ]
    : []

/**
 * All of a post's media (B-311): one as PostMedia shows it; in a list the first and how many more (nothing else is
 * fetched there), in its thread all of them side by side, two a row, and how many it holds past those read.
 */
export function PostMediaList({call, maxH, inThread = false}) {
  const {t} = useTranslation()
  const items = mediaItems(call)
  if (items.length <= 1)
    return <PostMedia call={call} maxH={maxH} inThread={inThread} />
  if (!inThread)
    return (
      <Stack spacing={1}>
        <PostMedia call={call} maxH={maxH} />
        <SmallText>
          {t('🖼 {{number}} more media: open the post to show them.', {
            number: (call.mediaCount ?? items.length) - 1,
            nsSeparator: '|',
          })}
        </SmallText>
      </Stack>
    )
  return (
    <Stack spacing={1}>
      <SimpleGrid columns={2} spacing={2} w="full">
        {items.map((item, index) => (
          // eslint-disable-next-line react/no-array-index-key
          <Box key={index} minW={0}>
            <PostMedia call={item} maxH={maxH} inThread />
          </Box>
        ))}
      </SimpleGrid>
      {call.mediaCount > items.length && (
        <SmallText>
          {t(
            'The post holds {{number}} more media, not shown: the app shows {{most}} a post.',
            {
              number: call.mediaCount - items.length,
              most: MAX_POST_MEDIA,
              nsSeparator: '|',
            }
          )}
        </SmallText>
      )}
    </Stack>
  )
}

/** Media written in the post itself (base64); a video's or a sound's first bytes for the type check. */
function InlineMedia({media, type, maxH}) {
  const bytes = React.useMemo(() => {
    const kind = kindOfType(type)
    if (kind !== MediaKind.Video && kind !== MediaKind.Audio) return null
    try {
      // 88 base64 characters: 66 bytes, what sniffFormat reads (a WebM's type within 64).
      // Line breaks or spaces in the base64 (other clients wrap it) are left out first.
      return Uint8Array.from(atob(media.replace(/\s/g, '').slice(0, 88)), (c) =>
        c.charCodeAt(0)
      )
    } catch {
      return null
    }
  }, [media, type])
  return (
    <MediaElement
      src={`data:${type};base64,${media}`}
      type={type}
      maxH={maxH}
      bytes={bytes}
    />
  )
}

/**
 * Another's media with "Pictures in posts" at Click to show (TapToShow): one line, nothing downloaded; in a thread (`inThread`) a
 * click on it shows the media, in a list it says to open the post.
 */
function TapToShowMedia({call, maxH, inThread}) {
  const {t} = useTranslation()
  const [shown, setShown] = React.useState(false)
  if (shown)
    return <PostMediaList call={call} maxH={maxH} inThread={inThread} />
  const kind = kindOfType(call.mediaType)
  const count = call.mediaCount ?? mediaItems(call).length
  if (count > 1)
    return inThread ? (
      <Button
        variant="link"
        size="sm"
        alignSelf="flex-start"
        onClick={(e) => {
          e.stopPropagation()
          setShown(true)
        }}
      >
        {t('🖼 {{number}} media. Click to show them.', {
          number: count,
          nsSeparator: '|',
        })}
      </Button>
    ) : (
      <SmallText>
        {t('🖼 {{number}} media: open the post to show them.', {
          number: count,
          nsSeparator: '|',
        })}
      </SmallText>
    )
  if (!inThread)
    return (
      <SmallText>
        {kind === MediaKind.Video &&
          t('🎞 A video: open the post to play it.', {nsSeparator: '|'})}
        {kind === MediaKind.Audio &&
          t('🎵 A sound: open the post to play it.', {nsSeparator: '|'})}
        {kind !== MediaKind.Video &&
          kind !== MediaKind.Audio &&
          t('🖼 A picture: open the post to show it.', {nsSeparator: '|'})}
      </SmallText>
    )
  return (
    <Button
      variant="link"
      size="sm"
      alignSelf="flex-start"
      onClick={(e) => {
        e.stopPropagation()
        setShown(true)
      }}
    >
      {kind === MediaKind.Video && t('🎞 A video. Click to show it.')}
      {kind === MediaKind.Audio && t('🎵 A sound. Click to show it.')}
      {kind !== MediaKind.Video &&
        kind !== MediaKind.Audio &&
        t('🖼 A picture. Click to show it.')}
    </Button>
  )
}

/**
 * A post's text (`lines` clamps it) and, with `media`, its first media; a text hidden (by the user, or with a hidden
 * word: a text on IPFS once fetched) shows as one line instead, a click shows it. Never one's own. With "Pictures in
 * posts" at Click to show (TapToShow), another's media is one line (TapToShowMedia; `inThread`: the post's thread is open).
 */
export function PostBody({
  call,
  lines,
  maxH,
  media = true,
  inThread = false,
  fontSize,
}) {
  const {me, hidden} = useSocial()
  const [shown, setShown] = React.useState(false)
  const cid = ipfsCid(call.message)
  // The same query as PostText's: fetched once.
  const {data} = useIpfsContent(cid)
  const own = call.author === me
  const byUser = !own && hidden.posts.has(String(call.hash).toLowerCase())
  // A text on IPFS is checked once fetched; an invalid reference is no text.
  let text = call.message.startsWith('ipfs://') ? '' : call.message
  if (cid && data) text = textDecoder.decode(data)
  const byWord = !own && hidden.words.matches(text)
  if (!shown && (byUser || byWord))
    return <HiddenLine byUser={byUser} onShow={() => setShown(true)} />
  return (
    <>
      <PostText message={call.message} lines={lines} fontSize={fontSize} />
      {!media && <MediaHint call={call} />}
      {media &&
        (hidden.pictures === PicturesMode.TapToShow && !own && call.hasMedia ? (
          <TapToShowMedia call={call} maxH={maxH} inThread={inThread} />
        ) : (
          <PostMediaList call={call} maxH={maxH} inThread={inThread} />
        ))}
    </>
  )
}

/** The lines of a post's text shown in the lists (the feeds, a topic, a profile) before it is cut, as the phone's. */
export const FEED_TEXT_LINES = 8

/** How a post row shows the post's topic: as a tag under the author, or not (the topic's page). */
export const TopicShown = {Tag: 'tag', Not: 'not'}

/** The color of "OP", Reddit's blue. */
const OP_BLUE = '#0079D3'

/**
 * Who wrote a post and when, beside the picture: the name and the time ago, then the identity in its color (with its
 * age when `withAge`) and the topic. `isOp`: the post's author on their replies and comments, "OP" after the name.
 * With `call`, ⋯ at the end (PostMenu).
 */
export function AuthorLines({
  address,
  time,
  now,
  onProfile,
  withAge = false,
  isOp = false,
  topic = null,
  call = null,
  ...props
}) {
  return (
    <HStack spacing={2} align="flex-start" minW={0} {...props}>
      <Stack spacing={0} flex={1} minW={0}>
        <HStack spacing={1.5} minW={0} align="baseline">
          <NameLink
            address={address}
            onProfile={onProfile}
            fontSize="mdx"
            lineHeight="20px"
            noOfLines={1}
            wordBreak="break-all"
          />
          {isOp && (
            <Text
              as="span"
              fontSize="sm"
              fontWeight={700}
              color={OP_BLUE}
              flexShrink={0}
            >
              OP
            </Text>
          )}
          <Text as="span" color={MUTED} flexShrink={0}>
            ·
          </Text>
          <TimeAgo time={time} now={now} flexShrink={0} />
        </HStack>
        {/* As tall while the identity is being read: the text under it does not move. */}
        <HStack spacing={1.5} minH="18px" fontSize="sm">
          <IdentityLabel address={address} withAge={withAge} fontSize="sm" />
          {topic !== null && <TopicTag name={topic} />}
        </HStack>
      </Stack>
      {call && <PostMenu call={call} />}
    </HStack>
  )
}

/** A person's picture beside what they wrote; a click opens their profile. */
export function AuthorAvatar({address, onProfile, boxSize = 10}) {
  return (
    <PersonAvatar
      address={address}
      boxSize={boxSize}
      rounded="md"
      cursor="pointer"
      onClick={(e) => {
        e.stopPropagation()
        onProfile(address)
      }}
    />
  )
}

/** What the rows of Social's lists share: a click opens them, lit under the pointer. */
export const rowProps = (onOpen) => ({
  w: 'full',
  px: 3,
  py: 3,
  cursor: 'pointer',
  transition: 'background-color 0.15s',
  _hover: {bg: 'gray.50'},
  onClick: unlessSelecting(onOpen),
})

/**
 * A post of the feed: the author's picture, and beside it who and when (with the post's topic, `topicShown`), the text
 * on FEED_TEXT_LINES lines, the image, then the counters. A click opens the thread.
 */
export function PostRow({
  node,
  now,
  onOpen,
  onProfile,
  topicShown = TopicShown.Tag,
}) {
  const {call} = node
  const topic = topicShown === TopicShown.Not ? null : postTopic(node)
  if (node.moderated)
    return (
      <Stack spacing={1} {...rowProps(onOpen)}>
        <ModeratedLine node={node} />
        <ModeratedAnswers node={node} />
      </Stack>
    )
  return (
    <HStack spacing={3} align="flex-start" {...rowProps(onOpen)}>
      <AuthorAvatar address={call.author} onProfile={onProfile} />
      <Stack spacing={1.5} flex={1} minW={0}>
        <AuthorLines
          address={call.author}
          time={call.time}
          now={now}
          onProfile={onProfile}
          topic={topic}
          call={call}
        />
        <PostBody call={call} lines={FEED_TEXT_LINES} maxH="320px" />
        <ActionBar node={node} onAnswers={onOpen} onProfile={onProfile} />
      </Stack>
    </HStack>
  )
}

/** The header of a thread's post or a profile card: the author's picture and lines, the identity with its age. */
export function FullHeader({avatarSize = 10, ...props}) {
  return (
    <HStack spacing={3} align="flex-start">
      <AuthorAvatar
        address={props.address}
        onProfile={props.onProfile}
        boxSize={avatarSize}
      />
      <AuthorLines withAge flex={1} {...props} />
    </HStack>
  )
}
