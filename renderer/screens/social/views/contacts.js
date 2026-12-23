/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Box, Flex, HStack, Stack, Text, useDisclosure} from '@chakra-ui/react'
import {SmallText} from '../../../shared/components/components'
import {
  InviteProvider,
  useInviteDispatch,
  useInviteState,
} from '../../../shared/providers/invite-context'
import {useChainState} from '../../../shared/providers/chain-context'
import {mapToFriendlyStatus} from '../../../shared/providers/identity-context'
import {useFailToast, useSuccessToast} from '../../../shared/hooks/use-toast'
import {dummyAddress} from '../../../shared/utils/utils'
import {NoContacts} from '../../contacts/components'
import {
  ContactCard,
  InviteActionBar,
  IssueInviteDrawer,
  KillInviteDrawer,
} from '../../contacts/containers'
import {
  contactListView,
  contactName,
  givenName,
  isAccount,
} from '../../contacts/utils'
import {NameForm} from '../components/dialogs'
import {NextIcon} from '../components/icons'
import {PersonAvatar} from '../components/profile-public'
import {person} from '../people'
import {useSocial} from '../provider'
import {Rows, SearchField} from './common'
import {rowProps} from '../components/post'
import {useKeptState} from '../kept-state'

/** An invited person's `name`, or the address, and where the invitation is. */
function ContactLine({contact, name, onOpen}) {
  const {t} = useTranslation()
  const {receiver, mining, terminating, activated} = contact
  let hint = ''
  if (mining) hint = t('Mining...')
  else if (terminating) hint = t('Terminating...')
  else if (activated) hint = mapToFriendlyStatus(contact.identity?.state)
  return (
    <HStack
      as="button"
      type="button"
      spacing={3}
      textAlign="start"
      _focusVisible={{
        boxShadow: 'inset 0 0 0 2px var(--chakra-colors-blue-500)',
      }}
      {...rowProps(onOpen)}
    >
      <PersonAvatar
        address={receiver ?? dummyAddress}
        boxSize={10}
        rounded="md"
      />
      <Box flex={1} minW={0}>
        <Text
          fontWeight={500}
          fontSize="md"
          noOfLines={1}
          wordBreak="break-all"
        >
          {name || receiver || t('...')}
        </Text>
        {hint && <SmallText>{hint}</SmallText>}
      </Box>
      <NextIcon color="muted" boxSize={4} />
    </HStack>
  )
}

/** The one name of each contact (contacts/utils.js). */
function useNameOf() {
  const {people, names} = useSocial()
  return React.useCallback(
    (contact) => contactName(contact, people, names),
    [names, people]
  )
}

/** Moves the name given to an invitation to Social once the person has an account. */
function NamesMoved() {
  const {moveContactNames} = useSocial()
  const {invites} = useInviteState()
  const {updateInvite} = useInviteDispatch()
  React.useEffect(() => {
    moveContactNames(invites).forEach((id) =>
      updateInvite(id, {nameInSocial: true})
    )
  }, [invites, moveContactNames, updateInvite])
  return null
}

/** Renames a contact: in Social once it has an account (or a name there), else on the invitation. */
function ContactNameDialog({contact, onClose}) {
  const {people, setPerson} = useSocial()
  const {updateInvite} = useInviteDispatch()
  const {id, receiver} = contact
  const social = people[receiver?.toLowerCase()]
  return (
    <NameForm
      address={receiver}
      current={givenName(contact, people)}
      onSave={(name) => {
        if (isAccount(contact) || social?.name) {
          setPerson({...(social || person(receiver)), name})
          updateInvite(id, {nameInSocial: true})
        } else {
          updateInvite(id, {firstName: name, lastName: '', nameInSocial: false})
        }
      }}
      onClose={onClose}
    />
  )
}

function ContactsList({canSend, onOpen, onInvite}) {
  const {t} = useTranslation()
  const {invites} = useInviteState()
  const nameOf = useNameOf()
  const [query, setQuery] = useKeptState('contacts.query', '')
  const {contacts, status} = React.useMemo(
    () => contactListView(invites, query.trim(), nameOf),
    [invites, nameOf, query]
  )
  const hasContacts = contactListView(invites).status !== 'empty'
  return (
    <Stack spacing={3} w="full">
      <Flex align="center" columnGap={4} rowGap={3} wrap="wrap">
        <Box flex="1 1 260px">
          {hasContacts && <SearchField value={query} onChange={setQuery} />}
        </Box>
        <InviteActionBar isDisabled={!canSend} onNewContact={onInvite} />
      </Flex>
      {!hasContacts && <NoContacts />}
      {hasContacts && status === 'notFound' && (
        <SmallText>{t('No contacts found...')}</SmallText>
      )}
      <Rows>
        {contacts.map((contact) => (
          <ContactLine
            key={contact.id}
            contact={contact}
            name={nameOf(contact)}
            onOpen={() => onOpen(contact.id)}
          />
        ))}
      </Rows>
    </Stack>
  )
}

function ContactPage({id, canSend, onClose, openProfile, openChat}) {
  const {t} = useTranslation()
  const nameOf = useNameOf()
  const {chatKey} = useSocial()
  const {invites} = useInviteState()
  const renaming = useDisclosure()
  const ending = useDisclosure()
  const successToast = useSuccessToast()
  const failToast = useFailToast()
  const contact = invites.find((one) => one.id === id && !one.deletedAt)
  if (!contact) return <SmallText>{t('No contacts found...')}</SmallText>
  return (
    <>
      <ContactCard
        contact={contact}
        name={nameOf(contact)}
        canSend={canSend}
        onEditContact={renaming.onOpen}
        onRemoveContact={onClose}
        onKillContact={ending.onOpen}
        onProfile={openProfile}
        onMessage={(address) => openChat(chatKey([address.toLowerCase()]))}
      />
      {renaming.isOpen && (
        <ContactNameDialog contact={contact} onClose={renaming.onClose} />
      )}
      <KillInviteDrawer
        invite={contact}
        isOpen={ending.isOpen}
        onClose={ending.onClose}
        onKill={() => {
          successToast(t('Invite terminated'))
          ending.onClose()
        }}
        onKillFail={(error) =>
          failToast({
            title: t('The invite could not be terminated'),
            description: error,
          })
        }
      />
    </>
  )
}

/**
 * Contacts: the people invited to Idena, a click opens one (`contact`, its id; null for the list), and the drawer to
 * invite another (`isInviting`, for the address `invitee` when a link gives one). `openContact(id)` and
 * `setInviting(isOpen)` change the page's address; `closeContact` goes back to the list. Nothing is sent while the
 * node does not answer or syncs.
 */
export function ContactsView({
  contact,
  isInviting,
  invitee,
  openContact,
  closeContact,
  setInviting,
  openProfile,
  openChat,
}) {
  const {t} = useTranslation()
  const {syncing, offline, loading} = useChainState()
  const canSend = !syncing && !offline && !loading
  const successToast = useSuccessToast()
  const failToast = useFailToast()
  return (
    <InviteProvider>
      <NamesMoved />
      {contact === null ? (
        <ContactsList
          canSend={canSend}
          onOpen={openContact}
          onInvite={() => setInviting(true)}
        />
      ) : (
        <ContactPage
          key={contact}
          id={contact}
          canSend={canSend}
          onClose={closeContact}
          openProfile={openProfile}
          openChat={openChat}
        />
      )}
      <IssueInviteDrawer
        key={invitee ?? ''}
        inviteeAddress={invitee}
        canSend={canSend}
        isOpen={isInviting}
        onClose={() => setInviting(false)}
        onIssue={async (invite) => {
          successToast({
            title: t('Invitation code created'),
            description: invite.hash,
          })
          await setInviting(false)
          openContact(invite.id)
        }}
        onIssueFail={(error) => failToast(error ?? t('Something went wrong'))}
      />
    </InviteProvider>
  )
}
