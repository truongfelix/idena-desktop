/**
 * A test network's copy of the contract, given when the app starts: IDENA_SOCIAL_CONTRACT=<address>@<first block>.
 * The app reads and writes mainnet's otherwise.
 */
const testContract = /^(0x[0-9a-fA-F]{40})@([0-9]{1,12})$/.exec(
  global.env?.IDENA_SOCIAL_CONTRACT || ''
)

/** Whether the app reads a test network's contract (which has no older versions). */
export const isTestContract = Boolean(testContract)

/**
 * The idena.social contract (v7, the one idena.social-ui v17 brought: idena.social 6a03e92, its deployed code equal to
 * a release build of it) and the block where its posts start.
 */
export const SOCIAL_CONTRACT = testContract
  ? testContract[1]
  : '0x4f6b6EcC66d23Ae91ff8074A56E840E9623e5CE6'
export const SOCIAL_FIRST_BLOCK = testContract
  ? Number(testContract[2])
  : 11692747

/**
 * The contract before it (website v12), read only since v7 came, and its first block. A test network may give its
 * copy too (IDENA_SOCIAL_V12_CONTRACT=<address>@<first block>), to try the switch.
 */
const testV12 = /^(0x[0-9a-fA-F]{40})@([0-9]{1,12})$/.exec(
  global.env?.IDENA_SOCIAL_V12_CONTRACT || ''
)
export const V12_CONTRACT = testV12
  ? testV12[1]
  : '0x840e092e31e9656fF15E541505039ed77585338E'
export const V12_FIRST_BLOCK = testV12 ? Number(testV12[2]) : 10929805
export const hasTestV12 = Boolean(testV12)

/** A reply made of this text only is a like of the post it replies to. */
export const LIKE = '❤️'

/** Inline media larger than this (base64 characters, about 1 MB) is not kept in the scan. */
export const MAX_INLINE_MEDIA = 1400000

/** What goes with a post: nothing (contract v7 keeps what is sent with anything but a tip, as the website, Q-70). */
export const POST_AMOUNT = '0'

/** The channel prefix of a topic. */
export const TOPIC_PREFIX = 'r/'

/** A topic's name: lower case letters, digits and "_", 3 to 21 characters. */
export const TOPIC_NAME = /^[a-z0-9_]{3,21}$/

/** The topic of a post in `channel`, or null when the channel is not a topic's. */
export function topicOf(channel) {
  const value = String(channel ?? '')
  if (!value.startsWith(TOPIC_PREFIX)) return null
  const name = value.slice(TOPIC_PREFIX.length)
  return TOPIC_NAME.test(name) ? name : null
}

/** The channel of the posts in topic `name`. */
export const topicChannel = (name) => `${TOPIC_PREFIX}${name}`

/**
 * What a post, reply, comment or like answers: the fields of its makePost argument, and the level of what it
 * answers. A reply answers a post; a comment answers a reply, or a comment under it, in the reply's channel.
 */
export const PostTarget = {
  newPost: () => ({level: null, replyTo: null, channel: null}),
  onPost: (postId) => ({level: 'post', replyTo: postId, channel: null}),
  onReply: (replyId) => ({
    level: 'reply',
    replyTo: replyId,
    channel: `discuss:${replyId}`,
  }),
  onComment: (replyId, commentId) => ({
    level: 'comment',
    replyTo: commentId,
    channel: `discuss:${replyId}`,
  }),
}

/** The most media a post holds (B-311): pictures, videos and sounds mixed. */
export const MAX_POST_MEDIA = 5

/** A media type without its parameters ("video/webm;codecs=vp8,opus" is "video/webm"). */
export const baseMediaType = (type) =>
  String(type ?? '')
    .split(';')[0]
    .trim()

/**
 * The argument of a makePost call, with idena.social's keys in its order: the message, what it answers (a post id
 * as text), the channel of a comment, and its media ([{media: "ipfs://<cid>", mediaType}], at most MAX_POST_MEDIA),
 * in order. A video's `cover` (an ipfs:// address: a still of it for the lists) goes in "mediaCover", one per media, ''
 * for none: our apps' own key, which the contract and the website do not read. Absent keys are left out. The contract's event joins each list with commas, so no item holds one.
 */
export function makePostArgument(
  message,
  {replyTo = null, channel = null, media = []} = {}
) {
  const arg = {message}
  if (replyTo !== null) arg.replyToPostId = String(replyTo)
  if (channel !== null) arg.channelId = channel
  if (media.length > MAX_POST_MEDIA)
    throw new Error(`at most ${MAX_POST_MEDIA} media in a post`)
  if (media.length > 0) {
    arg.media = media.map((item) => String(item.media))
    arg.mediaType = media.map((item) => baseMediaType(item.mediaType))
    if (media.some(({cover}) => cover))
      arg.mediaCover = media.map(({cover}) => cover ?? '')
    if ([...arg.media, ...arg.mediaType].some((item) => item.includes(',')))
      throw new Error('a media or its type holds a comma')
  }
  return JSON.stringify(arg)
}

/** An iDNA amount as text ("0.25", up to 18 decimals) in base units (10^-18 iDNA) as digits, or null. */
export function idnaToUnits(text) {
  const m = /^([0-9]{1,12})(?:\.([0-9]{0,18}))?$/.exec(
    String(text ?? '').trim()
  )
  if (!m) return null
  const digits = `${m[1]}${(m[2] || '').padEnd(18, '0')}`.replace(/^0+/, '')
  return digits === '' ? null : digits
}

/** The argument of a sendTip call (contract v7): `amount` iDNA (text, decimals allowed) for post `postId`. */
export function sendTipArgument(postId, amount) {
  const tipAmount = idnaToUnits(amount)
  if (tipAmount === null) throw new Error(`not a tip: ${amount}`)
  return JSON.stringify({postId: String(postId), tipAmount})
}

/** The argument of a like or unlike (contract v7): the post id as a uint64, not JSON. */
const postIdArg = (postId) => {
  if (!/^[1-9][0-9]{0,15}$/.test(String(postId)))
    throw new Error(`not a post id: ${postId}`)
  return [{format: 'uint64', value: String(postId)}]
}

/**
 * A call of the contract: its method, its one JSON argument (or its `args`, each with its format), and the iDNA it
 * sends: a tip sends exactly the tip, everything else nothing.
 */
export const SocialCall = {
  post: (argument) => ({method: 'makePost', argument, amount: POST_AMOUNT}),
  tip: (postId, amount) => ({
    method: 'sendTip',
    argument: sendTipArgument(postId, amount),
    amount: String(amount),
  }),
  like: (postId) => ({method: 'like', args: postIdArg(postId), amount: '0'}),
  unlike: (postId) => ({
    method: 'unlike',
    args: postIdArg(postId),
    amount: '0',
  }),
  // A message's content (message-format.js) as raw bytes in the second argument, the first the website's '{}'.
  message: (content, isPublic = false) => ({
    method: isPublic ? 'sendPublicMessage' : 'sendMessage',
    args: [
      {format: 'string', value: '{}'},
      {
        format: 'hex',
        value: `0x${Array.from(content, (b) =>
          b.toString(16).padStart(2, '0')
        ).join('')}`,
      },
    ],
    amount: '0',
  }),
  deletePost: (postId) => ({
    method: 'deletePost',
    argument: JSON.stringify({postId: String(postId)}),
    amount: '0',
  }),
}
