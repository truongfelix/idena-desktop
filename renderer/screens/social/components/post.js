/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Box, Button, HStack, Stack, Text} from '@chakra-ui/react'
import {SmallText} from '../../../shared/components/components'
import {useIpfsContent} from '../hooks'
import {ipfsCid} from '../calls'
import {useSocial} from '../provider'
import {HiddenLine, PostMenu} from './hide-menu'
import {ActionBar} from './actions'
import {MediaToShow, PostMediaList, mediaItems} from './media'
import {IdentityLabel, NameLink} from './identity'
import {MUTED} from './theme'
import {RichText, TimeAgo, unlessSelecting} from './rich-text'
import {postTopic} from '../topics'
import {PicturesMode} from '../hiding'
import {ModeratedAnswers, ModeratedLine} from './moderated'
import {TopicTag} from './topic'
import {PersonAvatar} from './profile-public'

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

/**
 * Another's media with "Pictures in posts" at Click to show (TapToShow): one line, nothing downloaded; in a thread
 * (`inThread`) a click on it shows the media, in a list it says to open the post.
 */
function TapToShowMedia({call, maxH, inThread}) {
  const [shown, setShown] = React.useState(false)
  if (shown)
    return <PostMediaList call={call} maxH={maxH} inThread={inThread} />
  const items = mediaItems(call)
  return (
    <MediaToShow
      items={items}
      count={call.mediaCount ?? items.length}
      onShow={inThread ? () => setShown(true) : null}
    />
  )
}

/**
 * A post's text (`lines` clamps it) and, with `media`, its first media; a text hidden (by the user, or with a hidden
 * word: a text on IPFS once fetched) shows as one line instead, a click shows it. Never one's own. With "Pictures in
 * posts" at Click to show (TapToShow), another's media is one line (TapToShowMedia; `inThread`: the post's thread is open).
 * `mediaMaxW`: the most width the media take, where the post is only quoted.
 */
export function PostBody({
  call,
  lines,
  maxH,
  mediaMaxW,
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
  const shownMedia =
    hidden.pictures === PicturesMode.TapToShow && !own && call.hasMedia ? (
      <TapToShowMedia call={call} maxH={maxH} inThread={inThread} />
    ) : (
      <PostMediaList call={call} maxH={maxH} inThread={inThread} />
    )
  return (
    <>
      <PostText message={call.message} lines={lines} fontSize={fontSize} />
      {!media && <MediaHint call={call} />}
      {media &&
        (mediaMaxW ? <Box maxW={mediaMaxW}>{shownMedia}</Box> : shownMedia)}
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
        <PostBody call={call} lines={FEED_TEXT_LINES} maxH={420} />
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
