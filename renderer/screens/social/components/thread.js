/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Box, Flex, HStack, Stack, Text} from '@chakra-ui/react'
import {SmallText} from '../../../shared/components/components'
import {useSocial} from '../provider'
import {displayName} from '../people'
import {ipfsCid} from '../calls'
import {ActionBar} from './actions'
import {AuthorAvatar, AuthorLines, FullHeader, PostBody} from './post'
import {LINK, MUTED, STRONG} from './theme'
import {
  commentTree,
  descendants,
  idKey,
  replyCount,
  treeContains,
} from '../feed'
import {fullTime, timeAgo} from '../format'
import {postTopic} from '../topics'
import {hidesText, leavesFeeds} from '../hiding'
import {TopicLine} from './topic'
import {ModeratedLine} from './moderated'
import {PersonAvatar} from './profile-public'

/**
 * The author's picture in a thread: an answer to the post (depth 0) a little bigger than a comment under it. Steps
 * of the theme's size scale: one outside it (11) is read as pixels, an 11 px picture (B-100).
 */
export const answerAvatarSize = (depth) => (depth === 0 ? 10 : 8)

/** The levels of comments set one under the other; those below stay at the last, each saying whom it answers. */
const MAX_INDENT = 4

/** The line from a picture down to the answers under it; a click folds them. */
function Rail({onClick}) {
  const {t} = useTranslation()
  return (
    <Flex
      as="button"
      type="button"
      aria-label={t('Fold')}
      title={t('Fold')}
      role="group"
      flex={1}
      w="full"
      minH={2}
      mt={1}
      justify="center"
      onClick={onClick}
    >
      <Box
        w="2px"
        h="full"
        rounded="full"
        bg="gray.300"
        transition="background-color 0.15s"
        _groupHover={{bg: LINK}}
      />
    </Flex>
  )
}

function textPreview(message, t) {
  if (ipfsCid(message)) return t('Text on IPFS')
  return message.replace(/\s+/g, ' ').trim()
}

/** The one line of a folded reply or comment: who, when, the start of it, and how many are under it. */
function FoldedLine({node, now, hidden, onOpen}) {
  const {t} = useTranslation()
  const {names, hidden: hiding, me} = useSocial()
  let preview = textPreview(node.call.message, t)
  if (hidesText(hiding, node.call, me)) preview = t('Hidden')
  else if (node.call.author !== me && hiding.muted.has(node.call.author))
    preview = t('Muted')
  else if (leavesFeeds(hiding, node.call, me))
    preview = t('🖼 A picture: hidden', {nsSeparator: '|'})
  else if (node.call.hasMedia && !node.call.message) preview = t('🖼 Media')
  return (
    <Text
      as="button"
      type="button"
      textAlign="left"
      fontSize="sm"
      color={MUTED}
      noOfLines={1}
      py={2}
      onClick={onOpen}
    >
      <Text as="span" fontWeight={600} color={STRONG}>
        {displayName(node.call.author, names)}
      </Text>
      {`  ·  ${timeAgo(node.call.time, now)}  ·  ${preview}`}
      {hidden > 0 && (
        <Text as="span" color={LINK} fontWeight={600}>
          {`  +${hidden}`}
        </Text>
      )}
    </Text>
  )
}

/**
 * A reply or comment of a thread, with the comments under it, joined to it by a line; a click on its header or on the
 * line folds it. `answersTo`: the author it answers, said where the levels are no longer set apart.
 */
function ThreadItem({
  node,
  children,
  depth,
  now,
  focusId,
  onProfile,
  opAuthor,
  answersTo = null,
}) {
  const {t} = useTranslation()
  const {names, hidden: hiding, me} = useSocial()
  // A muted author's reply, or one with a picture while pictures are hidden, starts folded (leavesFeeds).
  const [toggled, setFolded] = React.useState(null)
  const folded = toggled ?? leavesFeeds(hiding, node.call, me)
  const ref = React.useRef()
  const isFocus = idKey(node.id) === focusId
  React.useEffect(() => {
    if (isFocus) ref.current?.scrollIntoView({block: 'center'})
  }, [isFocus])
  const hidden = children.reduce(
    (sum, child) => sum + 1 + descendants(child),
    0
  )
  // One that starts folded still shows its comments when the one opened (a notification's) is among them.
  const showsChildren =
    children.length > 0 &&
    (!folded ||
      (toggled === null &&
        children.some((child) => treeContains(child, focusId))))
  const isDeepest = depth >= MAX_INDENT
  const isFolded = folded && !node.moderated
  const avatarSize = answerAvatarSize(depth)
  const comments = showsChildren && (
    <Stack spacing={3} pt={isDeepest ? 0 : 3}>
      {children.map((child) => (
        <ThreadItem
          key={child.comment.id}
          node={child.comment}
          depth={depth + 1}
          now={now}
          focusId={focusId}
          onProfile={onProfile}
          opAuthor={opAuthor}
          answersTo={isDeepest ? node.call.author : null}
        >
          {child.children}
        </ThreadItem>
      ))}
    </Stack>
  )
  return (
    <Stack spacing={3}>
      <HStack spacing={2.5} align="stretch">
        <Flex direction="column" align="center" flexShrink={0} w={avatarSize}>
          {isFolded || node.moderated ? (
            <Box h={8} />
          ) : (
            <AuthorAvatar
              address={node.call.author}
              onProfile={onProfile}
              boxSize={avatarSize}
            />
          )}
          {showsChildren && !isDeepest && (
            <Rail onClick={() => setFolded(true)} />
          )}
        </Flex>
        <Box flex={1} minW={0}>
          {/* The item's own box, without the comments under it: what the page scrolls to. */}
          <Stack
            ref={ref}
            data-thread-item={idKey(node.id)}
            spacing={1}
            rounded="md"
            bg={isFocus ? 'blue.010' : undefined}
            boxShadow={
              isFocus ? '0 0 0 6px var(--chakra-colors-blue-010)' : undefined
            }
          >
            {node.moderated && <ModeratedLine node={node} />}
            {isFolded && (
              <FoldedLine
                node={node}
                now={now}
                hidden={showsChildren ? 0 : hidden}
                onOpen={() => setFolded(false)}
              />
            )}
            {!node.moderated && !folded && (
              <>
                <Box cursor="pointer" onClick={() => setFolded(true)}>
                  <AuthorLines
                    address={node.call.author}
                    time={node.call.time}
                    now={now}
                    onProfile={onProfile}
                    withAge
                    isOp={node.call.author === opAuthor}
                    call={node.call}
                  />
                </Box>
                {answersTo && (
                  <SmallText>
                    {t('Reply to {{name}}', {
                      name: displayName(answersTo, names),
                    })}
                  </SmallText>
                )}
                <PostBody call={node.call} maxH="360px" inThread />
                <ActionBar
                  node={node}
                  onProfile={onProfile}
                  showAnswers={false}
                />
              </>
            )}
          </Stack>
          {!isDeepest && comments}
        </Box>
      </HStack>
      {isDeepest && comments}
    </Stack>
  )
}

/** Under a thread's post: a click opens the editor to answer it. */
function AnswerPrompt({node}) {
  const {t} = useTranslation()
  const {me, targets, sending} = useSocial()
  const target = targets.get(node.id)
  if (!me || !target || !sending.canAct || sending.draft) return null
  return (
    <HStack
      as="button"
      type="button"
      w="full"
      spacing={3}
      onClick={() => sending.startDraft(target, node.call)}
    >
      <PersonAvatar address={me} boxSize={8} rounded="md" />
      <Text
        flex={1}
        textAlign="left"
        color={MUTED}
        bg="gray.50"
        borderWidth={1}
        borderColor="gray.300"
        rounded="full"
        px={4}
        py={1.5}
        _hover={{borderColor: LINK}}
      >
        {t('Your answer')}
      </Text>
    </HStack>
  )
}

/** A post with its replies, and under each reply its comments as a tree, as the phone app shows a thread. */
export function SocialThread({node, now, focusId, onProfile}) {
  const {t, i18n} = useTranslation()
  // The topic, then its author.
  const topic = postTopic(node)
  const ref = React.useRef()
  React.useEffect(() => {
    if (focusId === idKey(node.id))
      ref.current?.scrollIntoView({block: 'center'})
  }, [focusId, node.id])
  const answers = replyCount(node)
  return (
    <Stack spacing={4} w="full">
      <Stack
        ref={ref}
        data-thread-item={idKey(node.id)}
        spacing={3}
        rounded="md"
      >
        {topic !== null && !node.moderated && <TopicLine name={topic} large />}
        {node.moderated ? (
          <ModeratedLine node={node} />
        ) : (
          <>
            <FullHeader
              address={node.call.author}
              time={node.call.time}
              now={now}
              onProfile={onProfile}
              avatarSize={12}
              call={node.call}
            />
            <PostBody call={node.call} maxH="480px" inThread fontSize="base" />
            <SmallText>{fullTime(node.call.time, i18n?.language)}</SmallText>
            <Box
              borderTopWidth={1}
              borderBottomWidth={1}
              borderColor="gray.300"
              py={1}
            >
              <ActionBar
                node={node}
                onProfile={onProfile}
                showAnswers={false}
              />
            </Box>
          </>
        )}
        {node.call.version && (
          <SmallText>
            {t(
              'From an earlier Idena Social contract ({{version}}): read only.',
              {version: node.call.version, nsSeparator: '|'}
            )}
          </SmallText>
        )}
      </Stack>
      {!node.moderated && <AnswerPrompt node={node} />}
      <Text fontSize="md" fontWeight={600} color={STRONG}>
        {answers > 0
          ? t('{{count}} answers', {count: answers})
          : t('No answers yet.')}
      </Text>
      <Stack spacing={5}>
        {node.replies.map((reply) => (
          <ThreadItem
            key={reply.id}
            node={reply}
            depth={0}
            now={now}
            focusId={focusId}
            onProfile={onProfile}
            opAuthor={node.call.author}
          >
            {commentTree(reply.id, reply.replies)}
          </ThreadItem>
        ))}
      </Stack>
    </Stack>
  )
}
