/* eslint-disable react/prop-types */
import React from 'react'
import {useChainState} from '../../shared/providers/chain-context'
import {useEpochState} from '../../shared/providers/epoch-context'
import {useIdentityState} from '../../shared/providers/identity-context'
import {EpochPeriod} from '../../shared/types'
import {moveNamesToSocial} from '../contacts/utils'
import {
  blockedAddresses,
  mutedAddresses,
  peopleFromJson,
  socialNames,
  peopleToJson,
  person,
  withPerson,
} from './people'
import {
  hiding,
  picturesMode,
  visibleActivity,
  visibleFeed,
  wordFilter,
} from './hiding'
import {newActivity, NotifyKind, socialActivity} from './activity'
import {DEFAULT_FEED_FILTER} from './feed-filter'
import {postTargets} from './feed'
import {cacheFeed} from './scan'
import {useActivityNotices} from './notices'
import {useSocialScan} from './scan-loop'
import {useSocialSending} from './sending'
import {useChats} from './chats'
import {nodeMessages, socialRpc} from './node'
import {loadSocialCache, loadSocialSettings, saveSocialSetting} from './storage'
import {
  feedAddresses,
  useOffersTo,
  useProfiles,
  useRefreshProfiles,
} from './profile-hooks'
import {profilesEnabled, shownNames} from './profiles'
import {socialNewsCount} from './news-count'
import {activeBan, normalHex} from './moderation'
import {moderatedFeed, moderatedProfile} from './moderation-feed'
import {ModerationContext, useModeration} from './moderation-hooks'

/** How long a group message waits for the blocks up to the node's last one to be read (sendGroupMessage). */
const CATCH_UP_MS = 90 * 1000

const SocialContext = React.createContext(null)

export const useSocial = () => React.useContext(SocialContext)

/**
 * idena.social for the whole app, read from the node as the phone app does (the scan: scan-loop.js) and written
 * with the node's key (sending.js). Nothing is read while the node syncs, is offline, during a validation, or with
 * the scan off. The scan, the contacts and the settings are kept on this computer.
 */
export function SocialProvider({children}) {
  const {syncing, offline} = useChainState()
  const epoch = useEpochState()
  const identity = useIdentityState()
  const me = identity?.address?.toLowerCase() || null
  const validation =
    Boolean(epoch?.currentPeriod) && epoch.currentPeriod !== EpochPeriod.None
  const ready = !offline && !syncing && !validation

  const [cache, setCache] = React.useState()
  const [settings, setSettings] = React.useState()
  const [pageOpen, setPageOpen] = React.useState(false)
  const [inboxOpen, setInboxOpen] = React.useState(false)
  const [highlightAfter, setHighlightAfter] = React.useState(null)
  // The feed's filter (feed-filter.js), kept while the app runs, as on the phone.
  const [feedFilter, setFeedFilter] = React.useState(DEFAULT_FEED_FILTER)

  const cacheRef = React.useRef()

  React.useEffect(() => {
    let alive = true
    Promise.all([
      loadSocialCache().catch(() => null),
      loadSocialSettings().catch(() => ({
        unread: true,
        people: null,
        topics: [],
        seenThrough: null,
        notifyOff: [],
        scanOff: false,
        hiddenWords: [],
        hiddenPosts: [],
        savedPosts: [],
        blockedTopics: [],
        picturesInPosts: picturesMode(null),
        communityModeration: false,
      })),
    ]).then(([saved, savedSettings]) => {
      if (!alive) return
      cacheRef.current = saved
      setCache(saved)
      setSettings({
        ...savedSettings,
        people: peopleFromJson(savedSettings.people),
      })
    })
    return () => {
      alive = false
    }
  }, [])

  const loaded = cache !== undefined && settings !== undefined
  const scanOff = settings?.scanOff === true

  const {head, peers, error, missingMethod, readNewBlocks} = useSocialScan({
    ready,
    loaded,
    scanOff,
    pageOpen,
    cacheRef,
    setCache,
  })

  // Community moderation (moderation.js), off unless turned on: the feed every view reads is the moderated one.
  // While its first read of the contract runs, the feed waits, so that nothing about to be hidden is fetched.
  const moderation = useModeration({
    enabled: settings?.communityModeration === true,
    ready,
  })
  const epochNumber = epoch?.epoch ?? null
  const scannedFeed = React.useMemo(
    () => (cache ? cacheFeed(cache) : []),
    [cache]
  )
  const feed = React.useMemo(
    () =>
      moderation.loading
        ? []
        : moderatedFeed(scannedFeed, moderation.state, epochNumber),
    [epochNumber, moderation.loading, moderation.state, scannedFeed]
  )
  const targets = React.useMemo(() => postTargets(feed), [feed])
  const refreshProfiles = useRefreshProfiles()
  const sending = useSocialSending({
    ready,
    readNewBlocks,
    scannedThrough: cache?.authorsHeight ?? 0,
    onProfileChange: refreshProfiles,
    onModerationChange: moderation.refresh,
  })
  const people = React.useMemo(() => settings?.people || {}, [settings])
  const blocked = React.useMemo(() => blockedAddresses(people), [people])
  const muted = React.useMemo(() => mutedAddresses(people), [people])
  const picturesInPosts = picturesMode(settings?.picturesInPosts)
  const hiddenWords = React.useMemo(
    () => settings?.hiddenWords || [],
    [settings]
  )
  const hiddenPosts = React.useMemo(
    () => settings?.hiddenPosts || [],
    [settings]
  )
  const blockedTopics = React.useMemo(
    () => settings?.blockedTopics || [],
    [settings]
  )
  const savedPosts = React.useMemo(() => settings?.savedPosts || [], [settings])
  // Everything hidden on this computer (hiding.js), and the feed as shown with it.
  const hidden = React.useMemo(
    () =>
      hiding({
        blocked,
        words: wordFilter(hiddenWords),
        posts: new Set(hiddenPosts),
        topics: new Set(blockedTopics),
        muted,
        pictures: picturesInPosts,
      }),
    [blocked, blockedTopics, hiddenPosts, hiddenWords, muted, picturesInPosts]
  )
  const shownFeed = React.useMemo(
    () => visibleFeed(feed, hidden, me),
    [feed, hidden, me]
  )
  // A public message (contract v7) hidden by moderators, or from an account banned, is dropped for everyone, with no
  // placeholder (idena.social-ui docs/moderation.md); private ones are never moderated.
  const dropMessage = React.useCallback(
    (message) =>
      message.kind === 'public' &&
      (moderation.state.hidden.has(normalHex(message.hash)) ||
        Boolean(activeBan(moderation.state, message.from, epochNumber))),
    [epochNumber, moderation.state]
  )
  const chats = useChats({me, cache, ready, people, blocked, dropMessage})
  // The profiles of everyone shown: their claimed names first, the private ones given here beside them (B-72).
  const shownAddresses = React.useMemo(() => {
    const addresses = feedAddresses(feed)
    Object.keys(people).forEach((a) => addresses.add(a))
    chats.conversations.forEach(({others}) =>
      others.forEach((a) => addresses.add(a))
    )
    if (me) addresses.add(me)
    return addresses
  }, [chats.conversations, feed, me, people])
  const {profiles: readProfiles, reading: readingProfiles} =
    useProfiles(shownAddresses)
  // Banned accounts show no name, bio or picture while Community moderation is on.
  const profiles = React.useMemo(
    () =>
      moderation.state.bans.size === 0
        ? readProfiles
        : Object.fromEntries(
            Object.entries(readProfiles).map(([address, profile]) => [
              address,
              moderatedProfile(
                profile,
                address,
                moderation.state,
                epochNumber,
                me
              ),
            ])
          ),
    [epochNumber, me, moderation.state, readProfiles]
  )
  const moderationContext = React.useMemo(
    () => ({state: moderation.state, epoch: epochNumber, me}),
    [epochNumber, me, moderation.state]
  )
  const {names, parts: nameParts} = React.useMemo(
    () => socialNames(shownNames(profiles), people, me),
    [me, people, profiles]
  )
  const notifyKinds = React.useMemo(
    () =>
      Object.values(NotifyKind).filter(
        (kind) => !(settings?.notifyOff || []).includes(kind)
      ),
    [settings]
  )
  // What others did on your posts and where they named you, without what is hidden.
  const myName = profiles[me]
    ? shownNames({me: profiles[me]})[me] ?? null
    : null
  const activity = React.useMemo(
    () =>
      me
        ? visibleActivity(socialActivity(feed, me, myName), hidden, me).filter(
            // An answer Community moderation hid is no notification.
            ({answer}) => !answer?.moderated
          )
        : [],
    [feed, hidden, me, myName]
  )
  const seenThrough = settings?.seenThrough ?? null
  // The vouches offered to the account, waiting for its answer: in Notifications and its badge, read again at each
  // scan step (and after each profile call in a block, with the profiles).
  const offersQuery = useOffersTo(me)
  const offersTo = React.useMemo(
    () => offersQuery.data || [],
    [offersQuery.data]
  )
  const {refetch: refetchOffers} = offersQuery
  const scannedHeight = cache?.authorsHeight ?? 0
  React.useEffect(() => {
    if (profilesEnabled && me && scannedHeight > 0) refetchOffers()
  }, [me, refetchOffers, scannedHeight])

  const updateSettings = React.useCallback((key, next, saved = next) => {
    setSettings((current) => ({...current, [key]: next}))
    saveSocialSetting(key, saved).catch((saveError) =>
      global.logger?.error(
        'Cannot save a Social setting',
        key,
        saveError?.message
      )
    )
  }, [])

  // The first scan marks what is already there as seen.
  React.useEffect(() => {
    if (settings && seenThrough === null && cache?.authorsHeight > 0)
      updateSettings('seenThrough', cache.authorsHeight)
  }, [cache, seenThrough, settings, updateSettings])

  const unread = React.useMemo(
    () =>
      seenThrough === null
        ? []
        : newActivity(activity, seenThrough, notifyKinds),
    [activity, notifyKinds, seenThrough]
  )

  // While the feed waits for the first read of the moderation contract, the notices wait too: they would mark as
  // announced what the empty feed does not hold.
  useActivityNotices({
    activity,
    cache: moderation.loading ? null : cache,
    seenThrough,
    notifyKinds,
    names,
    readingNames: readingProfiles,
    inboxOpen,
  })

  // What was new when the list was opened stays marked until it closes: markSeen runs again as soon as the seen block
  // it saves changes, and at each scan step.
  const markSeen = React.useCallback(() => {
    if (!cache) return
    setHighlightAfter((current) => current ?? seenThrough)
    if (cache.authorsHeight > (seenThrough ?? 0))
      updateSettings('seenThrough', cache.authorsHeight)
  }, [cache, seenThrough, updateSettings])

  React.useEffect(() => {
    if (!inboxOpen) setHighlightAfter(null)
  }, [inboxOpen])

  const setPerson = React.useCallback(
    (next) => {
      const list = withPerson(people, next)
      updateSettings('people', list, peopleToJson(list))
    },
    [people, updateSettings]
  )

  // The names of invited people, moved here once they have an account (contacts/utils.js); answers the ids of the
  // contacts moved. Nothing moves while the lists are not read, or could not be: saving would replace them.
  const moveContactNames = React.useCallback(
    (invites) => {
      if (!settings || settings.unread) return []
      const {people: next, moved} = moveNamesToSocial(invites, people)
      if (next !== people) updateSettings('people', next, peopleToJson(next))
      return moved
    },
    [people, settings, updateSettings]
  )

  // Those of the saved contacts, when the app starts; the Contacts tab moves those of people who join later.
  const contactsMoved = React.useRef(false)
  React.useEffect(() => {
    if (!settings || contactsMoved.current) return
    contactsMoved.current = true
    try {
      moveContactNames(global.invitesDb?.getInvites() ?? []).forEach((id) =>
        global.invitesDb.updateInvite(id, {nameInSocial: true})
      )
    } catch (moveError) {
      global.logger?.error('Cannot read the contacts', moveError?.message)
    }
  }, [moveContactNames, settings])

  const followedTopics = React.useMemo(() => settings?.topics || [], [settings])

  const setTopicFollowed = React.useCallback(
    (name, follow) => {
      const others = followedTopics.filter((topic) => topic !== name)
      updateSettings('topics', follow ? [...others, name].sort() : others)
    },
    [followedTopics, updateSettings]
  )

  const setPeople = React.useCallback(
    (list) => updateSettings('people', list, peopleToJson(list)),
    [updateSettings]
  )

  // Hides one post, reply or comment by its transaction hash, or shows it again.
  const setPostHidden = React.useCallback(
    (hash, hide) => {
      const key = String(hash).toLowerCase()
      const others = hiddenPosts.filter((one) => one !== key)
      updateSettings('hiddenPosts', hide ? [...others, key].sort() : others)
    },
    [hiddenPosts, updateSettings]
  )

  // Saves one post, reply or comment for later by its transaction hash, or takes it out: the last saved last.
  const setPostSaved = React.useCallback(
    (hash, save) => {
      const key = String(hash).toLowerCase()
      const others = savedPosts.filter((one) => one !== key)
      updateSettings('savedPosts', save ? [...others, key] : others)
    },
    [savedPosts, updateSettings]
  )

  // Blocks a topic (no longer followed), or unblocks it.
  const setTopicBlocked = React.useCallback(
    (name, block) => {
      const others = blockedTopics.filter((topic) => topic !== name)
      updateSettings('blockedTopics', block ? [...others, name].sort() : others)
      if (block && followedTopics.includes(name)) setTopicFollowed(name, false)
    },
    [blockedTopics, followedTopics, setTopicFollowed, updateSettings]
  )

  const {messageKeys} = chats
  // Sends `text` to `others` (lowercase) once each one's public key is known.
  // `kind`: private (recipients hidden, the default), clear (recipients shown) or public (message-format.js);
  // `options`: {replyTo, onSent} (sending.js, prepareMessage).
  const sendMessage = React.useCallback(
    (others, text, kind = 'private', options = {}) => {
      // A public message is not encrypted: it needs no key.
      const keys = others.map((address) => messageKeys[address] || '')
      if (kind !== 'public' && keys.some((key) => key === '')) return
      sending.prepareMessage(others, keys, text, kind, options)
    },
    [messageKeys, sending]
  )

  // The like of a message of the conversation with `others`, sent as its other messages are.
  const likeMessage = React.useCallback(
    (others, messageId, kind = 'private') => {
      const keys = others.map((address) => messageKeys[address] || '')
      if (kind !== 'public' && keys.some((key) => key === '')) return
      sending.prepareMessageLike(others, keys, messageId, kind)
    },
    [messageKeys, sending]
  )

  // A group's key message (groups.js): `group` (its last key; null for a new one) named `name`, with `members`
  // besides the account, once each one's public key is known.
  const saveGroup = React.useCallback(
    (group, name, members) => {
      const keys = members.map((address) => messageKeys[address] || '')
      if (keys.some((key) => key === '')) return
      sending.prepareGroupKey(
        group,
        name,
        members,
        keys,
        nodeMessages().encrypt
      )
    },
    [messageKeys, sending]
  )

  // Sends `text` to the group of `conversation`, titled `title` here, with its newest key: the blocks up to the
  // node's last one are read first, so that a key message of a change is never missed (whoever it removed could
  // read a message sealed with the key before it). Rejects when they cannot be read in time, or `me` was removed.
  const {readThrough, latestConversation} = chats
  const sendGroupMessage = React.useCallback(
    async (conversation, text, title) => {
      const last = (await socialRpc('bcn_lastBlock')).height
      readNewBlocks()
      const until = Date.now() + CATCH_UP_MS
      while (readThrough() < last) {
        if (Date.now() > until) throw new Error('behind')

        await new Promise((resolve) => {
          setTimeout(resolve, 1000)
        })
      }
      const latest = latestConversation(conversation.key)
      if (!latest?.group || latest.removedMe) throw new Error('removed')
      sending.prepareGroupMessage(latest.group, text, title)
    },
    [latestConversation, readNewBlocks, readThrough, sending]
  )

  // Tells `removed`, taken out of the group of `group` (its key before the change), that they were.
  const sendGroupNotice = React.useCallback(
    (group, removed, title) =>
      sending.prepareGroupNotice(group, removed, title),
    [sending]
  )

  // Takes a conversation out of Requests: its people are marked to message (a group's: its admin).
  const acceptChat = React.useCallback(
    (conversation) => {
      let list = people
      for (const address of conversation.group
        ? [conversation.group.admin]
        : conversation.others)
        list = withPerson(list, {
          ...(list[address] || person(address)),
          message: true,
        })
      updateSettings('people', list, peopleToJson(list))
    },
    [people, updateSettings]
  )

  const value = React.useMemo(
    () => ({
      cache,
      feed,
      // The feed as scanned, before Community moderation: for the moderators' tools only (what they review).
      scannedFeed,
      moderation,
      head,
      error,
      missingMethod,
      epochStart: epoch?.startBlock ?? null,
      node: offline ? null : {peers, syncing, validation},
      me,
      people,
      names,
      nameParts,
      profiles,
      setPerson,
      setPeople,
      moveContactNames,
      followedTopics,
      setTopicFollowed,
      setFollowedTopics: (list) => updateSettings('topics', list),
      shownFeed,
      feedFilter,
      setFeedFilter,
      hidden,
      hiddenWords,
      setHiddenWords: (list) => updateSettings('hiddenWords', list),
      hiddenPosts,
      setPostHidden,
      savedPosts,
      setPostSaved,
      setSavedPosts: (list) => updateSettings('savedPosts', list),
      setHiddenPosts: (list) => updateSettings('hiddenPosts', list),
      blockedTopics,
      setTopicBlocked,
      setBlockedTopics: (list) => updateSettings('blockedTopics', list),
      picturesInPosts,
      setPicturesInPosts: (mode) => updateSettings('picturesInPosts', mode),
      communityModeration: settings?.communityModeration === true,
      setCommunityModeration: (on) =>
        updateSettings('communityModeration', on === true),
      activity,
      unread,
      offersTo,
      highlightAfter,
      markSeen,
      notifyKinds,
      setNotifyKinds: (kinds) =>
        updateSettings(
          'notifyOff',
          Object.values(NotifyKind).filter((kind) => !kinds.includes(kind))
        ),
      scanOff,
      setScanOff: (off) => updateSettings('scanOff', off),
      ready,
      targets,
      sending,
      setPageOpen,
      setInboxOpen,
      ...chats,
      sendMessage,
      likeMessage,
      saveGroup,
      sendGroupMessage,
      sendGroupNotice,
      acceptChat,
    }),
    [
      acceptChat,
      saveGroup,
      sendGroupMessage,
      sendGroupNotice,
      activity,
      blockedTopics,
      cache,
      chats,
      epoch,
      error,
      feed,
      feedFilter,
      followedTopics,
      head,
      hidden,
      hiddenPosts,
      hiddenWords,
      highlightAfter,
      markSeen,
      me,
      missingMethod,
      moderation,
      scannedFeed,
      names,
      nameParts,
      notifyKinds,
      offersTo,
      offline,
      peers,
      people,
      picturesInPosts,
      profiles,
      ready,
      scanOff,
      sendMessage,
      likeMessage,
      sending,
      settings?.communityModeration,
      moveContactNames,
      setPeople,
      setPerson,
      setPostHidden,
      savedPosts,
      setPostSaved,
      setTopicBlocked,
      setTopicFollowed,
      shownFeed,
      syncing,
      targets,
      unread,
      updateSettings,
      validation,
    ]
  )

  // The count on the app's icons while its window is closed to the tray (main/app-badge.js).
  const newsCount = socialNewsCount(value)
  React.useEffect(() => {
    global.ipcRenderer?.send('app-badge', newsCount)
  }, [newsCount])

  return (
    <ModerationContext.Provider value={moderationContext}>
      <SocialContext.Provider value={value}>{children}</SocialContext.Provider>
    </ModerationContext.Provider>
  )
}
