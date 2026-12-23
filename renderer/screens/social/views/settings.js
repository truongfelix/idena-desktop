/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Box, Divider, Heading, HStack, Stack, Text} from '@chakra-ui/react'
import {SmallText} from '../../../shared/components/components'
import {useSocial} from '../provider'
import {followedPeople} from '../lists'
import {displayName, shortAddress} from '../people'
import {profilesEnabled} from '../profiles'
import {useProfile} from '../profile-hooks'
import {Chip} from '../components/chips'
import {
  BlockedIcon,
  BookmarkIcon,
  HiddenIcon,
  MutedIcon,
  NextIcon,
  PeopleIcon,
  PictureIcon,
  SaveIcon,
  ShieldIcon,
  TopicIcon,
  WordsIcon,
} from '../components/icons'
import {ListsBackup} from '../components/lists-backup'
import {PersonAvatar, ProfileEditDialog} from '../components/profile-public'
import {FollowedPeople, FollowedTopics} from './following'
import {
  BlockedList,
  BlockedTopicsList,
  HiddenPostsList,
  HiddenWordsList,
  MutedList,
  PicturesSetting,
  usePicturesTitles,
} from './hidden-lists'
import {SavedPosts} from './saved-posts'
import {CommunityModerationSetting} from './moderation-setting'

export const SettingsTab = {
  People: 'people',
  Topics: 'topics',
  Muted: 'muted',
  Blocked: 'blocked',
  Words: 'words',
  Posts: 'posts',
  BlockedTopics: 'blocked-topics',
  Pictures: 'pictures',
  Moderation: 'moderation',
  Saved: 'saved',
  Lists: 'lists',
}

/** The settings in their groups: {title, rows}, each row {tab, icon, title, value} (`value`: a count or the choice). */
function useSettingsGroups() {
  const {t} = useTranslation()
  const {
    people,
    followedTopics,
    hiddenWords,
    hiddenPosts,
    savedPosts,
    blockedTopics,
    picturesInPosts,
    communityModeration,
  } = useSocial()
  const picturesTitles = usePicturesTitles()
  const everyone = Object.values(people)
  return [
    {
      title: t('Following'),
      rows: [
        {
          tab: SettingsTab.People,
          icon: PeopleIcon,
          title: t('People you follow'),
          value: followedPeople(people).length,
        },
        {
          tab: SettingsTab.Topics,
          icon: TopicIcon,
          title: t('Topics you follow'),
          value: followedTopics.length,
        },
      ],
    },
    {
      title: t('Muted and hidden'),
      rows: [
        {
          tab: SettingsTab.Muted,
          icon: MutedIcon,
          title: t('Muted accounts'),
          value: everyone.filter((one) => one.muted).length,
        },
        {
          tab: SettingsTab.Blocked,
          icon: BlockedIcon,
          title: t('Blocked accounts'),
          value: everyone.filter((one) => one.blocked).length,
        },
        {
          tab: SettingsTab.Words,
          icon: WordsIcon,
          title: t('Hidden words'),
          value: hiddenWords.length,
        },
        {
          tab: SettingsTab.Posts,
          icon: HiddenIcon,
          title: t('Hidden posts'),
          value: hiddenPosts.length,
        },
        {
          tab: SettingsTab.BlockedTopics,
          icon: TopicIcon,
          title: t('Blocked topics'),
          value: blockedTopics.length,
        },
      ],
    },
    {
      title: t('Posts'),
      rows: [
        {
          tab: SettingsTab.Pictures,
          icon: PictureIcon,
          title: t('Pictures in posts'),
          value: picturesTitles[picturesInPosts],
        },
        {
          tab: SettingsTab.Moderation,
          icon: ShieldIcon,
          title: t('Community moderation'),
          value: communityModeration ? t('On') : t('Off'),
        },
      ],
    },
    {
      title: t('Your lists'),
      rows: [
        {
          tab: SettingsTab.Saved,
          icon: BookmarkIcon,
          title: t('Saved posts'),
          value: savedPosts.length,
        },
        {
          tab: SettingsTab.Lists,
          icon: SaveIcon,
          title: t('Export or import your lists'),
        },
      ],
    },
  ]
}

const CARD = {
  borderWidth: 1,
  borderColor: 'gray.100',
  rounded: 'xl',
  overflow: 'hidden',
}

/** One's own picture, name and address, a click opens the profile; Edit profile once the public profile is read. */
function AccountCard({openProfile}) {
  const {t} = useTranslation()
  const {me, names} = useSocial()
  const {data: profile} = useProfile(me)
  const [isEditing, setIsEditing] = React.useState(false)
  return (
    <HStack {...CARD} spacing={3} p={4}>
      <HStack
        as="button"
        type="button"
        spacing={3}
        flex={1}
        minW={0}
        textAlign="start"
        rounded="md"
        _focusVisible={{boxShadow: 'outline'}}
        onClick={() => openProfile(me)}
      >
        <PersonAvatar address={me} boxSize={12} rounded="md" />
        <Box minW={0}>
          <Text fontWeight={600} color="gray.900" noOfLines={1}>
            {displayName(me, names)}
          </Text>
          <SmallText fontFamily="mono">{shortAddress(me)}</SmallText>
        </Box>
      </HStack>
      {profilesEnabled && (
        <Chip
          flexShrink={0}
          isDisabled={!profile}
          onClick={() => setIsEditing(true)}
        >
          {t('Edit profile')}
        </Chip>
      )}
      {isEditing && profile && (
        <ProfileEditDialog
          profile={profile}
          onClose={() => setIsEditing(false)}
        />
      )}
    </HStack>
  )
}

function SettingsRow({icon: RowIcon, title, value, onOpen}) {
  return (
    <HStack
      as="button"
      type="button"
      spacing={3}
      w="full"
      minH={12}
      px={4}
      py={2}
      textAlign="start"
      _hover={{bg: 'gray.50'}}
      _focusVisible={{
        boxShadow: 'inset 0 0 0 2px var(--chakra-colors-blue-500)',
      }}
      onClick={onOpen}
    >
      <RowIcon color="muted" />
      <Text flex={1} minW={0} fontSize="md">
        {title}
      </Text>
      {value !== undefined && (
        <Text fontSize="sm" color="muted" textAlign="end">
          {value}
        </Text>
      )}
      <NextIcon color="muted" boxSize={4} />
    </HStack>
  )
}

/**
 * Social settings (the ⚙ of one's own profile), as the phone app's: the account, then in groups the people and the
 * topics followed, what is muted, blocked and hidden (all kept on this computer only, each undone here), "Pictures in
 * posts", "Community moderation", the posts saved and the lists' export and import. `tab`: the setting open, null for the page of all
 * of them; `setTab(tab)` opens one.
 */
export function SocialSettingsView({
  tab,
  setTab,
  now,
  openProfile,
  openThread,
  onRename,
}) {
  const {t} = useTranslation()
  const {me} = useSocial()
  const groups = useSettingsGroups()
  if (tab === null)
    return (
      <Stack spacing={5} w="full">
        <Heading as="h2" fontSize="lg" fontWeight={600}>
          {t('Social settings')}
        </Heading>
        {me && <AccountCard openProfile={openProfile} />}
        {groups.map(({title, rows}) => (
          <Stack key={title} as="section" aria-label={title} spacing={2}>
            <Text as="h3" fontSize="sm" fontWeight={600} color="muted">
              {title}
            </Text>
            <Stack {...CARD} spacing={0} divider={<Divider />}>
              {rows.map((row) => (
                <SettingsRow
                  key={row.tab}
                  {...row}
                  onOpen={() => setTab(row.tab)}
                />
              ))}
            </Stack>
          </Stack>
        ))}
      </Stack>
    )
  const opened = groups.flatMap(({rows}) => rows).find((row) => row.tab === tab)
  return (
    <Stack spacing={3} w="full">
      <Heading as="h2" fontSize="lg" fontWeight={600}>
        {opened.title}
      </Heading>
      {tab === SettingsTab.People && (
        <FollowedPeople openProfile={openProfile} onRename={onRename} />
      )}
      {tab === SettingsTab.Topics && <FollowedTopics now={now} />}
      {tab === SettingsTab.Muted && <MutedList openProfile={openProfile} />}
      {tab === SettingsTab.Blocked && <BlockedList openProfile={openProfile} />}
      {tab === SettingsTab.Words && <HiddenWordsList />}
      {tab === SettingsTab.Posts && (
        <HiddenPostsList now={now} openThread={openThread} />
      )}
      {tab === SettingsTab.BlockedTopics && <BlockedTopicsList />}
      {tab === SettingsTab.Pictures && <PicturesSetting />}
      {tab === SettingsTab.Moderation && <CommunityModerationSetting />}
      {tab === SettingsTab.Saved && (
        <SavedPosts
          now={now}
          openThread={openThread}
          openProfile={openProfile}
        />
      )}
      {tab === SettingsTab.Lists && <ListsBackup />}
    </Stack>
  )
}
