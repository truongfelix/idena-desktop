/* global BigInt */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {LIKE, SocialCall} from './contract'
import {encodePrivateMessage, encodePublicMessage} from './message-format'
import {ownPublicKey} from './own-key'
import {
  MAX_GROUP_MEMBERS,
  MAX_GROUP_NAME,
  encryptGroupPart,
  groupKeyPlain,
  groupMessageHash,
  groupMessagePlain,
  groupNoticePlain,
  newGroupId,
  newGroupKey,
} from './groups'
import {MESSAGE_AMOUNT, sendMessageArgument} from './messages'
import {topicChannel, typedTopic} from './topics'
import {socialRpc, socialRpcSettled} from './node'
import {
  callbackGas,
  keepStateGas,
  readProfiles,
  withAmount,
  withCallbackGas,
} from './profiles'
import {memberExtraFor} from './vouching'
import {withSizedCallbacks} from './moderation-calls'
import {mediaWhat} from './media-type'
import {useSavedDraft} from './draft-storage'
import {
  IMAGE_TYPE,
  prepareFile,
  estimateCall,
  prepareCall,
  prepareDraft as prepareDraftCall,
  sendPrepared,
  toWei,
  fromWei,
  waitForBlock,
} from './posting'

/** How long a status stays: a refusal 2 minutes, "in a block" 30 seconds; the others until the next. */
const REFUSED_MS = 120 * 1000
const MINED_MS = 30 * 1000

/** What the editor writes: a post, a reply to a post, or a comment in a reply's discussion. */
export const DraftKind = {Post: 'post', Reply: 'reply', Comment: 'comment'}

/** The kind of draft that answers a target (PostTarget): a reply to a post, a comment otherwise. */
export function draftKindOf(target) {
  if (!target.level) return DraftKind.Post
  return target.level === 'post' ? DraftKind.Reply : DraftKind.Comment
}

/**
 * The target of the editor's draft: a new post goes in the topic typed (`topic`, blank for none). Throws when what
 * is typed is not a topic name.
 */
export function draftTarget(target, topic) {
  if (target.level || String(topic ?? '').trim() === '') return target
  const name = typedTopic(topic)
  if (name === null)
    throw new Error(
      `"${String(
        topic
      ).trim()}" is not a topic name (a-z, 0-9 and _, 3 to 21 characters)`
    )
  return {...target, channel: topicChannel(name)}
}

const recipientCount = (recipients) => Math.max(recipients.length, 1)

/**
 * The sent actions still waiting once the feed shows the blocks through `scannedThrough`: those not in a block yet
 * (`height` null) or in a later block, as the phone's SentList.
 */
export const stillWaiting = (waiting, scannedThrough) =>
  waiting.filter(({height}) => height === null || height > scannedThrough)

/**
 * Which action a profile call is, to tell the same one sent twice: its contract, method and argument, without the
 * callback gas the second dry run sizes (`_gas`, `_keepGas`), as the phone's.
 */
export const actionKey = ({contract = '', method, argument}) =>
  `${String(contract).toLowerCase()}:${method}:${String(argument ?? '')
    .replace(/,"_gas":\d+/, '')
    .replace(/,"_keepGas":\d+/, '')
    .replace(/,"_gasLimit":\d+/, '')}`

/**
 * What the editor gets back when a draft it sent (`sent`: {text, media, textOnIpfs, selfHosted}) is dropped by the
 * node or refused by the contract: the draft, if the editor holds no text and no media (`editor`: {text, media});
 * null when it holds something, which stays. The editor does not open: as after Cancel, the next draft starts from it.
 */
export const draftToPutBack = (sent, editor) =>
  sent && editor.text.trim() === '' && editor.media.length === 0 ? sent : null

/**
 * Writing to idena.social, as the phone app does (SocialModel): the editor's draft, the confirmation with the fees,
 * then the node signs and sends, and the app waits for the block and reads it. One action at a time (`busy`);
 * what was sent stays `waiting` until the feed shows its block, so a like is not sent twice and its pill stays off.
 * `readNewBlocks` asks the scan for the new blocks; the feed shows the blocks through `scannedThrough`.
 */
/** The kinds of action written to the profiles contract (prepareProfile). */
const PROFILE_KINDS = new Set([
  'name',
  'dropName',
  'profile',
  'trust',
  'untrust',
  'challenge',
  'vouch',
  'acceptVouch',
  'declineOffer',
  'cancelOffer',
  'endVouch',
  // Not the profiles contract, but a profile's list (its invitees) changes with it.
  'killInvitee',
])

/**
 * The key of a moderation call among the actions waiting: its method and its target (the address, the post, or the
 * posts), not its reason or gas: a second ban of the same account waits for the first, whatever its reason.
 */
export function moderationKey({contract = '', method, argument}) {
  let arg = {}
  try {
    arg = JSON.parse(argument || '{}')
  } catch {
    arg = {}
  }
  const target =
    arg.address ||
    arg.hash ||
    (Array.isArray(arg.hashes) ? [...arg.hashes].sort().join(',') : '')
  return `${String(contract).toLowerCase()}:${method}:${String(
    target
  ).toLowerCase()}`
}

/**
 * The kinds of action written to the moderation contract (prepareModeration, moderation-calls.js): one at a time per
 * target, and the contract read again once one is in a block.
 */
export const MODERATION_KINDS = new Set([
  'report',
  'reportPost',
  'ban',
  'unban',
  'hidePost',
  'hidePosts',
  'restorePost',
  'modVouch',
  'withdrawVouch',
  'revokeVouches',
])

/** A KillInviteeTx: it ends an invitation not yet validated (the invitee still Invite or Candidate). */
const KILL_INVITEE_TX = 10

/**
 * Terminating the invitation of `invitee`, prepared as the other actions (its fee from the node's dry run, twice as
 * the most it may cost): the transaction, and its key among the actions waiting (actionKey).
 */
export async function prepareKillInvitee(call, invitee) {
  const from = await call('dna_getCoinbaseAddr')
  const to = String(invitee).toLowerCase()
  const estimate = await call('bcn_estimateTx', [
    {type: KILL_INVITEE_TX, from, to},
  ])
  const fee = toWei(estimate?.txFee)
  const maxFee = fee * BigInt(2)
  return {
    from,
    tx: {type: KILL_INVITEE_TX, from, to, maxFee: fromWei(maxFee, 6, true)},
    socialCall: {contract: '', method: 'killInvitee', argument: to},
    fee: {fee, maxFee},
    files: [],
  }
}

/** The profile calls a vouched member pays for with an extra amount, burned (payIfVouched in the contract). */
const MEMBER_PAYS = new Set(['name', 'profile', 'trust', 'challenge'])

export function useSocialSending({
  ready,
  readNewBlocks,
  scannedThrough,
  onProfileChange,
  onModerationChange,
}) {
  const {t} = useTranslation()
  const [busy, setBusy] = React.useState(false)
  const [status, setStatus] = React.useState(null)
  const [confirm, setConfirm] = React.useState(null)
  const [draft, setDraft] = React.useState(null)
  const [draftText, setDraftText] = React.useState('')
  // The draft's media in order (B-311: at most MAX_POST_MEDIA), each as pickMedia makes it.
  const [draftMedia, setDraftMedia] = React.useState([])
  // B-311: the draft's files hosted by this node alone, without the storage fee; off (the network keeps them) by default.
  const [selfHosted, setSelfHosted] = React.useState(false)
  const [textOnIpfs, setTextOnIpfs] = React.useState(false)
  const [draftTopic, setDraftTopic] = React.useState('')
  const [waiting, setWaiting] = React.useState([])
  // The profile calls the node accepted, until their block (or a refusal, or the node dropping them): the same
  // action is not sent again meanwhile (the contract would refuse it in the block, its fee lost).
  const [inFlight, setInFlight] = React.useState([])
  // Counts the private messages sent: the conversation's box empties then.
  const [messagesSent, setMessagesSent] = React.useState(0)
  const storedRef = React.useRef(new Set())
  // The drafts sent from the editor, by transaction hash, until their block; what the editor holds now.
  const sentDraftsRef = React.useRef(new Map())
  const editorRef = React.useRef({text: '', media: []})
  React.useEffect(() => {
    editorRef.current = {text: draftText, media: draftMedia}
  }, [draftText, draftMedia])
  // Puts the draft `back` in the editor (draftToPutBack).
  const fillEditor = (back) => {
    setDraftText(back.text)
    setDraftMedia(back.media)
    setTextOnIpfs(back.textOnIpfs)
    setSelfHosted(Boolean(back.selfHosted))
    setDraftTopic(back.topic ?? '')
    editorRef.current = {text: back.text, media: back.media}
  }
  const emptyEditor = (topic = '') =>
    fillEditor({text: '', media: [], textOnIpfs: false, topic})
  useSavedDraft(
    {
      text: draftText,
      topic: draftTopic,
      textOnIpfs,
      selfHosted,
      media: draftMedia,
    },
    (saved) => {
      const back = draftToPutBack(saved, editorRef.current)
      if (back) fillEditor(back)
    }
  )
  const aliveRef = React.useRef(true)
  React.useEffect(
    () => () => {
      aliveRef.current = false
    },
    []
  )

  const whatOf = React.useMemo(
    () => ({
      post: t('Post'),
      reply: t('Reply'),
      comment: t('Comment'),
      like: t('Like'),
      unlike: t('Unlike'),
      deletePost: t('Delete the post'),
      tip: t('Tip'),
      message: t('Message'),
      messageLike: t('Like'),
      groupKey: t('Group change'),
      groupNotice: t('Removal notice'),
      name: t('Name'),
      dropName: t('Drop the name'),
      profile: t('Profile'),
      trust: t('Trust'),
      untrust: t('Take your Trust back'),
      challenge: t('Challenge'),
      vouch: t('Vouch'),
      acceptVouch: t('Accept the vouch'),
      declineOffer: t('Decline the offer'),
      cancelOffer: t('Withdraw the offer'),
      endVouch: t('End the vouch'),
      killInvitee: t('Terminate the invitation'),
      report: t('Report'),
      reportPost: t('Report'),
      ban: t('Ban'),
      unban: t('Unban'),
      hidePost: t('Hide the post'),
      hidePosts: t('Hide the posts'),
      restorePost: t('Restore the post'),
      modVouch: t('Vouch as moderator'),
      withdrawVouch: t('Withdraw the vouch'),
      revokeVouches: t('Revoke moderator status'),
    }),
    [t]
  )

  const show = React.useCallback((text, {error = false, ms = null} = {}) => {
    const next = {text, error, id: Math.random()}
    setStatus(next)
    if (ms)
      setTimeout(
        () =>
          setStatus((current) => (current?.id === next.id ? null : current)),
        ms
      )
  }, [])

  const refused = React.useCallback(
    (kind, error) =>
      show(
        t('{{what}}: the node refused: {{message}}', {
          what: whatOf[kind],
          message: error?.message || String(error),
          nsSeparator: '|',
        }),
        {error: true, ms: REFUSED_MS}
      ),
    [show, t, whatOf]
  )

  // What the feed shows is no longer waiting.
  React.useEffect(() => {
    if (stillWaiting(waiting, scannedThrough).length < waiting.length)
      setWaiting((current) => stillWaiting(current, scannedThrough))
  }, [scannedThrough, waiting])

  const prepare = async (kind, make, extra = {}) => {
    setBusy(true)
    setStatus(null)
    try {
      const pending = await make()
      setConfirm({...pending, kind, ...extra})
    } catch (error) {
      refused(kind, error)
    } finally {
      setBusy(false)
    }
  }

  const prepareLike = (postId) =>
    prepare('like', () => prepareCall(socialRpc, SocialCall.like(postId)), {
      likeOf: postId,
    })

  const prepareUnlike = (postId) =>
    prepare('unlike', () => prepareCall(socialRpc, SocialCall.unlike(postId)), {
      unlikeOf: postId,
    })

  /** Deleting one's own post (contract v7): it leaves the website and the apps, its copies stay on chain. */
  const prepareDelete = (postId) =>
    prepare(
      'deletePost',
      () => prepareCall(socialRpc, SocialCall.deletePost(postId)),
      {
        detail: t(
          'The post leaves Idena Social for everyone. Copies stay on the chain: anyone can still read it there.',
          {nsSeparator: '|'}
        ),
      }
    )

  const prepareTip = (postId, amount, name) =>
    prepare(
      'tip',
      () => prepareCall(socialRpc, SocialCall.tip(postId, amount)),
      {
        detail: t('Tip {{amount}} iDNA to {{name}} for this post', {
          amount,
          name,
        }),
      }
    )

  /**
   * A message `text` to `recipients` (lowercase, the account left out) in the website's format (message-format.js):
   * `kind` 'private' (recipients hidden), 'clear' (recipients shown) or 'public'; the two private kinds need the
   * recipients' public `keys` in the same order (findPublicKey). Sent with no coins (sendMessage, sendPublicMessage).
   * `replyTo`: the id of the message it answers (the website's replyToMessageId); `onSent` runs once the node took it.
   */
  const prepareMessage = (
    recipients,
    keys,
    text,
    kind = 'private',
    {replyTo = null, onSent = null, isLike = false} = {}
  ) =>
    prepare(
      isLike ? 'messageLike' : 'message',
      async () => {
        const from = String(
          await socialRpc('dna_getCoinbaseAddr')
        ).toLowerCase()
        let others = recipients.filter((address) => address !== from)
        if (others.length === 0) others = [from]
        const body = {
          text,
          ...(replyTo === null ? {} : {replyToMessageId: String(replyTo)}),
        }
        let content
        if (kind === 'public') {
          // Not encrypted: the addresses alone.
          content = encodePublicMessage([from, ...others], body)
        } else {
          if (keys.length !== others.length)
            throw new Error(
              'no public key for every person of the conversation'
            )
          // The account's own entry comes first, wrapped for its own key, so that it reads what it sent.
          const ownKey = await ownPublicKey(from, socialRpc)
          if (!ownKey) throw new Error('the node did not give the account key')
          content = await encodePrivateMessage(
            kind,
            [
              {address: from, pubkey: ownKey},
              ...others.map((address, i) => ({address, pubkey: keys[i]})),
            ],
            body
          )
        }
        const socialCall = SocialCall.message(content, kind === 'public')
        const fee = await estimateCall(socialRpc, from, socialCall)
        return {from, socialCall, fee, files: []}
      },
      {
        onSent,
        privacy: kind,
        ...(isLike
          ? {
              messageLikeOf: String(replyTo),
              detail: t(
                'The like goes to the conversation as a message, with its fee, and cannot be taken back.'
              ),
            }
          : {
              title:
                kind === 'public' ? t('Public message on Idena Social') : null,
              detail:
                kind === 'public'
                  ? t('A public message to {{count}} people', {
                      count: recipientCount(recipients),
                    })
                  : t('A private message to {{count}} people', {
                      count: recipientCount(recipients),
                    }),
            }),
      }
    )

  /**
   * A like of the conversation's message `messageId`, as the website sends one: a message of the same `kind` to the same
   * `recipients`, the heart alone answering it.
   */
  const prepareMessageLike = (recipients, keys, messageId, kind) =>
    prepareMessage(recipients, keys, LIKE, kind, {
      replyTo: messageId,
      isLike: true,
    })

  /**
   * A group's key message (groups.js): the group of `group` (its last key; a new group when null) named `name`, its
   * `members` besides the account (lowercase) with their public `keys` in the same order, and a new key; with the
   * same name and members, only the key is new. The account is its admin. Encrypted by the node for the account and
   * each member (social_encrypt), its hash the first part's.
   */
  const prepareGroupKey = (group, name, members, keys, encrypt) =>
    prepare(
      'groupKey',
      async () => {
        const from = String(
          await socialRpc('dna_getCoinbaseAddr')
        ).toLowerCase()
        const others = [...new Set(members)].filter((m) => m !== from)
        if (others.length === 0 || others.length > MAX_GROUP_MEMBERS)
          throw new Error(
            t('a group holds 1 to {{count}} people besides you', {
              count: MAX_GROUP_MEMBERS,
            })
          )
        if (keys.length !== others.length)
          throw new Error('no public key for every member of the group')
        if (group && group.admin !== from)
          throw new Error(
            t('only the person who created the group can change it')
          )
        const plain = groupKeyPlain(
          from,
          group?.group ?? newGroupId(),
          (group?.keyId ?? -1) + 1,
          newGroupKey(),
          name.trim().slice(0, MAX_GROUP_NAME),
          [from, ...others]
        )
        const parts = await encrypt(keys, plain)
        if (!Array.isArray(parts) || parts.length !== others.length + 1)
          throw new Error(
            `the node encrypted ${parts?.length} parts for ${
              others.length + 1
            } members`
          )
        const socialCall = {
          method: 'sendMessage',
          argument: sendMessageArgument(parts, groupMessageHash(parts)),
          amount: MESSAGE_AMOUNT,
        }
        const fee = await estimateCall(socialRpc, from, socialCall)
        return {from, socialCall, fee, files: []}
      },
      {
        detail: t("The group's key for {{count}} people and you", {
          count: members.length,
        }),
        privacy: 'group',
      }
    )

  /** A message `text` to the group of `key` (its last key), titled `title` here: one part, sealed with its key. */
  const prepareGroupMessage = (key, text, title) =>
    prepare(
      'message',
      async () => {
        const from = String(
          await socialRpc('dna_getCoinbaseAddr')
        ).toLowerCase()
        const parts = [
          await encryptGroupPart(
            groupMessagePlain(key.admin, key.group, key.keyId, text),
            key.key
          ),
        ]
        const socialCall = {
          method: 'sendMessage',
          argument: sendMessageArgument(parts, groupMessageHash(parts)),
          amount: MESSAGE_AMOUNT,
        }
        const fee = await estimateCall(socialRpc, from, socialCall)
        return {from, socialCall, fee, files: []}
      },
      {
        title: t('Message to a group'),
        detail: t('A message to the group “{{name}}”', {name: title}),
        privacy: 'group',
      }
    )

  /**
   * The removal notice of a change of the group of `key` (the key before the change) that removed `removed`: one part
   * sealed with that key, which the people removed hold.
   */
  const prepareGroupNotice = (key, removed, title) =>
    prepare(
      'groupNotice',
      async () => {
        const from = String(
          await socialRpc('dna_getCoinbaseAddr')
        ).toLowerCase()
        const parts = [
          await encryptGroupPart(
            groupNoticePlain(key.admin, key.group, key.keyId, removed),
            key.key
          ),
        ]
        const socialCall = {
          method: 'sendMessage',
          argument: sendMessageArgument(parts, groupMessageHash(parts)),
          amount: MESSAGE_AMOUNT,
        }
        const fee = await estimateCall(socialRpc, from, socialCall)
        return {from, socialCall, fee, files: []}
      },
      {
        detail: t(
          'Tells the people removed from “{{name}}” that they were: they do not get the new key, so nothing else would',
          {name: title, nsSeparator: '|'}
        ),
        privacy: 'group',
      }
    )

  /**
   * A call to the profiles contract (`kind`: name, dropName, profile, trust, untrust): `makeCall(picture)` gives it,
   * with the "ipfs://" reference of `image` (bytes) once its CID is known; the image is stored on IPFS first, with
   * its own fee, as a post's.
   */
  const prepareProfile = (kind, makeCall, {detail = null, image = null} = {}) =>
    prepare(
      kind,
      async () => {
        const from = await socialRpc('dna_getCoinbaseAddr')
        const files = image
          ? [
              await prepareFile(
                socialRpc,
                from,
                'image',
                image,
                storedRef.current
              ),
            ]
          : []
        let profileCall = makeCall(files[0] ? `ipfs://${files[0].cid}` : null)
        // A vouched member adds about one more call's fee, burned by the contract.
        let extra = null
        if (MEMBER_PAYS.has(kind)) {
          const mine = (await readProfiles(socialRpcSettled, [from]))[
            String(from).toLowerCase()
          ]
          extra = await memberExtraFor(socialRpc, socialRpcSettled, mine)
          if (extra) profileCall = withAmount(profileCall, extra.amount)
        }
        let estimate = await estimateCall(socialRpc, from, profileCall)
        // A second dry run with the callback's gas sized from the first: the max fee then reserves less.
        const gas = callbackGas(estimate.receipt)
        const keepGas = keepStateGas(estimate.receipt)
        if (gas !== null || keepGas !== null) {
          profileCall = withCallbackGas(profileCall, gas, keepGas)
          estimate = await estimateCall(socialRpc, from, profileCall)
        }
        const {fee, maxFee} = estimate
        return {
          from,
          socialCall: profileCall,
          fee: {fee, maxFee},
          files,
          memberExtra: extra,
        }
      },
      {detail}
    )

  const prepareDraft = () =>
    prepare(
      draft.kind,
      () =>
        prepareDraftCall(
          socialRpc,
          {
            text: draftText,
            textOnIpfs,
            media: draftMedia.map((item) => ({
              bytes: item.bytes,
              type: item.type || IMAGE_TYPE,
              what: mediaWhat(item.type),
              cover: item.withCover === false ? null : item.cover,
            })),
            selfHosted,
            target: draftTarget(draft.target, draftTopic),
          },
          storedRef.current
        ),
      {
        sentDraft: {
          text: draftText,
          media: draftMedia,
          textOnIpfs,
          selfHosted,
          topic: draft.target.level ? '' : draftTopic,
        },
      }
    )

  const watch = async (kind, hash) => {
    const outcome = await waitForBlock(socialRpc, hash, {
      pause: (ms) =>
        new Promise((resolve) => {
          setTimeout(resolve, ms)
        }),
      isStopped: () => !aliveRef.current,
    })
    if (outcome.result === 'stopped') return
    setInFlight((current) => current.filter((item) => item.hash !== hash))
    const what = whatOf[kind]
    const sentDraft = sentDraftsRef.current.get(hash) ?? null
    sentDraftsRef.current.delete(hash)
    const failed = outcome.result === 'dropped' || Boolean(outcome.error)
    let draftNote = null
    if (failed) {
      setWaiting((current) => current.filter((item) => item.hash !== hash))
      const back = draftToPutBack(sentDraft, editorRef.current)
      if (back) {
        fillEditor(back)
        draftNote = t('The draft is back in the editor.')
      } else if (sentDraft)
        draftNote = t(
          'The editor holds another draft, so this one was not put back.'
        )
    }
    if (outcome.result === 'dropped')
      show(
        `${t('{{what}} was not sent: the node no longer has it.', {
          what,
          nsSeparator: '|',
        })} ${draftNote ?? t('Try again.')}`,
        {error: true}
      )
    else if (outcome.error)
      show(
        [
          t(
            '{{what}} is in a block, but the contract refused it ({{message}}): the fee is paid, nothing is posted.',
            {what, message: outcome.error, nsSeparator: '|'}
          ),
          draftNote,
        ]
          .filter(Boolean)
          .join(' '),
        {error: true}
      )
    else {
      setWaiting((current) =>
        current.map((item) =>
          item.hash === hash ? {...item, height: outcome.height} : item
        )
      )
      show(t('{{what}} is in a block.', {what}), {ms: MINED_MS})
      if (PROFILE_KINDS.has(kind)) onProfileChange?.()
      else if (MODERATION_KINDS.has(kind)) onModerationChange?.()
      else readNewBlocks()
    }
  }

  const send = async () => {
    const pending = confirm
    setConfirm(null)
    if (!pending) return
    const what = whatOf[pending.kind]
    let key = null
    if (MODERATION_KINDS.has(pending.kind))
      key = moderationKey(pending.socialCall)
    else if (PROFILE_KINDS.has(pending.kind))
      key = actionKey(pending.socialCall)
    if (key !== null && inFlight.some((item) => item.key === key)) {
      refused(pending.kind, new Error(t('it already waits for its block')))
      return
    }
    setBusy(true)
    let hash
    try {
      hash = pending.tx
        ? await socialRpc('dna_sendTransaction', [pending.tx])
        : await sendPrepared(socialRpc, pending, {
            onFile: (file) =>
              show(
                {
                  text: t('{{what}}: storing the text on IPFS…', {
                    what,
                    nsSeparator: '|',
                  }),
                  video: t('{{what}}: storing the video on IPFS…', {
                    what,
                    nsSeparator: '|',
                  }),
                  sound: t('{{what}}: storing the sound on IPFS…', {
                    what,
                    nsSeparator: '|',
                  }),
                }[file] ||
                  t('{{what}}: storing the image on IPFS…', {
                    what,
                    nsSeparator: '|',
                  })
              ),
            onStored: (cid) => storedRef.current.add(cid),
          })
    } catch (error) {
      refused(pending.kind, error)
      return
    } finally {
      setBusy(false)
    }
    if (pending.kind === 'message' || pending.kind === 'groupKey')
      setMessagesSent((n) => n + 1)
    pending.onSent?.()
    if (pending.sentDraft) {
      sentDraftsRef.current.set(hash, pending.sentDraft)
      setDraft(null)
      emptyEditor()
    }
    if (key !== null)
      setInFlight((current) => [...current, {key, kind: pending.kind, hash}])
    setWaiting((current) => [
      ...current,
      {
        hash,
        kind: pending.kind,
        likeOf: pending.likeOf ?? null,
        unlikeOf: pending.unlikeOf ?? null,
        messageLikeOf: pending.messageLikeOf ?? null,
        height: null,
      },
    ])
    show(
      t('{{what}} sent, waiting for a block ({{hash}}…)', {
        what,
        hash: String(hash).slice(0, 10),
      })
    )
    watch(pending.kind, hash)
  }

  /**
   * A call to the moderation contract (`kind`: one of MODERATION_KINDS, `call` from ModerationCall), its fee from the
   * node's dry run: a refusal there (the contract's reason) is shown and nothing is sent. A second dry run sizes the
   * callbacks' gas, so the max fee reserves less.
   */
  const prepareModeration = (kind, call, {detail = null} = {}) =>
    prepare(
      kind,
      async () => {
        const from = await socialRpc('dna_getCoinbaseAddr')
        // estimateCall's words for a refusal without a reason are about a post.
        const estimate = (moderationCall) =>
          estimateCall(socialRpc, from, moderationCall).catch((error) => {
            if (/refused the post/.test(error?.message))
              throw new Error(t('the contract refused it'))
            throw error
          })
        let dryRun = await estimate(call)
        const sized = withSizedCallbacks(call, dryRun.receipt)
        if (sized !== call) dryRun = await estimate(sized)
        const {fee, maxFee} = dryRun
        return {from, socialCall: sized, fee: {fee, maxFee}, files: []}
      },
      {detail}
    )

  /** Terminating the invitation of `invitee` (an Invite or a Candidate), its fee shown first under `title`. */
  const prepareTerminate = (invitee, {title, detail}) =>
    prepare('killInvitee', () => prepareKillInvitee(socialRpc, invitee), {
      title,
      detail,
    })

  const pendingLikes = React.useMemo(
    () =>
      new Set(
        waiting.filter(({likeOf}) => likeOf !== null).map(({likeOf}) => likeOf)
      ),
    [waiting]
  )
  // As pendingLikes: an unlike on its way is not paid for twice.
  const pendingUnlikes = React.useMemo(
    () =>
      new Set(
        waiting
          .filter(({unlikeOf}) => unlikeOf !== null)
          .map(({unlikeOf}) => unlikeOf)
      ),
    [waiting]
  )

  // The messages with a like on its way.
  const pendingMessageLikes = React.useMemo(
    () => new Set(waiting.map((item) => item.messageLikeOf).filter(Boolean)),
    [waiting]
  )

  const isInFlight = (call) =>
    inFlight.some(
      (item) => item.key === actionKey(call) || item.key === moderationKey(call)
    )

  return {
    canAct: ready && !busy,
    busy,
    // The profile calls waiting for their block ({key, kind, hash}), each with what it is.
    inFlight: inFlight.map((item) => ({...item, what: whatOf[item.kind]})),
    isInFlight,
    kindInFlight: (...kinds) =>
      inFlight.some((item) => kinds.includes(item.kind)),
    status,
    confirm,
    cancelConfirm: () => setConfirm(null),
    send,
    prepareLike,
    prepareUnlike,
    prepareDelete,
    prepareTip,
    prepareMessage,
    prepareMessageLike,
    prepareGroupKey,
    prepareGroupMessage,
    prepareGroupNotice,
    prepareProfile,
    prepareModeration,
    prepareTerminate,
    messagesSent,
    pendingLikes,
    pendingUnlikes,
    pendingMessageLikes,
    draft,
    // A new post opened from a topic's page starts in that topic.
    startDraft: (target, answered = null, topic = null) => {
      if (topic !== null) setDraftTopic(topic)
      setDraft({kind: draftKindOf(target), target, answered, topic})
    },
    // Empties the open editor; a post opened from a topic's page stays in it.
    discardDraft: () => emptyEditor(draft?.topic ?? ''),
    cancelDraft: () => setDraft(null),
    draftText,
    setDraftText,
    draftMedia,
    setDraftMedia,
    selfHosted,
    setSelfHosted,
    textOnIpfs,
    setTextOnIpfs,
    draftTopic,
    setDraftTopic,
    prepareDraft,
  }
}
