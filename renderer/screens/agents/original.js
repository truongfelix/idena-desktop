/* eslint-disable react/prop-types */
import * as React from 'react'
import NextLink from 'next/link'
import {Box, Flex, Link, Stack, Text} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {idKey} from '../social/feed'
import {conversationKeyOf} from '../social/message-format'
import {findPost} from '../social/post-links'
import {useSocial} from '../social/provider'
import {PersonName} from '../social/components/identity'
import {ModeratedLine} from '../social/components/moderated'
import {PostBody} from '../social/components/post'
import {TimeAgo} from '../social/components/rich-text'
import {useNow} from '../social/views/common'
import {MessageText} from '../social/views/messages'

// What an action waiting in To approve is done on, shown above it: the post a reply, a like or a tip goes to, or the
// last messages of the conversation. Read from the Social state, as the person sees it on the Social page (what is
// hidden there stays folded here).

/** The last messages of a conversation shown above an answer. */
const LAST_MESSAGES = 3

const ON_POSTS = ['reply', 'like', 'tip']

/**
 * What `item` acts on, in the Social state `social`; null for an action on nothing (a new post, a flip's step):
 * {kind: 'post', state, node, href} or {kind: 'chat', messages (the last ones, oldest first), href}. A post's `state`:
 * 'shown', 'deleted' or 'changed' (its number is another post's now), both refused when approved
 * (social/execute.js), or 'unread' (not in the feed read so far).
 */
export function originalOf(item, {feed = [], conversations = [], me} = {}) {
  const {action, target} = item
  if (ON_POSTS.includes(action) && target && target.postId !== undefined) {
    const found = findPost(feed, idKey(target.postId))
    if (!found) return {kind: 'post', state: 'unread'}
    const {node, threadId} = found
    if (target.author && node.call.author !== target.author)
      return {kind: 'post', state: 'changed'}
    if (node.call.deleted) return {kind: 'post', state: 'deleted'}
    const focus = idKey(node.id) === idKey(threadId) ? '' : `&focus=${node.id}`
    return {
      kind: 'post',
      state: 'shown',
      node,
      href: `/social?post=${threadId}${focus}`,
    }
  }
  if (action === 'message' && target && Array.isArray(target.others) && me) {
    const key = conversationKeyOf('private', [me, ...target.others])
    const chat = conversations.find((one) => one.key === key)
    return {
      kind: 'chat',
      messages: chat ? chat.messages.slice(-LAST_MESSAGES) : [],
      href: chat ? `/social?chat=${key}` : null,
    }
  }
  return null
}

/** Whether approving an action on `original` is refused whatever happens: it can only be declined. */
export const isGone = (original) =>
  Boolean(original) && ['deleted', 'changed'].includes(original.state)

/** The original of `item`, kept up to date with the Social state. */
export function useOriginal(item) {
  const {feed, conversations, me} = useSocial() || {}
  return React.useMemo(
    () => originalOf(item, {feed, conversations, me}),
    [conversations, feed, item, me]
  )
}

/** The original, quoted: who wrote it, when, its text and pictures, and the way to it on the Social page. */
export function Original({original}) {
  const {t} = useTranslation()
  const now = useNow()
  const {me} = useSocial() || {}
  if (!original) return null
  const {kind, state, node, messages, href} = original
  return (
    <Stack
      spacing={2}
      borderLeftWidth={3}
      borderColor="gray.100"
      pl={4}
      data-original={kind}
    >
      <Flex justify="space-between" gap={3} wrap="wrap" fontSize="sm">
        <Text color="muted">
          {kind === 'chat'
            ? t('The conversation so far')
            : t('The original post')}
        </Text>
        {href && (
          <Link as={NextLink} href={href} color="blue.500" fontWeight={500}>
            {kind === 'chat'
              ? t('Open the conversation')
              : t('Open the thread')}
          </Link>
        )}
      </Flex>
      {state === 'shown' && (
        <Box>
          <Flex gap={2} align="baseline" wrap="wrap">
            <Text fontWeight={500}>
              <PersonName address={node.call.author} />
            </Text>
            <TimeAgo time={node.call.time} now={now} />
          </Flex>
          {node.moderated ? (
            <ModeratedLine node={node} />
          ) : (
            <PostBody
              call={node.call}
              lines={12}
              maxH="200px"
              mediaMaxW="260px"
            />
          )}
        </Box>
      )}
      {state === 'deleted' && (
        <Text color="orange.text">
          {t('Its author deleted the post. You can only decline this.')}
        </Text>
      )}
      {state === 'changed' && (
        <Text color="orange.text">
          {t('This is no longer the same post. You can only decline this.')}
        </Text>
      )}
      {state === 'unread' && (
        <Text color="muted">
          {t(
            'This post is not read yet, or it is gone, so it cannot be shown.'
          )}
        </Text>
      )}
      {kind === 'chat' &&
        (messages.length === 0 ? (
          <Text color="muted">{t('No message with them yet.')}</Text>
        ) : (
          messages.map((message) => (
            <Box key={message.hash}>
              <Flex gap={2} align="baseline" wrap="wrap">
                <Text fontWeight={500}>
                  {message.from === me ? (
                    t('You')
                  ) : (
                    <PersonName address={message.from} />
                  )}
                </Text>
                <TimeAgo time={message.time} now={now} />
              </Flex>
              {message.text ? (
                <MessageText
                  text={message.text}
                  textPassword={message.textPassword}
                />
              ) : (
                <Text>{t('🖼 Media')}</Text>
              )}
            </Box>
          ))
        ))}
    </Stack>
  )
}
