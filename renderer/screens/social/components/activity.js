/* eslint-disable react/prop-types */
import {useTranslation} from 'react-i18next'
import {Box, HStack, Stack, Text} from '@chakra-ui/react'
import {SmallText} from '../../../shared/components/components'
import {useSocial} from '../provider'
import {displayName} from '../people'
import {ActivityKind, NotifyKind} from '../activity'
import {validTipAmount} from '../calls'
import {NameLink} from './identity'
import {Counts} from './actions'
import {
  AuthorAvatar,
  FEED_TEXT_LINES,
  FullHeader,
  MediaHint,
  PostBody,
  PostText,
  rowProps,
} from './post'
import {CoinIcon, CommentIcon, HeartFilledIcon, MentionIcon} from './icons'
import {TimeAgo} from './rich-text'
import {LIKED, LINK, MUTED, TIPPED} from './theme'
import {timeAgo, tipText} from '../format'

/** The icon of each kind of notification, and its color. */
const KIND_ICONS = {
  [ActivityKind.Like]: [HeartFilledIcon, LIKED],
  [ActivityKind.Reply]: [CommentIcon, LINK],
  [ActivityKind.Comment]: [CommentIcon, LINK],
  [ActivityKind.Tip]: [CoinIcon, TIPPED],
  [ActivityKind.Mention]: [MentionIcon, LINK],
}

/** A post's text quoted: grey, behind a line. */
function Quote({children}) {
  return (
    <Box color={MUTED} borderLeftWidth={2} borderColor="gray.100" pl={3}>
      {children}
    </Box>
  )
}

/** A notification of the Inbox: who did what on which post, and the answer. A new one is tinted, with a dot. */
export function ActivityCard({item, now, isNew, onOpen, onProfile}) {
  const {t} = useTranslation()
  const action = {
    [ActivityKind.Like]: t('liked your post'),
    [ActivityKind.Reply]: t('replied to your post'),
    [ActivityKind.Comment]: t('commented on your post'),
    [ActivityKind.Mention]: t('mentioned you'),
    [ActivityKind.Tip]: t('tipped you {{amount}} iDNA for your post', {
      amount: tipText(item.amount),
    }),
  }[item.kind]
  const [KindIcon, color] = KIND_ICONS[item.kind]
  return (
    <HStack
      spacing={3}
      align="flex-start"
      {...rowProps(onOpen)}
      bg={isNew ? 'blue.010' : undefined}
    >
      <KindIcon color={color} boxSize={6} mt={2} />
      <AuthorAvatar address={item.actor} onProfile={onProfile} />
      <Stack spacing={1.5} flex={1} minW={0}>
        <HStack spacing={3} align="baseline">
          <Text fontSize="md" flex={1} minW={0}>
            <NameLink address={item.actor} onProfile={onProfile} /> {action}
          </Text>
          <TimeAgo time={item.time} now={now} />
          {isNew && (
            <Box
              role="img"
              aria-label={t('New')}
              title={t('New')}
              w={2}
              h={2}
              rounded="full"
              bg={LINK}
              alignSelf="center"
            />
          )}
        </HStack>
        {item.answer && <PostBody call={item.answer} lines={4} media={false} />}
        {item.what && (
          <Quote>
            <PostText message={item.what.message} lines={2} />
            <MediaHint call={item.what} />
          </Quote>
        )}
      </Stack>
    </HStack>
  )
}

export const notifyKindLabels = (t) => ({
  [NotifyKind.Likes]: t('Likes'),
  [NotifyKind.Comments]: t('Comments'),
  [NotifyKind.Tips]: t('Tips'),
  [NotifyKind.Mentions]: t('Mentions'),
})

/** One entry of a profile list as the phone's card: what it answered, liked or tipped, then the post. */
export function ProfileItemCard({item, tab, now, onOpen, onProfile}) {
  const {t} = useTranslation()
  const {names} = useSocial()
  const {node, parent, like, tip} = item
  let context = null
  if (like)
    context = `${t('Liked {{name}}', {
      name: displayName(node.call.author, names),
    })}  ·  ${timeAgo(like.time, now)}`
  else if (tip)
    context = `${t('Tipped {{amount}} iDNA to {{name}}', {
      amount: tipText(validTipAmount(tip)),
      name: displayName(node.call.author, names),
    })}  ·  ${timeAgo(tip.time, now)}`
  else if (parent?.moderated) context = t('Post hidden by moderators')
  else if (parent)
    context =
      tab === 'replies'
        ? t('Reply to {{name}}', {name: displayName(parent.author, names)})
        : t('Comment on {{name}}', {name: displayName(parent.author, names)})
  const showHeader = !like && !tip
  return (
    <Stack spacing={2} {...rowProps(onOpen)}>
      {context && (
        <HStack spacing={1.5}>
          {like && <HeartFilledIcon boxSize={4} color={LIKED} />}
          {tip && <CoinIcon boxSize={4} color={TIPPED} />}
          <SmallText>{context}</SmallText>
        </HStack>
      )}
      {parent && !parent.moderated && showHeader && (
        <Quote>
          <PostBody call={parent} lines={2} media={false} />
        </Quote>
      )}
      {showHeader && (
        <FullHeader
          address={node.call.author}
          time={node.call.time}
          now={now}
          onProfile={onProfile}
        />
      )}
      <PostBody
        call={node.call}
        lines={showHeader ? FEED_TEXT_LINES : 4}
        maxH={420}
        media={tab === 'media'}
        // The Media tab is where media is looked at: its videos and sounds play there, as in a thread.
        inThread={tab === 'media'}
      />
      <Counts node={node} />
    </Stack>
  )
}
