import React from 'react'
import {useRouter} from 'next/router'
import {useTranslation} from 'react-i18next'
import {Box, Button, Flex, HStack, Stack, Text} from '@chakra-ui/react'
import Layout from '../shared/components/layout'
import {ErrorDetails} from '../shared/components/states'
import {SmallText, Page, PageTitle} from '../shared/components/components'
import {PrimaryButton} from '../shared/components/button'
import {notePageScroll} from '../shared/utils/page-scroll'
import {useSocial} from '../screens/social/provider'
import {isSocialAddress} from '../screens/social/people'
import {
  NameDialog,
  SocialInfoDialog,
} from '../screens/social/components/dialogs'
import {Editor} from '../screens/social/components/editor'
import {StatusDot} from '../screens/social/components/identity'
import {ConfirmDialog} from '../screens/social/components/send-dialogs'
import {PostTarget} from '../screens/social/contract'
import {SocialThread} from '../screens/social/components/thread'
import {idKey} from '../screens/social/feed'
import {scanState} from '../screens/social/scan'
import {
  SOCIAL_FONT_SIZES,
  TabButton,
  useNow,
} from '../screens/social/views/common'
import {Home} from '../screens/social/views/home'
import {Notifications} from '../screens/social/views/inbox'
import {ContactsView} from '../screens/social/views/contacts'
import {ProfileView} from '../screens/social/views/profile'
import {WaitingLine} from '../screens/social/components/waiting-line'
import {BackToTop} from '../screens/social/components/back-to-top'
import {
  DISCOVER_PAGE_PX,
  DiscoverColumn,
  SkipToDiscover,
  useRoomForDiscover,
} from '../screens/social/components/discover'
import {TopicView} from '../screens/social/views/topic'
import {SettingsTab, SocialSettingsView} from '../screens/social/views/settings'
import {ModerationTab, ModerationView} from '../screens/social/views/moderation'
import {
  ChatTitle,
  ChatView,
  MessagesList,
} from '../screens/social/views/messages'
import {GroupEditView} from '../screens/social/views/groups'
import {OpenTopicContext} from '../screens/social/components/topic'
import {topicOf, topicChannel} from '../screens/social/topics'
import {shownNames} from '../screens/social/profiles'
import {
  MentionContext,
  OpenPostContext,
} from '../screens/social/components/rich-text'
import {findPost} from '../screens/social/post-links'
import {threadPost} from '../screens/social/hiding'
import {scrollingParent} from '../screens/social/scrolling'
import {BackIcon, InfoIcon} from '../screens/social/components/icons'
import {
  editorMove,
  replyFocusInThread,
  scrollToShowAbove,
  withCompose,
} from '../screens/social/editor-history'

const View = {
  Feed: 'feed',
  Messages: 'messages',
  Notifications: 'notifications',
  Contacts: 'contacts',
  Profile: 'profile',
  Settings: 'settings',
  Moderation: 'moderation',
}

/** A view of an older link: Home is the Feed; the Inbox, its Messages or its Notifications. */
const viewOf = ({view, inbox}) => {
  if (view === 'home') return View.Feed
  if (view === 'inbox')
    return inbox === 'messages' ? View.Messages : View.Notifications
  return Object.values(View).includes(view) ? view : View.Feed
}

/**
 * idena.social, read from the app's own node and laid out as the phone app's Social tab: five tabs, Feed (the search
 * with the feed's filter at its end), Messages, Notifications, Contacts (the people invited) and Profile (yours; its ⚙ opens Social settings: the
 * people and topics followed, what is muted, blocked and hidden); a thread, another profile or a topic opens on top.
 */
export default function SocialPage() {
  const {t} = useTranslation()
  const router = useRouter()
  const {query} = router
  const now = useNow()
  const social = useSocial()
  const {
    cache,
    feed,
    hidden,
    head,
    error,
    missingMethod,
    node,
    me,
    unread,
    unreadConversations,
    offersTo,
    scanOff,
    setPageOpen,
    sending,
  } = social
  const [isInfoOpen, setIsInfoOpen] = React.useState(false)
  const [renaming, setRenaming] = React.useState(null)

  React.useEffect(() => {
    setPageOpen(true)
    return () => setPageOpen(false)
  }, [setPageOpen])

  // A new view opens at its top and the way back finds a list where it was left: the Page keeps it (page-scroll.js).

  const view = viewOf(query)
  const settingsTab = Object.values(SettingsTab).includes(query.tab)
    ? query.tab
    : null
  const go = (next) =>
    router.push({pathname: '/social', query: next}, undefined, {shallow: true})
  const openThread = (id, focus) =>
    go(focus !== undefined ? {post: id, focus} : {post: id})
  const openProfile = (address) =>
    address?.toLowerCase() === me
      ? go({view: View.Profile})
      : go({address: address.toLowerCase()})

  // Ids as text: an older contract version's carry its prefix ("preV5:12").
  const postId = query.post !== undefined ? idKey(query.post) : null
  // Opened from a profile, the inbox or the search: that item is shown and marked.
  const focusId = query.focus !== undefined ? idKey(query.focus) : null
  // A post hidden still opens (folded); a blocked account's does not.
  const thread = React.useMemo(
    () => (postId === null ? null : threadPost(feed, postId, hidden, me)),
    [feed, hidden, me, postId]
  )
  const profileAddress = isSocialAddress(query.address)
    ? String(query.address).toLowerCase()
    : null
  const topic =
    query.topic !== undefined ? topicOf(topicChannel(query.topic)) : null
  const openTopic = React.useCallback(
    (name) =>
      router.push({pathname: '/social', query: {topic: name}}, undefined, {
        shallow: true,
      }),
    [router]
  )
  // The "@name" of the texts, by who holds the name now.
  const openProfileRef = React.useRef(openProfile)
  openProfileRef.current = openProfile
  const {profiles} = social
  const mentions = React.useMemo(() => {
    const names = shownNames(profiles)
    return {
      names,
      addressOf: new Map(
        Object.entries(names).map(([address, name]) => [name.slice(1), address])
      ),
      open: (address) => openProfileRef.current(address),
    }
  }, [profiles])
  // A link to a post of the website opens it here once it is read.
  const openPostRef = React.useRef()
  openPostRef.current = (id) => {
    const found = findPost(feed, id)
    if (!found) return false
    const {threadId, node: item} = found
    openThread(threadId, item.id === threadId ? undefined : item.id)
    return true
  }
  const openPost = React.useCallback((id) => openPostRef.current(id), [])
  // A conversation by its key: its participants, lowercase, sorted, joined by "-", after "clear:" or "public:" for
  // those kinds of contract v7's messages; or a group's (groups.js).
  const isChatKey = (key) =>
    typeof key === 'string' &&
    (/^((clear|public):)?0x[0-9a-f]{40}(-0x[0-9a-f]{40})*$/.test(key) ||
      /^g:0x[0-9a-f]{40}:[0-9a-f]{32}$/.test(key))
  const chatKey = isChatKey(query.chat) ? query.chat : null
  const openChat = (key) => go({chat: key})
  // A group to make ("new") or to change (its key).
  const groupEdit =
    query.group === 'new' || isChatKey(query.group) ? query.group : null
  const contact =
    view === View.Contacts && query.contact !== undefined
      ? String(query.contact)
      : null
  const onPage =
    contact !== null ||
    query.list !== undefined ||
    chatKey !== null ||
    groupEdit !== null ||
    postId !== null ||
    profileAddress !== null ||
    topic !== null ||
    view === View.Settings

  // The column beside the Feed itself. Every view has the page padding that makes room for it: the tabs stay where they
  // are on the way from one to another.
  const hasRoom = useRoomForDiscover()
  const showsDiscover =
    hasRoom && !onPage && view === View.Feed && !sending.draft

  // The pinned tabs row; the ↑ button scrolls the page that holds it (B-175).
  const headerRef = React.useRef()

  // The editor is a step of the history (editor-history.js): the way back closes it as Cancel does, and Cancel or a
  // sent post step back to the thread or page it was opened from. A draft left open on another page closes too.
  const hasDraft = Boolean(sending.draft)
  const hasCompose = query.compose !== undefined
  const editorRef = React.useRef({hadDraft: hasDraft, hadCompose: hasDraft})
  // As the draft opens, while the page still shows what the editor takes the place of: the way back finds its scroll.
  if (hasDraft && !editorRef.current.hadDraft && !hasCompose) {
    const area = scrollingParent(headerRef.current)
    if (area) notePageScroll(area.scrollTop)
  }
  React.useEffect(() => {
    const move = editorMove({...editorRef.current, hasDraft, hasCompose})
    editorRef.current = {hadDraft: hasDraft, hadCompose: hasCompose}
    if (move === 'push')
      router.push({pathname: '/social', query: withCompose(query)}, undefined, {
        shallow: true,
      })
    else if (move === 'cancel') sending.cancelDraft()
    else if (move === 'back') router.back()
    // Only the draft and the editor's step decide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasDraft, hasCompose])

  const state = scanOff
    ? {health: 'off', kind: 'scanOff'}
    : scanState(node, head, cache)

  const status = sending.status && (
    <Text fontSize="sm" color={sending.status.error ? 'red.text' : 'muted'}>
      {sending.status.text}
    </Text>
  )

  // A reply or comment written from the thread it answers: the thread stays and scrolls, the editor stays under it.
  const replyFocus = replyFocusInThread(
    sending.draft,
    postId,
    Boolean(thread),
    idKey
  )
  const pinnedEditorRef = React.useRef()
  const scrollArea = React.useCallback(
    () => scrollingParent(headerRef.current),
    []
  )
  React.useEffect(() => {
    // Once the editor's step is in the history (editor-history.js): a new step scrolls the page to its top
    // (page-scroll.js), which would undo this. Then the answered item shows just above the editor. A timer, not a
    // frame: a window that draws nothing runs no animation frame.
    if (replyFocus === null || !hasCompose) return undefined
    const timer = setTimeout(() => {
      const editor = pinnedEditorRef.current
      const item = document.querySelector(
        `[data-thread-item="${CSS.escape(String(replyFocus))}"]`
      )
      const area = scrollingParent(editor)
      if (!editor || !item || !area) return
      area.scrollBy(
        0,
        scrollToShowAbove(
          item.getBoundingClientRect(),
          editor.getBoundingClientRect().top,
          area.getBoundingClientRect().top
        )
      )
    }, 50)
    return () => clearTimeout(timer)
  }, [replyFocus, hasCompose])

  let content
  if (replyFocus !== null)
    content = (
      <Stack spacing={4} w="full">
        <SocialThread
          node={thread}
          now={now}
          focusId={replyFocus}
          onProfile={openProfile}
        />
        {/* Pinned over the scrolling area's 24 px bottom padding too: no strip of the thread shows below it. */}
        <Box
          ref={pinnedEditorRef}
          position="sticky"
          bottom={-6}
          zIndex={1}
          bg="surface"
          borderTopWidth={1}
          borderColor="gray.100"
          pt={3}
          pb={8}
        >
          <Editor now={now} status={status} underThread />
        </Box>
      </Stack>
    )
  // Otherwise the editor takes the page while it is open, as for a new post.
  else if (sending.draft) content = <Editor now={now} status={status} />
  // The editor just closed and its step is about to leave the history: a list drawn before then would start afresh.
  else if (hasCompose && postId === null) content = null
  else if (postId !== null)
    content = thread ? (
      <SocialThread
        node={thread}
        now={now}
        focusId={focusId}
        onProfile={openProfile}
      />
    ) : (
      <SmallText>
        {feed.some(({id}) => idKey(id) === postId)
          ? t(
              'Its author is blocked. Unblock them in Social settings to see it.'
            )
          : t('This post is not in the blocks read so far.')}
      </SmallText>
    )
  else if (groupEdit !== null)
    content = (
      <GroupEditView
        chatKey={groupEdit === 'new' ? null : groupEdit}
        onSent={() => router.back()}
        openChat={openChat}
      />
    )
  else if (chatKey !== null)
    content = (
      <ChatView key={chatKey} chatKey={chatKey} now={now} openChat={openChat} />
    )
  else if (topic !== null)
    content = (
      <TopicView
        name={topic}
        now={now}
        openThread={openThread}
        openProfile={openProfile}
      />
    )
  else if (profileAddress)
    content = (
      <ProfileView
        address={profileAddress}
        list={query.list ?? null}
        openList={(list) => go({address: profileAddress, list})}
        now={now}
        openThread={openThread}
        openProfile={openProfile}
        onRename={setRenaming}
        openChat={openChat}
        openSettings={(tab) =>
          go(tab ? {view: View.Settings, tab} : {view: View.Settings})
        }
      />
    )
  else if (view === View.Profile)
    content = me ? (
      <ProfileView
        address={me}
        list={query.list ?? null}
        openList={(list) => go({view: View.Profile, list})}
        now={now}
        openThread={openThread}
        openProfile={openProfile}
        onRename={setRenaming}
        openSettings={(tab) =>
          go(tab ? {view: View.Settings, tab} : {view: View.Settings})
        }
      />
    ) : (
      <SmallText>{t("Waiting for the node's address…")}</SmallText>
    )
  else if (view === View.Settings)
    content = (
      <SocialSettingsView
        tab={settingsTab}
        setTab={(tab) => go({view: View.Settings, tab})}
        now={now}
        openThread={openThread}
        openProfile={openProfile}
        onRename={setRenaming}
      />
    )
  else if (view === View.Moderation)
    content = (
      <ModerationView
        tab={
          Object.values(ModerationTab).includes(query.tab)
            ? query.tab
            : ModerationTab.Reports
        }
        setTab={(next) =>
          router.replace(
            {pathname: '/social', query: {view: View.Moderation, tab: next}},
            undefined,
            {shallow: true}
          )
        }
        now={now}
        openThread={openThread}
        openProfile={openProfile}
      />
    )
  else if (view === View.Messages)
    content = (
      <MessagesList
        now={now}
        openChat={openChat}
        newGroup={() => go({group: 'new'})}
      />
    )
  else if (view === View.Contacts)
    content = (
      <ContactsView
        contact={contact}
        isInviting={query.new !== undefined}
        invitee={query.invitee}
        openContact={(id) => go({view: View.Contacts, contact: id})}
        closeContact={() => router.back()}
        setInviting={(isOpen) =>
          // Not a step of the history: the way back never opens the drawer again.
          router.replace(
            {
              pathname: '/social',
              query: {view: View.Contacts, ...(isOpen ? {new: 1} : {})},
            },
            undefined,
            {shallow: true}
          )
        }
        openProfile={openProfile}
        openChat={openChat}
      />
    )
  else if (view === View.Notifications)
    content = (
      <Notifications
        now={now}
        openThread={openThread}
        openProfile={openProfile}
      />
    )
  else
    content = (
      <Home
        now={now}
        openThread={openThread}
        openProfile={openProfile}
        onRename={setRenaming}
        openList={(list) =>
          go({
            view: View.Settings,
            tab: list === 'topics' ? SettingsTab.Topics : SettingsTab.People,
          })
        }
      />
    )

  // The page needs no synced node to show what was read: it stays shown while the node syncs.
  return (
    <Layout>
      <OpenTopicContext.Provider value={openTopic}>
        <MentionContext.Provider value={mentions}>
          <OpenPostContext.Provider value={openPost}>
            <Page {...(hasRoom ? {px: DISCOVER_PAGE_PX} : {})}>
              <Stack spacing={4} w="full" sx={SOCIAL_FONT_SIZES}>
                {/* Over the feed and its column both: as wide in every view, nothing of it moves between them. */}
                <Flex align="center" justify="space-between" maxW="3xl">
                  <PageTitle mb={0}>{t('Social')}</PageTitle>
                  <HStack
                    as="button"
                    spacing={2}
                    onClick={() => setIsInfoOpen(true)}
                    title={t('Details')}
                  >
                    <StatusDot health={state.health} size={3} />
                    {node?.peers > 0 && (
                      <Text fontWeight={500} color="muted">
                        {node.peers}
                      </Text>
                    )}
                    <InfoIcon color="muted" />
                  </HStack>
                </Flex>
                <WaitingLine />
                {missingMethod && (
                  <Text fontSize="sm" color="red.text">
                    {t(
                      'This node cannot read Idena Social. It needs a node version with the bcn_contractCalls method, as the one built into this app.'
                    )}
                  </Text>
                )}
                {error && !missingMethod && (
                  <Box role="status">
                    <SmallText>
                      {error.timeout
                        ? t('The node took too long to answer. Trying again.')
                        : t('The last read failed. Trying again.')}
                    </SmallText>
                    {!error.timeout && <ErrorDetails error={error} />}
                  </Box>
                )}
                {/* Pinned at the top while the page scrolls, over the scrolling area's 24 px top padding too (B-175). */}
                {!sending.draft && (
                  <Box
                    ref={headerRef}
                    position="sticky"
                    top={-6}
                    zIndex={2}
                    bg="surface"
                    py={2}
                  >
                    <Box maxW="3xl">
                      {onPage ? (
                        <HStack spacing={4} minH={8}>
                          <Button
                            variant="link"
                            leftIcon={<BackIcon />}
                            flexShrink={0}
                            onClick={() => router.back()}
                          >
                            {t('Back')}
                          </Button>
                          {chatKey !== null && query.list === undefined && (
                            <ChatTitle
                              chatKey={chatKey}
                              openProfile={openProfile}
                            />
                          )}
                        </HStack>
                      ) : (
                        <HStack
                          spacing={0}
                          flexWrap="wrap"
                          columnGap={1}
                          rowGap={2}
                        >
                          <TabButton
                            isActive={view === View.Feed}
                            onClick={() => {
                              // On it already: back to its top, whatever its address says.
                              if (view === View.Feed)
                                scrollArea()?.scrollTo({top: 0})
                              else go({view: View.Feed})
                            }}
                          >
                            {t('Feed')}
                          </TabButton>
                          <TabButton
                            isActive={view === View.Messages}
                            badge={unreadConversations}
                            onClick={() => go({view: View.Messages})}
                          >
                            {t('Messages')}
                          </TabButton>
                          <TabButton
                            isActive={view === View.Notifications}
                            badge={unread.length + offersTo.length}
                            onClick={() => go({view: View.Notifications})}
                          >
                            {t('Notifications')}
                          </TabButton>
                          <TabButton
                            isActive={view === View.Contacts}
                            onClick={() => go({view: View.Contacts})}
                          >
                            {t('Contacts')}
                          </TabButton>
                          <TabButton
                            isActive={view === View.Profile}
                            onClick={() => go({view: View.Profile})}
                          >
                            {t('Profile')}
                          </TabButton>
                          <Box flex={1} />
                          <PrimaryButton
                            isDisabled={!sending.canAct}
                            onClick={() =>
                              sending.startDraft(PostTarget.newPost())
                            }
                          >
                            {t('Post')}
                          </PrimaryButton>
                        </HStack>
                      )}
                      {/* Pinned too: in a long thread or conversation the answer to an action is not out of view. */}
                      {status && <Box pt={2}>{status}</Box>}
                    </Box>
                  </Box>
                )}
                <Flex align="flex-start">
                  <Box flex={1} minW={0} maxW="3xl">
                    {showsDiscover && <SkipToDiscover />}
                    {content}
                  </Box>
                  {showsDiscover && (
                    <DiscoverColumn
                      now={now}
                      openThread={openThread}
                      openProfile={openProfile}
                    />
                  )}
                </Flex>
              </Stack>
              {!sending.draft && postId === null && chatKey === null && (
                <BackToTop areaOf={scrollArea} />
              )}
              {isInfoOpen && (
                <SocialInfoDialog
                  state={state}
                  onClose={() => setIsInfoOpen(false)}
                />
              )}
              {sending.confirm && (
                <ConfirmDialog
                  pending={sending.confirm}
                  onSend={sending.send}
                  onCancel={sending.cancelConfirm}
                />
              )}
              {renaming && (
                <NameDialog
                  key={renaming}
                  address={renaming}
                  onClose={() => setRenaming(null)}
                />
              )}
            </Page>
          </OpenPostContext.Provider>
        </MentionContext.Provider>
      </OpenTopicContext.Provider>
    </Layout>
  )
}
