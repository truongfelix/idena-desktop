/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {useQueries} from 'react-query'
import {Box, Flex, HStack, Stack, Text} from '@chakra-ui/react'
import {PrimaryButton} from '../../../shared/components/button'
import {SmallText} from '../../../shared/components/components'
import {useSocial} from '../provider'
import {ipfsCid} from '../calls'
import {
  MAX_POPULAR,
  discoverInput,
  nextLists,
  peopleShown,
  shownLists,
} from '../discover'
import {likeCount} from '../feed'
import {timeAgo} from '../format'
import {ipfsContentQuery} from '../hooks'
import {activeBan} from '../moderation'
import {ModerationContext} from '../moderation-hooks'
import {oneLine, person as personMark, takeWhole} from '../people'
import {trustQuery} from '../profile-hooks'
import {historyDone} from '../scan'
import {topicChannel} from '../topics'
import {SmallFollowChip} from './chips'
import {HeartIcon} from './icons'
import {PersonName} from './identity'
import {ProfilePicture} from './profile-public'
import {useStickyTop} from './profile-tabs'
import {OpenTopicContext, TopicAvatar} from './topic'
import {STRONG} from './theme'

/** The window from which the column has its place: the app opens at 1080, on Windows with its frame in it. */
const WIDE_WINDOW = '(min-width: 1060px)'

const wideWindow = () => global.matchMedia?.(WIDE_WINDOW)

function onWideChange(listener) {
  const query = wideWindow()
  query?.addEventListener('change', listener)
  return () => query?.removeEventListener('change', listener)
}

/** Whether the window has room for the column beside the feed; right from the first draw, so that nothing moves. */
export const useRoomForDiscover = () =>
  React.useSyncExternalStore(
    onWideChange,
    () => Boolean(wideWindow()?.matches),
    () => false
  )

/**
 * The page's side padding where the column has room: 24 px at the size the app opens at, growing to the 80 px of the
 * other pages once the feed (768), the column (280) and the gap (24) fit beside the sidebar (200).
 */
export const DISCOVER_PAGE_PX = 'clamp(24px, calc((100vw - 1275px) / 2), 80px)'

const COLUMN_ID = 'social-discover'

/**
 * For the keyboard, seen once focused: from before the feed, which goes on as one goes down it, straight to the column
 * after it.
 */
export function SkipToDiscover() {
  const {t} = useTranslation()
  return (
    <PrimaryButton
      position="absolute"
      zIndex={3}
      sx={{'&:not(:focus)': {opacity: 0, pointerEvents: 'none'}}}
      onClick={() => document.getElementById(COLUMN_ID)?.focus()}
    >
      {`${t('Discover')} →`}
    </PrimaryButton>
  )
}

/** What a text longer than two lines of the column is cut at, before the browser clamps it. */
const QUOTE_LENGTH = 200

const textDecoder = new TextDecoder()

/** The content of `cids` already read from IPFS, by cid: nothing is asked of the node for this column. */
function useReadIpfs(cids) {
  const unique = [...new Set(cids.filter(Boolean))]
  const results = useQueries(
    unique.map((cid) => ({...ipfsContentQuery(cid), enabled: false}))
  )
  return new Map(unique.map((cid, index) => [cid, results[index]?.data]))
}

/**
 * Why a person is suggested (peopleShown): the Trusts that count now, as their profile says, else who liked their
 * posts; '' while the Trusts are not known.
 */
export function personReason(t, {trustedBy, likedBy}) {
  if (trustedBy === null) return ''
  return trustedBy > 0
    ? t('Trusted by {{count}}', {count: trustedBy})
    : t('Liked by {{count}} people', {count: likedBy})
}

/** A Trust the node did not answer is asked for again this often (ms). */
const RETRY_MS = 60 * 1000

const columnTrustQuery = ({address}) => ({
  ...trustQuery(address),
  refetchInterval: (_, query) =>
    query.state.status === 'error' ? RETRY_MS : false,
})

/** The height of the note over the page (AdBanner), then of the ↑ button's corner (back-to-top.js), in pixels. */
const AROUND = 56 + 88

/** Between the page's pinned tabs and the column, in pixels. */
const GAP = 8

function Section({title, children}) {
  const id = React.useId()
  return (
    <Stack as="section" aria-labelledby={id} spacing={1}>
      <Text id={id} as="h2" fontSize="md" fontWeight={600} color={STRONG}>
        {title}
      </Text>
      <Stack as="ul" spacing={0} listStyleType="none">
        {children}
      </Stack>
    </Stack>
  )
}

const rowButton = {
  as: 'button',
  type: 'button',
  textAlign: 'left',
  rounded: 'md',
  _hover: {bg: 'gray.50'},
}

/**
 * A topic or a person: the picture, the name over why it is here, and its Follow chip, on a line of its own where a
 * translation leaves no room beside the name.
 */
function FollowRow({picture, name, reason, onOpen, follow}) {
  return (
    <Flex as="li" align="center" wrap="wrap" py={1} sx={{columnGap: '8px'}}>
      <HStack
        {...rowButton}
        spacing={2}
        flex="1 1 124px"
        minW={0}
        onClick={onOpen}
      >
        {picture}
        <Box as="span" flex={1} minW={0}>
          <Text
            as="span"
            fontSize="sm"
            fontWeight={500}
            color={STRONG}
            noOfLines={1}
            wordBreak="break-all"
          >
            {name}
          </Text>
          <SmallText as="span" display="block">
            {reason}
          </SmallText>
        </Box>
      </HStack>
      {follow}
    </Flex>
  )
}

/** A popular post: who, its likes, and its first words, or what it holds; no media. */
function PopularRow({node, text, onOpen}) {
  const {t} = useTranslation()
  const likes = likeCount(node)
  return (
    <Box as="li">
      <Box {...rowButton} w="full" py={1.5} onClick={onOpen}>
        <HStack as="span" spacing={2} fontSize="sm">
          <Text
            as="span"
            flex={1}
            minW={0}
            fontWeight={500}
            color={STRONG}
            noOfLines={1}
            wordBreak="break-all"
          >
            <PersonName address={node.call.author} />
          </Text>
          <HStack
            as="span"
            role="img"
            aria-label={t('{{count}} likes', {count: likes})}
            spacing={1}
            color="muted"
            flexShrink={0}
          >
            <HeartIcon boxSize={4} />
            <span>{likes}</span>
          </HStack>
        </HStack>
        <SmallText as="span" noOfLines={2} wordBreak="break-word">
          {text}
        </SmallText>
      </Box>
    </Box>
  )
}

/**
 * The column beside the Feed (discover.js): active topics, people to follow, popular posts; a section with nothing is
 * left out, the column's place stays. It keeps still while the feed scrolls, and scrolls on its own when it is taller
 * than the window. Its end stays above the ↑ button (back-to-top.js).
 */
export function DiscoverColumn({now, openThread, openProfile}) {
  const {t} = useTranslation()
  const {
    shownFeed,
    hidden,
    me,
    people,
    setPerson,
    followedTopics,
    setTopicFollowed,
    profiles,
    cache,
  } = useSocial()
  const {state: moderation, epoch} = React.useContext(ModerationContext)
  const openTopic = React.useContext(OpenTopicContext)
  const columnRef = React.useRef()
  const top = useStickyTop(columnRef) + GAP

  const allRead = Boolean(cache) && historyDone(cache)
  const input = React.useMemo(
    () => ({
      ...discoverInput({
        feed: shownFeed,
        hidden,
        me,
        people,
        profiles,
        allRead,
      }),
      isBanned: (address) => Boolean(activeBan(moderation, address, epoch)),
    }),
    [allRead, epoch, hidden, me, moderation, people, profiles, shownFeed]
  )
  const [lists, setLists] = React.useState(() =>
    nextLists(null, {...input, now})
  )
  React.useEffect(() => {
    const column = columnRef.current
    // Not under the mouse, nor under the keyboard's focus (one left by a click does not count).
    const isHeld = Boolean(
      column?.matches(':hover') || column?.querySelector(':focus-visible')
    )
    setLists((current) => nextLists(current, {...input, now}, isHeld))
  }, [input, now])
  const {
    topics,
    people: suggested,
    popular,
  } = React.useMemo(() => shownLists(lists, input), [input, lists])

  const pictureOf = (address) => {
    const profile = profiles?.[address]
    return profile?.inStanding && profile.picture
      ? ipfsCid(profile.picture)
      : null
  }
  const readIpfs = useReadIpfs([
    ...suggested.map(({address}) => pictureOf(address)),
    ...popular.map(({call}) => ipfsCid(call.message)),
  ])

  const trusts = useQueries(suggested.map(columnTrustQuery))
  const persons = peopleShown(suggested, trusts)

  const quotes = popular
    .map((node) => {
      const {message, author, hasMedia} = node.call
      const bytes = readIpfs.get(ipfsCid(message))
      let text = message
      if (message.startsWith('ipfs://'))
        text = bytes ? textDecoder.decode(bytes) : ''
      // A text on IPFS is checked for the hidden words once read, as in the feed (PostBody).
      if (author !== me && hidden.words.matches(text)) return null
      const words = oneLine(takeWhole(text, QUOTE_LENGTH))
      return {
        node,
        text:
          words ||
          (hasMedia && !message ? t('🖼 Media') : null) ||
          t('Text on IPFS'),
      }
    })
    .filter(Boolean)
    .slice(0, MAX_POPULAR)

  return (
    <Box
      ref={columnRef}
      id={COLUMN_ID}
      tabIndex={-1}
      outline="none"
      as="aside"
      aria-label={t('Discover')}
      position="sticky"
      top={`${top}px`}
      flex="0 0 auto"
      w="clamp(248px, 23vw, 280px)"
      ml={6}
      // From under the tabs (the page's top padding is 24 px) to the ↑ button.
      maxH={`calc(100vh - ${AROUND + 24 + top}px)`}
      overflowY="auto"
      // Room for the focus ring, which the scrolling would cut.
      p="3px"
    >
      <Stack spacing={5}>
        {topics.length > 0 && (
          <Section title={t('Active topics')}>
            {topics.map(({name, people: writers, posts, lastTime}) => (
              <FollowRow
                key={name}
                picture={<TopicAvatar name={name} boxSize={8} />}
                name={topicChannel(name)}
                reason={
                  writers > 0
                    ? t('{{count}} people this week', {count: writers})
                    : t('{{count}} posts  ·  last activity {{ago}}', {
                        count: posts,
                        ago: timeAgo(lastTime, now),
                      })
                }
                onOpen={() => openTopic(name)}
                follow={
                  <SmallFollowChip
                    isFollowing={followedTopics.includes(name)}
                    onClick={() =>
                      setTopicFollowed(name, !followedTopics.includes(name))
                    }
                  />
                }
              />
            ))}
          </Section>
        )}
        {persons.length > 0 && (
          <Section title={t('People to follow')}>
            {persons.map(({address, ...person}) => (
              <FollowRow
                key={address}
                picture={
                  <ProfilePicture
                    address={address}
                    // A picture not read yet stays the robot until the feed or the profile reads it.
                    profile={
                      readIpfs.get(pictureOf(address))
                        ? profiles[address]
                        : null
                    }
                    boxSize={8}
                    rounded="md"
                  />
                }
                name={<PersonName address={address} />}
                // The line keeps its height while the Trust is read.
                reason={personReason(t, person) || '\u00a0'}
                onOpen={() => openProfile(address)}
                follow={
                  <SmallFollowChip
                    isFollowing={Boolean(people[address]?.following)}
                    onClick={() => {
                      const current = people[address] || personMark(address)
                      setPerson({...current, following: !current.following})
                    }}
                  />
                }
              />
            ))}
          </Section>
        )}
        {quotes.length > 0 && (
          <Section title={t('Popular this week')}>
            {quotes.map(({node, text}) => (
              <PopularRow
                key={node.id}
                node={node}
                text={text}
                onOpen={() => openThread(node.id)}
              />
            ))}
          </Section>
        )}
      </Stack>
    </Box>
  )
}
