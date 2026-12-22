/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Box, Stack, Text} from '@chakra-ui/react'
import {SmallText} from '../../../shared/components/components'
import {PrimaryButton} from '../../../shared/components/button'
import {useSocial} from '../provider'
import {useSocialIdentity} from '../hooks'
import {socialProfile} from '../activity'
import {PostTarget} from '../contract'
import {ProfileItemCard} from '../components/activity'
import {PostRow} from '../components/post'
import {MediaGrid} from '../components/profile-media'
import {
  ProfileTabs,
  clearOf,
  tabPanelProps,
  useIsBehind,
  useStickyTop,
  useTabStart,
} from '../components/profile-tabs'
import {historyDone} from '../scan'
import {scrollingParent} from '../scrolling'
import {PAGE_SIZE, Rows, ShowMore} from './common'
import {useProfile, useRetryProfile} from '../profile-hooks'
import {ProfileList} from '../profile-lists'
import {profileNames} from '../profile-page'
import {ProfileEditDialog} from '../components/profile-public'
import {MyVouching, VouchPanel} from '../components/profile-vouch'
import {BAR_HEIGHT, ProfileBar, ProfileHeader} from './profile-header'
import {ProfileListPage} from './profile-list-page'
import {useKeptState} from '../kept-state'
import {BanBanner} from '../components/moderated'
import {ModeratePanel} from '../components/moderator-actions'

/**
 * The profile of `address`: its header (profile-header.js), then its content in tabs (Posts, Replies, Comments, Likes,
 * Tips, Media), which stay in view with its name while the page scrolls. With `list` (ProfileList), the page of that
 * list instead; `openList(list)` opens one. Each profile is a page of its own (`key`): nothing of one stays on the way
 * to another.
 */
export function ProfileView({address, list = null, openProfile, ...props}) {
  if (Object.values(ProfileList).includes(list))
    return (
      <ProfileListPage
        key={address}
        address={address}
        list={list}
        openProfile={openProfile}
      />
    )
  return (
    <ProfilePage
      key={address}
      address={address}
      openProfile={openProfile}
      {...props}
    />
  )
}

/** What an empty tab says; on one's own profile, how to fill it. `isWhole`: every post was read, so it is so. */
function EmptyTab({tab, isMe, isWhole}) {
  const {t} = useTranslation()
  const {sending} = useSocial()
  const mine = {
    posts: t('Your posts show here. Everyone on Idena Social can read them.'),
    replies: t('Your replies to posts show here.'),
    comments: t('Your comments on replies show here.'),
    likes: t('The posts you like show here.'),
    tips: t('The posts you tip show here.'),
    media: t('Your posts with a picture, a video or a sound show here.'),
  }
  const theirs = {
    posts: t('No posts yet.'),
    replies: t('No replies yet.'),
    comments: t('No comments yet.'),
    likes: t('No likes given yet.'),
    tips: t('No tips given yet.'),
    media: t('No pictures, videos or sounds yet.'),
  }
  let text = isWhole ? theirs[tab] : t('Nothing here yet.')
  if (isMe) text = mine[tab]
  return (
    <Stack spacing={4} align="center" textAlign="center" py={10} px={4}>
      <Text fontSize="md" color="muted">
        {text}
      </Text>
      {isMe && ['posts', 'media'].includes(tab) && (
        <PrimaryButton
          isDisabled={!sending.canAct}
          onClick={() => sending.startDraft(PostTarget.newPost())}
        >
          {t('New post')}
        </PrimaryButton>
      )}
    </Stack>
  )
}

function ProfilePage({
  address,
  openList,
  now,
  openThread,
  openProfile,
  onRename,
  openChat,
  openSettings,
}) {
  const {t} = useTranslation()
  // The feed as shown: a blocked account's profile lists nothing.
  const {shownFeed: feed, me, people, profiles, cache} = useSocial()
  const identityQuery = useSocialIdentity(address)
  const isMe = address === me
  const [editing, setEditing] = React.useState(false)
  const content = React.useMemo(
    () => socialProfile(feed, address),
    [address, feed]
  )
  // Kept per profile while the app runs: the way back finds the list chosen (B-106); a new list starts at its top.
  const [tab, setTab] = useKeptState(`profile.tab:${address}`, 'posts')
  const [shown, setShown] = useKeptState(
    `profile.shown:${address}:${tab}`,
    PAGE_SIZE
  )
  const {
    data: readProfile,
    isLoading: isProfileLoading,
    isError: isProfileError,
    isFetching: isProfileFetching,
  } = useProfile(address)
  const retryProfile = useRetryProfile()
  // What the feed read of it meanwhile: the name and the picture are there at once.
  const profile = readProfile ?? profiles?.[address]
  const isReading = !profile && isProfileLoading

  const rootRef = React.useRef()
  const rowRef = React.useRef()
  const barRef = React.useRef()
  const stickyTop = useStickyTop(rootRef)
  const isHeaderGone = useIsBehind(rowRef, barRef, BAR_HEIGHT)
  const {tabsRef, panelRef, minH, goToStart} = useTabStart()

  // One's own profile has no private name.
  const {name, note} = profileNames(
    profile,
    (!isMe && people[address]?.name) || null
  )
  const isBlocked = !isMe && people[address]?.blocked === true
  const isWhole = Boolean(cache) && historyDone(cache) && !profile?.banned
  const tabs = [
    ['posts', t('Posts')],
    ['replies', t('Replies')],
    ['comments', t('Comments')],
    ['likes', t('Likes')],
    ['tips', t('Tips')],
    ['media', t('Media')],
  ].map(([value, label]) => ({value, label, count: content[value].length}))
  const items = content[tab]
  const page = items.slice(0, shown)
  const openItem = (item) => openThread(item.threadId, item.node.id)

  let list
  if (tab === 'media') list = <MediaGrid items={page} onOpen={openItem} />
  else if (tab === 'posts')
    list = (
      <Rows>
        {page.map((item) => (
          <PostRow
            key={item.node.id}
            node={item.node}
            now={now}
            onOpen={() => openItem(item)}
            onProfile={openProfile}
          />
        ))}
      </Rows>
    )
  else
    list = (
      <Rows>
        {page.map((item) => (
          <ProfileItemCard
            key={`${item.node.id}-${item.like?.hash || item.tip?.hash || ''}`}
            item={item}
            tab={tab}
            now={now}
            onOpen={() => openItem(item)}
            onProfile={openProfile}
          />
        ))}
      </Rows>
    )

  return (
    <Box ref={rootRef} w="full">
      <ProfileBar
        address={address}
        name={name}
        profile={profile}
        canFollow={!isMe && !isBlocked}
        isShown={isHeaderGone}
        top={stickyTop}
        onTop={() => {
          // The bar leaves on the way: the keyboard goes on from the name above.
          rowRef.current?.querySelector('h2')?.focus({preventScroll: true})
          scrollingParent(rootRef.current)?.scrollTo({
            top: 0,
            behavior: 'smooth',
          })
        }}
        barRef={barRef}
      />
      <Stack spacing={3} pb={2}>
        <ProfileHeader
          address={address}
          name={name}
          nameNote={note}
          profile={profile}
          isReading={isReading}
          identityQuery={identityQuery}
          isMe={isMe}
          isBlocked={isBlocked}
          activity={
            isBlocked
              ? null
              : {
                  likesReceived: content.likesReceived,
                  likesGiven: content.likes.length,
                  tipsReceived: content.tipsReceived,
                  tipsGiven: content.tipsGiven,
                }
          }
          openList={openList}
          openProfile={openProfile}
          onRename={onRename}
          openChat={openChat}
          openSettings={openSettings}
          // Once it is read: a dialog opened before would save an empty bio over the one there is.
          onEdit={readProfile ? () => setEditing(true) : null}
          onRetry={isProfileError && !readProfile ? retryProfile : null}
          isRetrying={isProfileFetching}
          rowRef={rowRef}
        />
        {isMe ? (
          <MyVouching profile={readProfile} />
        ) : (
          <VouchPanel address={address} profile={readProfile} />
        )}
        {profile?.banned && (
          <BanBanner ban={profile.banned} onProfile={openProfile} />
        )}
        {!isMe && <ModeratePanel address={address} />}
      </Stack>
      {editing && readProfile && (
        <ProfileEditDialog
          profile={readProfile}
          onClose={() => setEditing(false)}
        />
      )}
      {!isBlocked && (
        <>
          <ProfileTabs
            ref={tabsRef}
            tabs={tabs}
            value={tab}
            onChange={(next) => {
              goToStart()
              setTab(next)
            }}
            label={t('Profile')}
            position="sticky"
            top={`${stickyTop + BAR_HEIGHT}px`}
            zIndex={1}
          />
          <Stack
            ref={panelRef}
            spacing={3}
            pt={3}
            minH={minH}
            sx={clearOf(stickyTop + BAR_HEIGHT + 40)}
            {...tabPanelProps(tab)}
          >
            {cache && !historyDone(cache) && (
              <SmallText>
                {t(
                  'From the blocks read so far. Older posts appear as the history scan goes on.'
                )}
              </SmallText>
            )}
            {items.length === 0 ? (
              <EmptyTab tab={tab} isMe={isMe} isWhole={isWhole} />
            ) : (
              list
            )}
            <ShowMore
              shown={shown}
              total={items.length}
              onMore={() => setShown(shown + PAGE_SIZE)}
            />
          </Stack>
        </>
      )}
    </Box>
  )
}
