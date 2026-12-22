import {Flex, useBoolean, useDisclosure} from '@chakra-ui/react'
import {useRouter} from 'next/router'
import * as React from 'react'
import {useTranslation} from 'react-i18next'
import {
  ContactListSidebar,
  ContactCard,
  IssueInviteDrawer,
  EditContactDrawer,
  KillInviteDrawer,
} from '../screens/contacts/containers'
import Layout from '../shared/components/layout'
import {useChainState} from '../shared/providers/chain-context'
import {NoContactDataPlaceholder} from '../screens/contacts/components'
import {
  InviteProvider,
  useInviteState,
} from '../shared/providers/invite-context'
import {contactListView} from '../screens/contacts/utils'
import {useFailToast, useSuccessToast} from '../shared/hooks/use-toast'
import {Page} from '../shared/components/components'

export default function ContactsPage() {
  const {t} = useTranslation()

  const router = useRouter()
  const {query} = router

  const {syncing, offline, loading} = useChainState()

  const [selectedContact, setSelectedContact] = React.useState(null)

  const sendInviteDisclosure = useDisclosure()
  const {onOpen: onOpenInviteDrawer, onClose: onCloseInviteDrawer} =
    sendInviteDisclosure

  const {
    isOpen: isOpenEditContactDrawer,
    onOpen: onOpenEditContactDrawer,
    onClose: onCloseEditContactDrawer,
  } = useDisclosure()

  const {
    isOpen: isOpenKillContactDrawer,
    onOpen: onOpenKillContactDrawer,
    onClose: onCloseKillContactDrawer,
  } = useDisclosure()

  const didOpenInviteDrawerRef = React.useRef()

  React.useEffect(() => {
    if (query.new !== undefined && !didOpenInviteDrawerRef.current) {
      sendInviteDisclosure.onOpen()
      didOpenInviteDrawerRef.current = true
    }
  }, [query.new, sendInviteDisclosure])

  const successToast = useSuccessToast()
  const failToast = useFailToast()

  const [isMining, setIsMining] = useBoolean()

  const handleInviteMined = React.useCallback(() => {
    if (router.query.new !== undefined) {
      router.push('/contacts')
    }
    onCloseInviteDrawer()
    setIsMining.off()
  }, [onCloseInviteDrawer, router, setIsMining])

  return (
    <InviteProvider>
      <Layout syncing={syncing} offline={offline} loading={loading}>
        <Page p={0}>
          <Flex w="full">
            <ContactListSidebar
              selectedContactId={selectedContact?.id}
              onSelectContact={setSelectedContact}
              onNewContact={onOpenInviteDrawer}
            />
            <Flex flex={1} py={6} px={20}>
              {selectedContact ? (
                <ContactCard
                  contact={selectedContact}
                  onEditContact={onOpenEditContactDrawer}
                  onRemoveContact={() => {
                    setSelectedContact(null)
                  }}
                  onRecoverContact={(contact) => {
                    setSelectedContact(contact)
                  }}
                  onKillContact={onOpenKillContactDrawer}
                  onInviteMined={handleInviteMined}
                />
              ) : (
                <NoSelectedContact />
              )}
            </Flex>
          </Flex>

          <IssueInviteDrawer
            inviteeAddress={query.address}
            isMining={isMining}
            {...sendInviteDisclosure}
            onIssue={(invite) => {
              successToast({
                title: t('Invitation code created'),
                description: invite.hash,
              })
              setSelectedContact(invite)
              sendInviteDisclosure.onClose()
            }}
            onIssueFail={(error) => {
              failToast(error ?? t('Something went wrong'))
            }}
          />

          <EditContactDrawer
            contact={selectedContact ?? {}}
            isOpen={isOpenEditContactDrawer}
            onRename={({firstName, lastName}) => {
              setSelectedContact((contact) => ({
                ...contact,
                firstName,
                lastName,
              }))
              successToast(t('Changes have been saved'))
              onCloseEditContactDrawer()
            }}
            onClose={onCloseEditContactDrawer}
          />

          <KillInviteDrawer
            invite={selectedContact ?? {}}
            isOpen={isOpenKillContactDrawer}
            onClose={onCloseKillContactDrawer}
            onKill={() => {
              successToast(t('Invite terminated'))
              onCloseKillContactDrawer()
            }}
            onKillFail={(error) => {
              failToast({
                title: t('The invite could not be terminated'),
                description: error,
              })
            }}
          />
        </Page>
      </Layout>
    </InviteProvider>
  )
}

// Inside the InviteProvider: the page around it cannot read the contacts.
function NoSelectedContact() {
  const {invites} = useInviteState()
  return (
    <NoContactDataPlaceholder
      hasContacts={contactListView(invites).status !== 'empty'}
    />
  )
}
