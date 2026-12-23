/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Box, Button, Flex, HStack, Stack, Text} from '@chakra-ui/react'
import {Skeleton, SmallText} from '../../../shared/components/components'
import {useSocial} from '../provider'
import {displayName, person, shortAddress} from '../people'
import {showsAge, themedIdentityColor, tipText} from '../format'
import {memberStatus} from '../vouching'
import {Chip} from '../components/chips'
import {CoinIcon, HeartIcon, MailIcon} from '../components/icons'
import {CopyButton} from './common'
import {
  useMembers,
  useRetryProfile,
  useTrust,
  useTrustsGiven,
} from '../profile-hooks'
import {ProfileList, inviteeAddresses} from '../profile-lists'
import {
  Relation,
  aroundCount,
  profileStats,
  relationHints,
} from '../profile-page'
import {profilesEnabled} from '../profiles'
import {
  ProfileBio,
  ProfilePicture,
  TrustButton,
} from '../components/profile-public'
import {
  ProfileMenu,
  SavedPostsButton,
  SettingsButton,
} from '../components/hide-menu'
import {useKeptState} from '../kept-state'

// The top of a profile: the picture; beside it the name with what one does here (Follow first, Message, Trust, the
// menu), the address, then the identity and what relates its person to me; under them the bio and one line of counts,
// each opening its list. Once it is scrolled away, a slim bar (ProfileBar) keeps the picture, the name and Follow.

/** The height of ProfileBar, in pixels. */
export const BAR_HEIGHT = 48

/** The filled look of the app's main buttons, on a Chip. */
const FILLED = {
  borderColor: 'blue.solid',
  bg: 'blue.solid',
  color: 'white',
  _hover: {bg: 'blue.solidHover'},
  _active: {bg: 'blue.solidHover'},
}

/** Follow (filled) or Following (outlined, checked) for `address`: a mark kept on this computer, as FollowChip's. */
export function FollowButton({address}) {
  const {t} = useTranslation()
  const {people, setPerson} = useSocial()
  const current = people[address] || person(address)
  // One button in both states: the keyboard keeps its place.
  return (
    <Chip
      isSelected={current.following}
      flexShrink={0}
      {...(current.following ? {} : FILLED)}
      onClick={() => setPerson({...current, following: !current.following})}
    >
      {current.following ? t('Following') : t('Follow')}
    </Chip>
  )
}

/** A count of the line; "…" while it is not known. A click opens its list. */
function Stat({text, count, title, isQuiet = false, onClick}) {
  const [before, number, after] = aroundCount(text, count)
  return (
    <Text
      as="button"
      type="button"
      textAlign="start"
      color="muted"
      title={title}
      _hover={{textDecoration: 'underline'}}
      _focusVisible={{boxShadow: 'outline'}}
      onClick={onClick}
    >
      {before}
      <Text
        as="span"
        color={isQuiet ? undefined : 'gray.900'}
        fontWeight={isQuiet ? 400 : 600}
      >
        {number}
      </Text>
      {after}
    </Text>
  )
}

/** Likes or tips: an icon and a number, what it counts in full under the pointer and for a screen reader. */
function Received({icon: Icon, text, label}) {
  return (
    <HStack
      as="span"
      role="img"
      aria-label={label}
      title={label}
      spacing={1}
      color="muted"
    >
      <Icon boxSize={4} />
      <Text as="span">{text}</Text>
    </HStack>
  )
}

/**
 * The counts of a profile, those that say something on one line (profileStats), the zeros and the details behind More:
 * the Trust received and given, the members and invitees, on one's own the people and topics followed; quieter, the
 * likes and tips received (`activity`; null leaves them out).
 */
function ProfileStats({
  address,
  isMe,
  identity,
  identityReading,
  activity,
  openList,
  openSettings,
}) {
  const {t} = useTranslation()
  const {people, followedTopics} = useSocial()
  const [isOpen, setIsOpen] = useKeptState(`profile.more:${address}`, false)
  const trust = useTrust(address)
  const given = useTrustsGiven(address)
  const members = useMembers(address)
  const failed = {
    trustedBy: trust.isError && !trust.data,
    trustsGiven: given.isError && !given.data,
    members: members.isError && !members.data,
    invitees: !identity && !identityReading,
  }
  const {main, more} = profileStats(
    {
      trustedBy: profilesEnabled
        ? trust.data?.counted.length ?? null
        : undefined,
      trustsGiven: profilesEnabled ? given.data?.length ?? null : undefined,
      members: profilesEnabled ? members.data?.length ?? null : undefined,
      invitees: identity ? inviteeAddresses(identity).length : null,
      following: isMe
        ? Object.values(people).filter((one) => one.following).length
        : undefined,
      topics: isMe ? followedTopics.length : undefined,
    },
    trust.isLoading || given.isLoading || members.isLoading || identityReading
  )
  const lists = {
    trustedBy: () => openList(ProfileList.TrustedBy),
    trustsGiven: () => openList(ProfileList.TrustsGiven),
    members: () => openList(ProfileList.Members),
    invitees: () => openList(ProfileList.Invitees),
    following: () => openSettings('people'),
    topics: () => openSettings('topics'),
  }
  const textOf = (key, count) =>
    ({
      trustedBy: () =>
        count === 0
          ? t('Trusted by nobody yet')
          : t('Trusted by {{count}}', {count}),
      trustsGiven: () => t('{{count}} trusts given', {count}),
      members: () =>
        count === 1 ? t('1 member') : t('{{count}} members', {count}),
      invitees: () =>
        count === 1 ? t('1 invitee') : t('{{count}} invitees', {count}),
      following: () => t('{{count}} following', {count}),
      topics: () =>
        count === 1 ? t('1 topic') : t('{{count}} topics', {count}),
    }[key]())
  const stat = ({key, value}) => {
    const count = value ?? '…'
    return (
      <Stat
        key={key}
        text={textOf(key, count)}
        count={count}
        title={failed[key] ? t('The node does not answer') : undefined}
        isQuiet={!value}
        onClick={lists[key]}
      />
    )
  }
  const likes =
    activity &&
    t('{{received}} received · {{given}} given', {
      received: activity.likesReceived,
      given: activity.likesGiven,
    })
  const tips =
    activity &&
    t('{{received}} received · {{given}} given iDNA', {
      received: tipText(activity.tipsReceived),
      given: tipText(activity.tipsGiven),
    })
  const moreId = 'profile-more-counts'
  return (
    <Stack spacing={1} fontSize="md">
      <Flex wrap="wrap" align="center" columnGap={4} rowGap={1} minH={6}>
        {main.map(stat)}
        {activity?.likesReceived > 0 && (
          <Received
            icon={HeartIcon}
            text={activity.likesReceived}
            label={`${t('Likes')} · ${likes}`}
          />
        )}
        {activity?.tipsReceived > 0 && (
          <Received
            icon={CoinIcon}
            text={`${tipText(activity.tipsReceived)} iDNA`}
            label={`${t('Tips')} · ${tips}`}
          />
        )}
        {(more.length > 0 || activity) && (
          <Text
            as="button"
            type="button"
            color="muted"
            aria-expanded={isOpen}
            aria-controls={isOpen ? moreId : undefined}
            _hover={{color: 'gray.900'}}
            _focusVisible={{boxShadow: 'outline'}}
            onClick={() => setIsOpen(!isOpen)}
          >
            {t('More')}
            <Text as="span" aria-hidden>
              {isOpen ? ' ▴' : ' ▾'}
            </Text>
          </Text>
        )}
      </Flex>
      {isOpen && (
        <Flex id={moreId} wrap="wrap" align="center" columnGap={4} rowGap={1}>
          {more.map(stat)}
          {activity && (
            <>
              <Received
                icon={HeartIcon}
                text={likes}
                label={`${t('Likes')} · ${likes}`}
              />
              <Received
                icon={CoinIcon}
                text={tips}
                label={`${t('Tips')} · ${tips}`}
              />
            </>
          )}
        </Flex>
      )}
    </Stack>
  )
}

/** A small mark after the identity: what relates its person to me. */
function Hint({children}) {
  return (
    <Text
      as="span"
      px={2}
      rounded="md"
      bg="gray.50"
      color="muted"
      fontSize="sm"
      lineHeight="22px"
    >
      {children}
    </Text>
  )
}

/** Who vouches for the profile's person, a button to theirs, and whether they can now. */
function VouchedBy({profile, openProfile}) {
  const {t} = useTranslation()
  const {names} = useSocial()
  return (
    <Text
      as="button"
      type="button"
      textAlign="start"
      _hover={{textDecoration: 'underline'}}
      onClick={() => openProfile(profile.voucher)}
    >
      {t('Vouched for by {{name}}', {
        name: displayName(profile.voucher, names),
      })}
    </Text>
  )
}

/** The identity: its state in its color, then the age and the stake; after them the hints of relationHints. */
function IdentityLine({
  address,
  identityQuery,
  identityReading,
  profile,
  openProfile,
}) {
  const {t} = useTranslation()
  const {me} = useSocial()
  const {data: trust} = useTrust(address)
  const {data: given} = useTrustsGiven(address)
  const {data: identity, isFetching, refetch} = identityQuery
  const retryProfile = useRetryProfile()
  const status = memberStatus(identity?.state, profile)
  const details =
    identity &&
    [
      showsAge(status, identity.age) && t('age {{age}}', {age: identity.age}),
      Number(identity.stake) > 0 &&
        t('stake {{stake}} iDNA', {
          stake: Math.floor(Number(identity.stake)).toLocaleString(),
        }),
    ]
      .filter(Boolean)
      .join(' · ')
  let who
  if (identityReading)
    who = (
      <Box
        role="status"
        aria-label={t('Identity: asking the node…', {nsSeparator: '|'})}
      >
        <Skeleton w="180px" h="24px" rounded="full" />
      </Box>
    )
  else if (!identity)
    who = (
      <HStack spacing={2} role="status">
        <SmallText color="red.text">
          {t('Identity: the node did not answer.', {nsSeparator: '|'})}
        </SmallText>
        <Button
          variant="link"
          size="sm"
          isLoading={isFetching}
          onClick={() => {
            refetch()
            retryProfile()
          }}
        >
          {t('Retry')}
        </Button>
      </HStack>
    )
  else
    who = (
      <>
        <Text
          as="span"
          px={2}
          rounded="full"
          borderWidth={1}
          borderColor="currentColor"
          fontSize="sm"
          fontWeight={600}
          lineHeight="22px"
          color={themedIdentityColor(status) || 'muted'}
        >
          {t(status)}
        </Text>
        {details && <SmallText as="span">{details}</SmallText>}
      </>
    )
  const hints = relationHints({me, address, trust, given, profile})
  return (
    <Flex wrap="wrap" align="center" columnGap={2} rowGap={1} minH={6}>
      {who}
      {hints.map((hint) => (
        <Hint key={hint}>
          {hint === Relation.TrustsYou && t('Trusts you')}
          {hint === Relation.YouTrust && t('You trust them')}
          {hint === Relation.YouVouch && t('You vouch for them.')}
          {hint === Relation.VouchedBy && (
            <VouchedBy profile={profile} openProfile={openProfile} />
          )}
          {[Relation.YouVouch, Relation.VouchedBy].includes(hint) &&
            !profile.inStanding &&
            ` ${t('(their voucher is not validated now)')}`}
        </Hint>
      ))}
    </Flex>
  )
}

/**
 * The header of the profile of `address`: `name` (shown name, or null), `nameNote` (the private name given here when
 * the title is the claimed one, B-72, or null), `isReading` (its public `profile` is not known yet), `identityQuery`
 * (useSocialIdentity), `activity` (its likes and tips received and given, or null); `onEdit` opens one's own profile
 * editor (null until the profile is read; `onRetry`, when that failed, reads it again), `openSettings(tab)` Social settings (at the people or the topics followed). `rowRef` takes the row of the
 * picture and the name: ProfileBar takes over once it is out of view.
 */
export function ProfileHeader({
  address,
  name,
  nameNote,
  profile,
  isReading,
  identityQuery,
  isMe,
  isBlocked,
  activity,
  openList,
  openProfile,
  onRename,
  openChat,
  openSettings,
  onEdit,
  onRetry = null,
  isRetrying = false,
  rowRef,
}) {
  const {t} = useTranslation()
  const {people, setPerson, chatKey} = useSocial()
  const {data: identity} = identityQuery
  // Without an identity of its own, the public profile says whether it is vouched for: not "Not validated" meanwhile.
  const identityReading =
    identityQuery.isLoading ||
    (Boolean(identity) &&
      isReading &&
      memberStatus(identity.state, null) === 'Not validated')
  return (
    <Stack spacing={3}>
      <HStack ref={rowRef} spacing={4} align="flex-start">
        <ProfilePicture
          address={address}
          profile={profile}
          boxSize={28}
          canOpen
        />
        <Stack spacing={1} flex={1} minW={0}>
          <Flex wrap="wrap" columnGap={3} rowGap={2} align="flex-start">
            <Box flex="1 1 180px" minW={0}>
              {isReading && !name ? (
                <Skeleton w="160px" h="30px" rounded="md" />
              ) : (
                <HStack spacing={1}>
                  <Text
                    as="h2"
                    tabIndex={-1}
                    outline="none"
                    dir="auto"
                    fontSize="lg"
                    fontWeight={600}
                    lineHeight="30px"
                    color="gray.900"
                    wordBreak="break-word"
                    noOfLines={2}
                    title={name || address}
                  >
                    <bdi>{name || shortAddress(address)}</bdi>
                    {isMe && ` ${t('(you)')}`}
                  </Text>
                  {!name && <CopyButton value={address} />}
                </HStack>
              )}
            </Box>
            <Flex wrap="wrap" gap={2} align="center">
              {!isMe && !isBlocked && (
                <>
                  <FollowButton address={address} />
                  {openChat && (
                    <Chip onClick={() => openChat(chatKey([address]))}>
                      <MailIcon boxSize={4} mr={1.5} />
                      {t('Message')}
                    </Chip>
                  )}
                  <TrustButton target={address} />
                  <ProfileMenu address={address} onRename={onRename} />
                </>
              )}
              {isMe && (
                <>
                  {profilesEnabled && onRetry && (
                    <>
                      <SmallText role="status" color="red.text">
                        {t('The node does not answer')}
                      </SmallText>
                      <Chip isLoading={isRetrying} onClick={() => onRetry()}>
                        {t('Retry')}
                      </Chip>
                    </>
                  )}
                  {profilesEnabled && !onRetry && (
                    <Chip isDisabled={!onEdit} onClick={onEdit}>
                      {t('Edit profile')}
                    </Chip>
                  )}
                  <SavedPostsButton onClick={() => openSettings('saved')} />
                  <SettingsButton onClick={() => openSettings()} />
                </>
              )}
              {isBlocked && (
                <Chip
                  onClick={() =>
                    setPerson({
                      ...(people[address] || person(address)),
                      blocked: false,
                    })
                  }
                >
                  {t('Unblock')}
                </Chip>
              )}
            </Flex>
          </Flex>
          {nameNote && (
            <SmallText noOfLines={1}>
              {t('{{name}} (your name for them)', {name: nameNote})}
            </SmallText>
          )}
          {(name || isReading) && (
            <HStack spacing={1}>
              <Text
                fontFamily="mono"
                fontSize="sm"
                color="muted"
                title={address}
              >
                {shortAddress(address)}
              </Text>
              <CopyButton value={address} />
            </HStack>
          )}
          <IdentityLine
            address={address}
            identityQuery={identityQuery}
            identityReading={identityReading}
            profile={profile}
            openProfile={openProfile}
          />
        </Stack>
      </HStack>
      {isBlocked && (
        <Text fontSize="md" color="red.text">
          {t(
            'Blocked: their posts, replies, comments and messages are hidden on this computer.',
            {nsSeparator: '|'}
          )}
        </Text>
      )}
      <ProfileBio profile={profile} isMe={isMe} />
      <ProfileStats
        address={address}
        isMe={isMe}
        identity={identity}
        identityReading={identityQuery.isLoading}
        activity={activity}
        openList={openList}
        openSettings={openSettings}
      />
    </Stack>
  )
}

/**
 * The slim bar that says whose profile it is while the header is out of view (`isShown`), `top` pixels from the top of
 * what scrolls, right under the page's own pinned row; it takes no room of its own (`barRef`: its place). A click on
 * the name goes back up.
 */
export function ProfileBar({
  address,
  name,
  profile,
  canFollow,
  isShown,
  top,
  onTop,
  barRef,
}) {
  const {t} = useTranslation()
  return (
    <Box ref={barRef} position="sticky" top={`${top}px`} zIndex={1} h={0}>
      {isShown && (
        <HStack
          position="absolute"
          top={0}
          left={0}
          right={0}
          h={`${BAR_HEIGHT}px`}
          spacing={3}
          bg="surface"
        >
          <HStack
            as="button"
            type="button"
            spacing={3}
            flex={1}
            minW={0}
            textAlign="start"
            title={t('Back to the top')}
            _focusVisible={{boxShadow: 'outline'}}
            onClick={onTop}
          >
            <ProfilePicture
              address={address}
              profile={profile}
              boxSize={8}
              rounded="md"
            />
            <Text
              as="span"
              dir="auto"
              fontSize="mdx"
              fontWeight={600}
              color="gray.900"
              wordBreak="break-all"
              noOfLines={1}
            >
              {name || shortAddress(address)}
            </Text>
          </HStack>
          {canFollow && <FollowButton address={address} />}
        </HStack>
      )}
    </Box>
  )
}
