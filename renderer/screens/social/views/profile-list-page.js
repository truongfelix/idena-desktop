/* eslint-disable react/prop-types */
import React from 'react'
import {useRouter} from 'next/router'
import {useTranslation} from 'react-i18next'
import {Box, HStack, Stack, Text} from '@chakra-ui/react'
import {SmallText} from '../../../shared/components/components'
import {useSocial} from '../provider'
import {displayName, shortAddress} from '../people'
import {
  useIdentities,
  useMembers,
  useProfile,
  useTrust,
  useTrustsGiven,
} from '../profile-hooks'
import {ProfileList, inviteeAddresses, inviterOf} from '../profile-lists'
import {profileNames} from '../profile-page'
import {profilesEnabled} from '../profiles'
import {useSocialIdentity} from '../hooks'
import {useEpochState} from '../../../shared/providers/epoch-context'
import {EpochPeriod} from '../../../shared/types'
import {Action} from '../components/profile-vouch'
import {PersonAvatar, useTrustSplit} from '../components/profile-public'
import {
  ProfileTabs,
  clearOf,
  tabPanelProps,
  useStickyTop,
  useTabStart,
} from '../components/profile-tabs'
import {
  MyMembers,
  OffersSent,
  PersonRow,
  ProfilePeople,
  RowsLoading,
  TrustsGiven,
} from './profile-people'

// The page a profile's count opens (profile-header.js), titled "<name> · <list>", as the phone app's (B-89); its tabs
// go to the profile's other lists.

/** "Trusted by": the split, then the identities, then the vouched members, each "vouched by <name>". */
function TrustedBy({address, onOpen}) {
  const {t} = useTranslation()
  const {names} = useSocial()
  const split = useTrustSplit()
  const {data: trust, error} = useTrust(address)
  const counted = trust?.counted || []
  const identities = useIdentities(counted.map((giver) => giver.address))
  if (error)
    return (
      <SmallText>
        {t('The node did not answer: {{message}}', {
          message: error.message,
          nsSeparator: '|',
        })}
      </SmallText>
    )
  if (!trust) return <RowsLoading />
  if (counted.length === 0)
    return <SmallText>{t("Nobody's Trust counts yet.")}</SmallText>
  const row = ({address: giver, voucher}) => (
    <PersonRow
      key={giver}
      address={giver}
      identity={identities.data?.[giver]}
      onOpen={onOpen}
      suffix={
        voucher
          ? ` · ${t('vouched by {{name}}', {
              name: displayName(voucher, names),
            })}`
          : ''
      }
    />
  )
  const vouched = counted.filter((giver) => giver.vouched)
  return (
    <Stack spacing={2}>
      <Text>{split(trust)}</Text>
      {trust.identities > 0 && (
        <Text fontWeight={600} pt={2}>
          {t('Identities')}
        </Text>
      )}
      {counted.filter((giver) => !giver.vouched).map(row)}
      {vouched.length > 0 && (
        <Text fontWeight={600} pt={2}>
          {t('Vouched members')}
        </Text>
      )}
      {vouched.map(row)}
    </Stack>
  )
}

/** Another's members; on one's own Members page, its members with End and the cap, then its offers waiting. */
function Members({address, isMe, onOpen}) {
  const {t} = useTranslation()
  const members = useMembers(isMe ? null : address)
  const addresses = React.useMemo(
    () => (members.data || []).map(({member}) => member),
    [members.data]
  )
  if (isMe)
    return (
      <>
        <MyMembers me={address} onOpen={onOpen} />
        <OffersSent me={address} onOpen={onOpen} />
      </>
    )
  return (
    <ProfilePeople
      addresses={addresses}
      isLoading={members.isLoading}
      error={members.error}
      empty={t('No vouched member.')}
      onOpen={onOpen}
    />
  )
}

/** The identity states whose invitation can still be terminated (KillInviteeTx). */
const TERMINABLE = ['Invite', 'Candidate']

/**
 * The invitees, after "Invited by <name>" (the profile's own inviter, while the node keeps the link). On one's own
 * page, an invitee still Invite or Candidate has Terminate, outside the validation only; its fee is shown first.
 */
function Invitees({isMe, identity, identityLoading, identityError, onOpen}) {
  const {t} = useTranslation()
  const {sending, names} = useSocial()
  const epoch = useEpochState()
  const outsideValidation = epoch?.currentPeriod === EpochPeriod.None
  const addresses = inviteeAddresses(identity)
  const inviter = inviterOf(identity)
  // The inviter's identity is read with the invitees'.
  const identities = useIdentities(
    inviter ? [inviter, ...addresses] : addresses
  )
  const terminate = (invitee) => {
    const state = identities.data?.[invitee]?.state
    if (!isMe || !TERMINABLE.includes(state)) return null
    const call = {contract: '', method: 'killInvitee', argument: invitee}
    return (
      <Action
        call={call}
        isDisabled={!sending.canAct || !outsideValidation}
        title={
          outsideValidation
            ? undefined
            : t('An invitation cannot be terminated during the validation.')
        }
        onClick={() =>
          sending.prepareTerminate(invitee, {
            title: t('Terminate the invitation of {{name}}?', {
              name: displayName(invitee, names),
            }),
            detail: t(
              'They can no longer validate with this invitation, and your invitation is not given back'
            ),
          })
        }
      >
        {t('Terminate', {context: 'invitation'})}
      </Action>
    )
  }
  return (
    <Stack spacing={2}>
      {inviter && (
        <>
          <Text fontWeight={600}>{t('Invited by')}</Text>
          <PersonRow
            address={inviter}
            identity={identities.data?.[inviter]}
            onOpen={onOpen}
          />
          <Text fontWeight={600} pt={2}>
            {t('Invitees')}
          </Text>
        </>
      )}
      {identityError && (
        <SmallText>
          {t('The node did not answer: {{message}}', {
            message: identityError.message,
            nsSeparator: '|',
          })}
        </SmallText>
      )}
      {identityLoading && <RowsLoading />}
      {identity && addresses.length === 0 && (
        <SmallText>
          {t(
            'No invitee on the way: an invitee shows here from its invitation until it is Verified.',
            {nsSeparator: '|'}
          )}
        </SmallText>
      )}
      {addresses.map((invitee) => (
        <PersonRow
          key={invitee}
          address={invitee}
          identity={identities.data?.[invitee]}
          onOpen={onOpen}
          action={terminate(invitee)}
        />
      ))}
    </Stack>
  )
}

/** The list `list` (ProfileList) of the profile of `address`, under its title and the tabs of the four lists. */
export function ProfileListPage({address, list, openProfile}) {
  const {t} = useTranslation()
  const router = useRouter()
  const {me, people} = useSocial()
  const isMe = address === me
  // Named as on the profile it was opened from.
  const {data: profile} = useProfile(address)
  const privateName = (!isMe && people[address]?.name) || null
  const name = profileNames(profile, privateName).name || shortAddress(address)
  const {
    data: identity,
    isLoading: identityLoading,
    error: identityError,
  } = useSocialIdentity(address)
  const trustsGiven = useTrustsGiven(
    list === ProfileList.TrustsGiven ? address : null
  )
  const rootRef = React.useRef()
  const stickyTop = useStickyTop(rootRef)
  const {tabsRef, panelRef, minH, goToStart} = useTabStart()
  const tabs = [
    profilesEnabled && {value: ProfileList.TrustedBy, label: t('Trusted by')},
    profilesEnabled && {
      value: ProfileList.TrustsGiven,
      label: t('Trusts given'),
    },
    profilesEnabled && {value: ProfileList.Members, label: t('Members')},
    {value: ProfileList.Invitees, label: t('Invitees')},
  ].filter(Boolean)
  const shown = tabs.find(({value}) => value === list)
  // In place of this list in the history: the way back leaves the lists at once.
  const openTab = (next) => {
    goToStart()
    if (next !== list)
      router.replace(
        {pathname: '/social', query: {...router.query, list: next}},
        undefined,
        {shallow: true}
      )
  }
  return (
    <Box ref={rootRef} w="full">
      <Box
        ref={tabsRef}
        position="sticky"
        top={`${stickyTop}px`}
        zIndex={1}
        bg="surface"
      >
        <HStack spacing={3} pb={1}>
          <PersonAvatar address={address} boxSize={8} rounded="md" />
          <Text
            as="h2"
            fontSize="lg"
            fontWeight={500}
            minW={0}
            wordBreak="break-word"
            noOfLines={1}
            title={address}
          >
            <bdi>{name}</bdi>
            {shown && ` · ${shown.label}`}
          </Text>
        </HStack>
        <ProfileTabs tabs={tabs} value={list} onChange={openTab} label={name} />
      </Box>
      <Stack
        ref={panelRef}
        spacing={3}
        pt={3}
        minH={minH}
        // The title and the tabs.
        sx={clearOf(stickyTop + 80)}
        {...tabPanelProps(list)}
      >
        {list === ProfileList.TrustedBy && (
          <TrustedBy address={address} onOpen={openProfile} />
        )}
        {list === ProfileList.TrustsGiven && (
          <TrustsGiven
            trusts={trustsGiven}
            isMine={isMe}
            onOpen={openProfile}
          />
        )}
        {list === ProfileList.Members && (
          <Members address={address} isMe={isMe} onOpen={openProfile} />
        )}
        {list === ProfileList.Invitees && (
          <Invitees
            isMe={isMe}
            identity={identity}
            identityLoading={identityLoading}
            identityError={identityError}
            onOpen={openProfile}
          />
        )}
      </Stack>
    </Box>
  )
}
