/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Heading, HStack, Stack, Text} from '@chakra-ui/react'
import {SmallText} from '../../../shared/components/components'
import {SecondaryButton} from '../../../shared/components/button'
import {useSocial} from '../provider'
import {PostTarget} from '../contract'
import {topicChannel, topicFeed} from '../topics'
import {feedPosts} from '../hiding'
import {NearRow} from '../components/near-row'
import {PostRow, TopicShown} from '../components/post'
import {FollowTopicChip, TopicAvatar} from '../components/topic'
import {Chip} from '../components/chips'
import {MoreOnScroll, PAGE_SIZE, Rows, useShownCount} from './common'
import {TrustButton, TrustLine} from '../components/profile-public'

/**
 * The page of a topic, as the phone app's: its Trust, Follow (its posts join the Following feed), Trust, Block (its
 * posts hidden on this computer; then Unblock), "Post in r/name", then its posts, newest first, without their topic.
 */
export function TopicView({name, now, openThread, openProfile}) {
  const {t} = useTranslation()
  const {
    shownFeed: feed,
    me,
    hidden,
    sending,
    blockedTopics,
    setTopicBlocked,
  } = useSocial()
  const isBlocked = blockedTopics.includes(name)
  const [shown, setShown] = useShownCount(`topic.shown:${name}`)
  // Without muted accounts' posts and, at Hide, those with a picture (leavesFeeds).
  const posts = React.useMemo(
    () => topicFeed(feedPosts(feed, hidden, me), name),
    [feed, hidden, me, name]
  )
  return (
    <Stack spacing={3} w="full">
      <HStack spacing={3}>
        <TopicAvatar name={name} boxSize={12} />
        <Heading fontSize="xl" fontWeight={500}>
          {topicChannel(name)}
        </Heading>
      </HStack>
      <SmallText>
        {t(
          '{{count}} posts in the posts read so far. Anyone can write in any topic.',
          {count: posts.length}
        )}
      </SmallText>
      <TrustLine target={topicChannel(name)} onProfile={openProfile} />
      {isBlocked && (
        <Text color="red.text">
          {t('Blocked: its posts are hidden on this computer.', {
            nsSeparator: '|',
          })}
        </Text>
      )}
      <HStack spacing={2}>
        {!isBlocked && <FollowTopicChip name={name} />}
        <TrustButton target={topicChannel(name)} />
        <Chip onClick={() => setTopicBlocked(name, !isBlocked)}>
          {isBlocked ? t('Unblock') : t('Block', {context: 'person'})}
        </Chip>
        <SecondaryButton
          isDisabled={!sending.canAct}
          onClick={() => sending.startDraft(PostTarget.newPost(), null, name)}
        >
          {t('Post in {{topic}}', {topic: topicChannel(name)})}
        </SecondaryButton>
      </HStack>
      {posts.length === 0 && (
        <SmallText>{t('No posts in this topic yet.')}</SmallText>
      )}
      <Rows>
        {posts.slice(0, shown).map((node) => (
          <NearRow key={node.id} id={node.id}>
            {() => (
              <PostRow
                node={node}
                now={now}
                onOpen={() => openThread(node.id)}
                onProfile={openProfile}
                topicShown={TopicShown.Not}
              />
            )}
          </NearRow>
        ))}
      </Rows>
      <MoreOnScroll
        shown={shown}
        total={posts.length}
        onMore={() => setShown(shown + PAGE_SIZE)}
      />
    </Stack>
  )
}
