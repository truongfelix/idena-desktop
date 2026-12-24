/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {
  Box,
  Button,
  Divider,
  Flex,
  HStack,
  IconButton,
  Stack,
  Text,
} from '@chakra-ui/react'
import {SmallText} from '../../../shared/components/components'
import {PrimaryButton, SecondaryButton} from '../../../shared/components/button'
import {useSocial} from '../provider'
import {displayName} from '../people'
import {ipfsCid} from '../calls'
import {clockTime, dayText, daysAgo, fullTime} from '../format'
import {useIpfsContent} from '../hooks'
import {decryptIpfsText, unreadCount} from '../messages'
import {KEY_LINE, isGroupKey, previousKeyLines} from '../groups'
import {
  answeredMessage,
  canAnswer,
  chatRows,
  isEventLine,
  isMessageLike,
  splitLikes,
} from '../chat-rows'
import {useKeptState} from '../kept-state'
import {scrollingParent} from '../scrolling'
import {messagesPending} from '../scan'
import {LIKED, LINK, MUTED, STRONG} from '../components/theme'
import {
  BackIcon,
  CloseIcon,
  DownIcon,
  GlobeIcon,
  HeartFilledIcon,
  HeartIcon,
  LockIcon,
  ReplyIcon,
} from '../components/icons'
import {RichText, TimeAgo} from '../components/rich-text'
import {rowProps} from '../components/post'
import {MediaItems, MediaToShow} from '../components/media'
import {MentionTextarea} from '../components/mention-textarea'
import {PicturesMode} from '../hiding'
import {MediaKind, kindOfType} from '../media-type'
import {useAutoGrow} from '../components/auto-grow'
import {Rows} from './common'
import {PersonAvatar} from '../components/profile-public'
import {
  AddMessageCode,
  LinkButton,
  MyMessageCode,
  NewChatSearch,
} from './new-chat'
import {BannedLabel} from '../components/identity'
import {GroupAvatar, GroupEventLine, GroupMembers, groupTitle} from './groups'

/** The most characters of a message written here (the fee grows with the text). */
const MAX_MESSAGE = 2000

/** The people of a conversation as a title: their names, or short addresses. */
const othersTitle = (others, names) =>
  others.map((address) => displayName(address, names)).join(', ')

/** A conversation's title: a group's (groupTitle), else its people's names. */
const titleOf = (conversation, me, names) =>
  conversation.group
    ? groupTitle(conversation.group, me, names)
    : othersTitle(conversation.others, names)

/** One line of a message for the list: its text, or what it is. */
function preview(message, t) {
  if (isMessageLike(message)) return t('❤️ Liked a message')
  if (message.text.startsWith('ipfs://')) return t('Text on IPFS')
  if (message.text) return message.text.replace(/\s+/g, ' ')
  if (message.hasMedia)
    return (
      {
        [MediaKind.Video]: t('🎞 Video'),
        [MediaKind.Audio]: t('🎵 Sound'),
      }[kindOfType(message.mediaType)] ?? t('🖼 Picture')
    )
  return '…'
}

/** A conversation's last line for the list: a group's removal or change, else its last message. */
function lastLine(conversation, me, t) {
  if (conversation.removedMe) return t('You were removed from the group')
  if (conversation.last.kind === KEY_LINE) return t('Group change')
  const line = preview(conversation.last, t)
  return conversation.last.from === me
    ? t('You: {{text}}', {text: line, nsSeparator: '|'})
    : line
}

/** Why no message can be sent to `addresses`: no public key is known for them. */
function NoKeyText({addresses, names}) {
  const {t} = useTranslation()
  const [adding, setAdding] = React.useState(false)
  return (
    <Stack spacing={1}>
      <Text fontSize="sm" color="red.text">
        {t(
          '{{names}} cannot receive private messages: no public key is known for them (never an Idena identity, and no transaction they signed on Idena Social), so nothing can be encrypted for them.',
          {names: othersTitle(addresses, names), nsSeparator: '|'}
        )}
      </Text>
      {addresses.length === 1 && (
        <>
          <LinkButton onClick={() => setAdding(true)}>
            {t('Add their message code')}
          </LinkButton>
          <AddMessageCode
            address={addresses[0]}
            isOpen={adding}
            onClose={() => setAdding(false)}
          />
        </>
      )}
    </Stack>
  )
}

/**
 * The Inbox's Messages, as the phone app's: the conversations, the latest first, with what was not read; Requests
 * (strangers) behind their own line. A click opens the conversation.
 */
export function MessagesList({now, openChat, newGroup}) {
  const {t} = useTranslation()
  const {conversations, chatStore, names, me, cache} = useSocial()
  const [requests, setRequests] = React.useState(false)
  const [showCode, setShowCode] = React.useState(false)
  const waiting = conversations.filter(({isRequest}) => isRequest).length
  const shown = conversations.filter(({isRequest}) => isRequest === requests)
  let empty = t('No conversation yet.')
  if (requests) empty = t('No request.')
  else if (cache && messagesPending(cache))
    empty = t(
      'No conversation yet. The messages of the blocks read before are still being read.'
    )
  return (
    <Stack spacing={3} w="full">
      {requests && (
        <Button
          variant="link"
          alignSelf="flex-start"
          onClick={() => setRequests(false)}
        >
          <BackIcon boxSize={4} mr={1} />
          {t('Conversations')}
        </Button>
      )}
      {!requests && waiting > 0 && (
        <Button
          variant="link"
          alignSelf="flex-start"
          onClick={() => setRequests(true)}
        >
          {t('Requests ({{count}})', {count: waiting})} ›
        </Button>
      )}
      {!requests && (
        <>
          <NewChatSearch openChat={openChat} />
          <HStack spacing={4}>
            <LinkButton onClick={newGroup}>{t('New group')}</LinkButton>
            <LinkButton onClick={() => setShowCode(true)}>
              {t('My message code')}
            </LinkButton>
          </HStack>
          <MyMessageCode isOpen={showCode} onClose={() => setShowCode(false)} />
        </>
      )}
      {requests && (
        <SmallText>
          {t(
            'Messages from people you do not follow and never wrote to. Answer or accept to move them to your conversations.'
          )}
        </SmallText>
      )}
      {shown.length === 0 && <SmallText>{empty}</SmallText>}
      <Rows>
        {shown.map((conversation) => {
          const unread = unreadCount(
            conversation,
            me,
            chatStore.seen[conversation.key],
            chatStore.readBefore
          )
          return (
            <HStack
              key={conversation.key}
              spacing={3}
              {...rowProps(() => openChat(conversation.key))}
            >
              <Box position="relative">
                {conversation.group ? (
                  <GroupAvatar boxSize={12} />
                ) : (
                  <PersonAvatar
                    address={conversation.others[0]}
                    boxSize={12}
                    rounded="md"
                  />
                )}
                {conversation.isGroup && !conversation.group && (
                  <Text
                    position="absolute"
                    bottom={-1}
                    right={-1}
                    fontSize="xs"
                    bg="gray.100"
                    rounded="full"
                    px={1}
                  >
                    +{conversation.others.length - 1}
                  </Text>
                )}
              </Box>
              <Stack spacing={0} flex={1} minW={0}>
                <Text
                  fontWeight={unread > 0 ? 700 : 600}
                  fontSize="md"
                  color={STRONG}
                  noOfLines={1}
                >
                  {titleOf(conversation, me, names)}
                </Text>
                <Text
                  fontSize="sm"
                  fontWeight={unread > 0 ? 600 : 400}
                  color={unread > 0 ? STRONG : MUTED}
                  noOfLines={1}
                >
                  {lastLine(conversation, me, t)}
                </Text>
              </Stack>
              <Stack spacing={0.5} align="flex-end">
                <TimeAgo time={conversation.last.time} now={now} />
                {unread > 0 && (
                  <Text
                    fontSize="xs"
                    color="white"
                    bg="blue.solid"
                    rounded="full"
                    minW={5}
                    textAlign="center"
                    px={1.5}
                  >
                    {unread}
                  </Text>
                )}
              </Stack>
            </HStack>
          )
        })}
      </Rows>
    </Stack>
  )
}

/** A message's text, from IPFS (encrypted with its textPassword) when the website stored it there. */
export function MessageText({text, textPassword, ...props}) {
  const {t} = useTranslation()
  const cid = ipfsCid(text)
  const {data, isLoading} = useIpfsContent(cid)
  const [opened, setOpened] = React.useState(undefined)
  React.useEffect(() => {
    let alive = true
    if (!cid || !data) return undefined
    decryptIpfsText(data, textPassword).then(
      (plain) => alive && setOpened(plain)
    )
    return () => {
      alive = false
    }
  }, [cid, data, textPassword])
  if (!cid) return <RichText text={text} fontSize="md" {...props} />
  if (isLoading || (data && opened === undefined))
    return (
      <SmallText>{t('Loading the text from IPFS through the node…')}</SmallText>
    )
  if (!data)
    return (
      <SmallText>
        {t('No longer available on IPFS: no node has it.', {
          nsSeparator: '|',
        })}
      </SmallText>
    )
  if (opened === null)
    return <SmallText>{t('The text on IPFS does not open.')}</SmallText>
  return <RichText text={opened} fontSize="md" {...props} />
}

/** A line between two days of a conversation: "Today", "Yesterday" or the date. */
function DayLine({time, now}) {
  const {t, i18n} = useTranslation()
  const days = daysAgo(time, now)
  let text = dayText(time, now, i18n?.language)
  if (days <= 0) text = t('Today')
  else if (days === 1) text = t('Yesterday')
  return (
    <HStack spacing={3} py={3} color={MUTED} fontSize="sm" fontWeight={500}>
      <Divider flex={1} />
      <Text>{text}</Text>
      <Divider flex={1} />
    </HStack>
  )
}

/** The message another answers, above it: its author and its start; a click shows it. */
function QuotedMessage({message, names, me, onClick = undefined, ...props}) {
  const {t} = useTranslation()
  return (
    <Box
      as={onClick ? 'button' : 'div'}
      type={onClick ? 'button' : undefined}
      textAlign="left"
      borderLeftWidth={2}
      borderColor={LINK}
      pl={2}
      fontSize="sm"
      minW={0}
      onClick={onClick}
      {...props}
    >
      <Text fontWeight={600} color={STRONG} noOfLines={1}>
        {message.from === me ? t('You') : displayName(message.from, names)}
      </Text>
      <Text color={MUTED} noOfLines={2} wordBreak="break-word">
        {preview(message, t)}
      </Text>
    </Box>
  )
}

/**
 * A message's picture, video or sound. `asks`: nothing is fetched before a click (a stranger's message, or "Pictures in
 * posts" not at Show). The messages of the older contracts kept no media.
 */
function MessageMedia({message, mine, asks}) {
  const {t} = useTranslation()
  const [shown, setShown] = React.useState(false)
  if (!message.media)
    return (
      <SmallText>{t('A picture of an older message, not kept here')}</SmallText>
    )
  return asks && !mine && !shown ? (
    <MediaToShow items={[message]} onShow={() => setShown(true)} />
  ) : (
    <MediaItems items={[message]} maxH={320} />
  )
}

/** What can be done with a message, beside it: shown under the pointer, or reached with the keyboard. */
function BubbleButton({label, ...props}) {
  return (
    <IconButton
      variant="ghost"
      size="sm"
      isRound
      color={MUTED}
      aria-label={label}
      title={label}
      opacity={0}
      _groupHover={{opacity: 1}}
      _focus={{opacity: 1, boxShadow: 'outline'}}
      {...props}
    />
  )
}

/**
 * A message, the account's on the right. Those one person sent in a row are one group: the name above the first
 * (`showSender`: more than two people), the time under the last. `answered`: the message it answers, when it was read;
 * `onReply` answers it by name (none for a message without an id). `likes`: who liked it, one's own like on its way too;
 * `onLike` likes it (none for one's own message, or one already liked).
 */
function Bubble({
  message,
  mine,
  isFirst,
  isLast,
  showSender,
  answered,
  isMarked,
  asksMedia,
  onShowAnswered,
  onReply,
  likes,
  onLike,
  canLike,
}) {
  const {t, i18n} = useTranslation()
  const {names, me} = useSocial()
  const likedBy = t('Liked by {{names}}', {
    names: likes
      .map((address) =>
        address === me ? t('You') : displayName(address, names)
      )
      .join(', '),
  })
  return (
    <HStack
      role="group"
      data-message={message.hash}
      spacing={1}
      pt={isFirst ? 3 : 0.5}
      flexDirection={mine ? 'row-reverse' : 'row'}
    >
      <Stack
        spacing={0.5}
        maxW="80%"
        minW={0}
        align={mine ? 'flex-end' : 'flex-start'}
      >
        {showSender && !mine && isFirst && (
          <Text fontSize="sm" fontWeight={600} color={STRONG} px={3}>
            {displayName(message.from, names)}
            {'  '}
            <BannedLabel address={message.from} fontSize="xs" />
          </Text>
        )}
        <Stack
          spacing={1}
          maxW="full"
          bg={mine ? 'blue.020' : 'gray.50'}
          color={STRONG}
          rounded="xl"
          borderBottomRightRadius={mine && isLast ? 'sm' : undefined}
          borderBottomLeftRadius={!mine && isLast ? 'sm' : undefined}
          px={3}
          py={2}
          title={fullTime(message.time, i18n?.language)}
          transition="box-shadow 0.3s"
          boxShadow={isMarked ? 'outline' : undefined}
        >
          {answered && (
            <QuotedMessage
              message={answered}
              names={names}
              me={me}
              onClick={onShowAnswered}
            />
          )}
          {message.isReply && !answered && (
            <SmallText>{t('↩ An answer to another message')}</SmallText>
          )}
          {message.text && (
            <MessageText
              text={message.text}
              textPassword={message.textPassword}
              // Blue on the blue of one's own messages does not read.
              linkProps={
                mine
                  ? {color: 'inherit', textDecoration: 'underline'}
                  : undefined
              }
            />
          )}
          {message.hasMedia && (
            <MessageMedia message={message} mine={mine} asks={asksMedia} />
          )}
        </Stack>
        {likes.length > 0 && (
          <HStack
            spacing={1}
            px={2}
            color={LIKED}
            fontSize="sm"
            role="img"
            aria-label={likedBy}
            title={likedBy}
          >
            <HeartFilledIcon boxSize={4} />
            <Text>{likes.length}</Text>
          </HStack>
        )}
        {isLast && (
          <SmallText px={1}>
            {clockTime(message.time, i18n?.language)}
          </SmallText>
        )}
      </Stack>
      {onLike && (
        <BubbleButton
          label={t('Like')}
          icon={<HeartIcon />}
          _hover={{color: LIKED}}
          isDisabled={!canLike}
          onClick={onLike}
        />
      )}
      {onReply && (
        <BubbleButton
          label={t('Reply')}
          icon={<ReplyIcon />}
          onClick={onReply}
        />
      )}
    </HStack>
  )
}

/**
 * The kind of a new conversation's messages (contract v7, Q-70): private, the recipients hidden (the default, as the
 * website); private with the recipients shown; public, anyone can read it.
 */
function MessageKindChoice({kind, onChange}) {
  const {t} = useTranslation()
  const kinds = [
    ['private', t('Private')],
    ['clear', t('Private, recipients shown')],
    ['public', t('Public')],
  ]
  return (
    <HStack spacing={2} wrap="wrap">
      {kinds.map(([value, label]) => (
        <Button
          key={value}
          size="sm"
          variant={kind === value ? 'solid' : 'outline'}
          onClick={() => onChange(value)}
        >
          {label}
        </Button>
      ))}
    </HStack>
  )
}

/**
 * What a conversation shows of who reads it, by its kind: 'group' (a group of the older contract), or a kind of
 * contract v7 (message-format.js): 'private' (recipients hidden), 'clear' (recipients shown), 'public'.
 */
export function conversationNote(kind, t) {
  if (kind === 'group')
    return t(
      "Only the group's members can read its messages. Who writes and when is public, on the chain for good. The group's name and members are not; how many they are shows each time its creator hands out a key."
    )
  if (kind === 'public')
    return t(
      'Anyone can read these messages: the text, who writes, who gets it and when are public, on the chain for good.',
      {nsSeparator: '|'}
    )
  if (kind === 'clear')
    return t(
      'Only the people in the conversation can read the text. Who writes, who gets it, when and how long the message is are public, on the chain for good.'
    )
  return t(
    'Only the people in the conversation can read the text. Who writes, when, how long the message is and how many people it goes to are public, on the chain for good; who gets it is not.'
  )
}

/**
 * Whether the conversation of `chatKey` is one `me` is not in (Q-71: opened by its key alone): read only, no kind to
 * choose, nothing to send (it would start another conversation, one with the account in it). The groups of the older
 * contract are not keyed by their members.
 */
export function isReadOnlyChat(chatKey, me) {
  if (!me || isGroupKey(chatKey)) return false
  return !chatKey
    .replace(/^(clear|public):/, '')
    .split('-')
    .includes(me)
}

/** The conversation of `chatKey` as the views show it: who is in it, its kind and its title. */
function useChat(chatKey) {
  const {me, names, conversations} = useSocial()
  const conversation = conversations.find(({key}) => key === chatKey)
  const group = conversation?.group ?? null
  const isGroupChat = isGroupKey(chatKey)
  // Contract v7 (message-format.js): "clear:" and "public:" keys hold those kinds' conversations, the others private.
  const kindPrefix = /^(clear|public):/.exec(chatKey)
  const kind = kindPrefix ? kindPrefix[1] : 'private'
  const peopleKey = kindPrefix ? chatKey.slice(kindPrefix[0].length) : chatKey
  let others =
    conversation?.others ??
    (isGroupChat ? [] : peopleKey.split('-').filter((a) => a !== me))
  if (others.length === 0) others = [me]
  const title = group
    ? groupTitle(group, me, names)
    : othersTitle(others, names)
  return {conversation, group, isGroupChat, kind, peopleKey, others, title}
}

/** A conversation's picture and title, in the page's pinned line beside Back. */
export function ChatTitle({chatKey, openProfile}) {
  const {conversation, group, isGroupChat, others, title} = useChat(chatKey)
  if (isGroupChat && !group) return null
  const isOne = !group && others.length === 1
  return (
    <HStack
      spacing={3}
      flex={1}
      minW={0}
      cursor={isOne ? 'pointer' : undefined}
      onClick={isOne ? () => openProfile(others[0]) : undefined}
    >
      {group ? (
        <GroupAvatar boxSize={8} />
      ) : (
        <PersonAvatar address={others[0]} boxSize={8} rounded="md" />
      )}
      <Stack spacing={0} minW={0}>
        <Text fontSize="mdx" fontWeight={600} color={STRONG} noOfLines={1}>
          {title}
        </Text>
        {group && !conversation.removedMe && <GroupMembers group={group} />}
        {!group && others[0] && (
          <BannedLabel address={others[0]} fontSize="sm" />
        )}
      </Stack>
    </HStack>
  )
}

/** How near its end (pixels) a conversation counts as read to the end: it then follows new messages. */
const NEAR_END = 120

/**
 * Keeps a conversation at its end: opened there, and following what arrives, or grows, while the user is at the end.
 * `boxRef`: the box holding all of it, drawn once `ready`. Returns {atEnd, toEnd}.
 */
function useStickToEnd(boxRef, ready) {
  const [atEnd, setAtEnd] = React.useState(true)
  const atEndRef = React.useRef(true)
  const areaRef = React.useRef(null)
  const toEnd = React.useCallback(() => {
    const area = areaRef.current
    if (area) area.scrollTop = area.scrollHeight
  }, [])
  React.useEffect(() => {
    const area = scrollingParent(boxRef.current)
    if (!area) return undefined
    areaRef.current = area
    toEnd()
    const onScroll = () => {
      atEndRef.current =
        area.scrollHeight - area.scrollTop - area.clientHeight < NEAR_END
      setAtEnd(atEndRef.current)
    }
    area.addEventListener('scroll', onScroll, {passive: true})
    const grown = new ResizeObserver(() => {
      if (atEndRef.current) toEnd()
      else onScroll()
    })
    grown.observe(boxRef.current)
    return () => {
      area.removeEventListener('scroll', onScroll)
      grown.disconnect()
    }
  }, [boxRef, ready, toEnd])
  return {atEnd, toEnd}
}

/**
 * The box to write a message, pinned at the bottom: it grows with the text, Enter sends (the fee's dialog still asks)
 * and Shift+Enter starts a new line. `replyTo`: the message answered, quoted above it.
 */
function Composer({
  value,
  onChange,
  people,
  canSend,
  onSend,
  replyTo,
  onCancelReply,
}) {
  const {t} = useTranslation()
  const {names, me} = useSocial()
  const ref = React.useRef()
  useAutoGrow(ref, value, {min: 40, maxShare: 0.3})
  React.useEffect(() => {
    if (replyTo) ref.current?.focus()
  }, [replyTo])
  return (
    <Stack spacing={2}>
      {replyTo && (
        <HStack spacing={2}>
          <QuotedMessage message={replyTo} names={names} me={me} flex={1} />
          <IconButton
            variant="ghost"
            size="sm"
            isRound
            aria-label={t('Cancel')}
            title={t('Cancel')}
            icon={<CloseIcon boxSize={4} />}
            onClick={onCancelReply}
          />
        </HStack>
      )}
      <HStack spacing={2} align="flex-end">
        <MentionTextarea
          ref={ref}
          value={value}
          onValue={onChange}
          first={people}
          above
          rows={1}
          minH={10}
          resize="none"
          rounded="xl"
          maxLength={MAX_MESSAGE}
          placeholder={t('Message')}
          onKeyDown={(e) => {
            // An Enter that ends a composed character (IME) is not one to send.
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing)
              return
            e.preventDefault()
            if (canSend && !e.repeat) onSend()
          }}
        />
        <PrimaryButton
          h={10}
          title={t('Enter sends, Shift+Enter starts a new line')}
          isDisabled={!canSend}
          onClick={onSend}
        >
          {t('Send')}
        </PrimaryButton>
      </HStack>
    </Stack>
  )
}

/**
 * The conversation of `chatKey`, as the phone app's: its messages, oldest first, the account's on the right; Accept
 * for a request; and the box to answer, sent to every other participant after the fee is shown.
 */
export function ChatView({chatKey, now, openChat}) {
  const {t} = useTranslation()
  const {
    me,
    names,
    markChatSeen,
    messageKeys,
    lookUpKeys,
    sendMessage,
    likeMessage,
    acceptChat,
    sending,
    hidden,
  } = useSocial()
  const {conversation, group, isGroupChat, kind, peopleKey, others} =
    useChat(chatKey)
  const readOnly = isReadOnlyChat(chatKey, me)
  const {shown: messages, likes} = React.useMemo(
    () => splitLikes(conversation?.messages ?? []),
    [conversation]
  )
  // Kept per people while the app runs: leaving the conversation, or another kind of it, does not lose what is written.
  const [draft, setDraft] = useKeptState(`chat.draft:${peopleKey}`, '')
  const [replyTo, setReplyTo] = React.useState(null)
  const [marked, setMarked] = React.useState(null)
  const boxRef = React.useRef()
  const {atEnd, toEnd} = useStickToEnd(boxRef, !isGroupChat || Boolean(group))

  const othersKey = isGroupChat ? '' : others.join('-')
  React.useEffect(() => {
    if (othersKey) lookUpKeys(othersKey.split('-'))
    // Once per conversation; a key found missing is asked again after a scan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [othersKey, messageKeys])

  // The last message the user was at the end for: what came after it, while reading above, is said by a button.
  const last = messages[messages.length - 1]
  const [seenLast, setSeenLast] = React.useState(last?.hash)
  const hasNewBelow = !atEnd && last?.hash !== seenLast
  React.useEffect(() => {
    if (atEnd) setSeenLast(last?.hash)
  }, [atEnd, last])
  React.useEffect(() => {
    // One's own message shows, wherever the user was.
    if (last?.from === me) toEnd()
    // On a new last message only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last?.hash])
  React.useEffect(() => {
    if (conversation) markChatSeen(conversation)
    // On a new message or like only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation?.last?.hash])

  React.useEffect(() => {
    if (!marked) return undefined
    const timer = setTimeout(() => setMarked(null), 1500)
    return () => clearTimeout(timer)
  }, [marked])
  const show = ({hash}) => {
    boxRef.current
      ?.querySelector(`[data-message="${CSS.escape(hash)}"]`)
      ?.scrollIntoView({block: 'center', behavior: 'smooth'})
    setMarked(hash)
  }

  // A public message is not encrypted: no key to look up.
  const needsKeys = !isGroupChat && kind !== 'public'
  const noKey = needsKeys
    ? others.filter((address) => messageKeys[address] === '')
    : []
  const looking =
    needsKeys && others.some((address) => messageKeys[address] === undefined)
  const previous = React.useMemo(() => previousKeyLines(messages), [messages])
  const rows = React.useMemo(() => chatRows(messages), [messages])
  const canWrite = !conversation?.removedMe && !group && !readOnly

  if (isGroupChat && !group)
    return (
      <SmallText>{t('This group is not in the blocks read so far.')}</SmallText>
    )

  const text = draft.trim()
  const canSend =
    sending.canAct && text !== '' && noKey.length === 0 && !looking
  // Sending does not accept a request: once the message is in a block, the conversation holds one of the account's and
  // leaves Requests; a send that fails leaves it there. The text stays until the message is sent (the fee's dialog can
  // be cancelled), and one changed meanwhile stays too.
  const send = () =>
    sendMessage(others, text, kind, {
      replyTo: replyTo?.messageId ?? null,
      onSent: () => {
        setDraft((current) => (current.trim() === text ? '' : current))
        setReplyTo(null)
      },
    })

  return (
    // The box around lets the bottom margin through: a Stack takes its children's away.
    <Box w="full">
      {/* As tall as the page's area: the box to write stays at the bottom of a short conversation. */}
      <Flex ref={boxRef} direction="column" minH="calc(100vh - 210px)" mb={-6}>
        <HStack
          spacing={2}
          align="flex-start"
          bg="gray.50"
          rounded="lg"
          px={3}
          py={2}
          color={MUTED}
        >
          {kind === 'public' ? (
            <GlobeIcon boxSize={4} mt={0.5} />
          ) : (
            <LockIcon boxSize={4} mt={0.5} />
          )}
          <SmallText>{conversationNote(group ? 'group' : kind, t)}</SmallText>
        </HStack>
        {messages.length === 0 && (
          <SmallText pt={4}>{t('No message yet.')}</SmallText>
        )}
        <Box flex={1} pb={3}>
          {rows.map((row) => {
            if (row.day)
              return <DayLine key={`day-${row.day}`} time={row.day} now={now} />
            const {message} = row
            if (isEventLine(message))
              return (
                <GroupEventLine
                  key={message.hash}
                  line={message}
                  previous={previous[message.hash]}
                />
              )
            const answered = answeredMessage(messages, message)
            const id = String(message.messageId ?? '')
            const likers = likes.get(id) ?? []
            const liking = sending.pendingMessageLikes.has(id)
            const liked = liking || likers.includes(me)
            return (
              <Bubble
                key={message.hash}
                message={message}
                mine={message.from === me}
                isFirst={row.isFirst}
                isLast={row.isLast}
                showSender={others.length > 1 || Boolean(group)}
                answered={answered}
                isMarked={marked === message.hash}
                asksMedia={
                  conversation.isRequest ||
                  hidden.pictures !== PicturesMode.Show
                }
                onShowAnswered={() => show(answered)}
                likes={
                  liking && !likers.includes(me) ? [...likers, me] : likers
                }
                canLike={sending.canAct && noKey.length === 0 && !looking}
                onLike={
                  canWrite &&
                  canAnswer(message) &&
                  message.from !== me &&
                  !isMessageLike(message) &&
                  !liked
                    ? () => likeMessage(others, message.messageId, kind)
                    : null
                }
                onReply={
                  canWrite && canAnswer(message) && !isMessageLike(message)
                    ? () => setReplyTo(message)
                    : null
                }
              />
            )
          })}
        </Box>
        {/* Pinned over the scrolling area's 24 px bottom padding too. */}
        <Stack
          spacing={2}
          position="sticky"
          bottom={-6}
          zIndex={1}
          bg="surface"
          pt={2}
          pb={6}
        >
          {hasNewBelow && (
            <Button
              position="absolute"
              top={-10}
              left="50%"
              transform="translateX(-50%)"
              size="sm"
              rounded="full"
              colorScheme="blue"
              boxShadow="md"
              rightIcon={<DownIcon boxSize={4} />}
              onClick={toEnd}
            >
              {t('New messages')}
            </Button>
          )}
          {conversation?.isRequest && (
            <HStack spacing={3} bg="gray.50" rounded="lg" px={3} py={2}>
              <Text flex={1}>{t('Not in your conversations yet.')}</Text>
              <SecondaryButton onClick={() => acceptChat(conversation)}>
                {t('Accept')}
              </SecondaryButton>
            </HStack>
          )}
          {noKey.length > 0 && <NoKeyText addresses={noKey} names={names} />}
          {noKey.length === 0 && looking && (
            <SmallText>{t('Looking up the keys to encrypt for…')}</SmallText>
          )}
          {conversation?.removedMe && (
            <Text fontSize="sm" color="red.text">
              {t(
                'You were removed from this group: you no longer get its key, and what you would send here no longer counts.',
                {nsSeparator: '|'}
              )}
            </Text>
          )}
          {group && (
            <SmallText>
              {t(
                'This group was made before the Idena Social update: it can no longer get new messages. Start a new group with the same people to go on.',
                {nsSeparator: '|'}
              )}
            </SmallText>
          )}
          {!group && !readOnly && messages.length === 0 && (
            <MessageKindChoice
              kind={kind}
              onChange={(next) =>
                openChat(
                  next === 'private' ? peopleKey : `${next}:${peopleKey}`
                )
              }
            />
          )}
          {canWrite && (
            <Composer
              value={draft}
              onChange={setDraft}
              people={others}
              canSend={canSend}
              onSend={send}
              replyTo={replyTo}
              onCancelReply={() => setReplyTo(null)}
            />
          )}
        </Stack>
      </Flex>
    </Box>
  )
}
