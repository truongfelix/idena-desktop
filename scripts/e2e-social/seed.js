// What the Social end-to-end tests find on this computer when the app opens: a scan already read, and conversations.

const fs = require('fs')
const path = require('path')
const {createCipheriv, randomBytes} = require('crypto')

const HEAD = 11900000
// The current Social contract and its first block (renderer/screens/social/contract.js).
const CONTRACT = '0x4f6b6EcC66d23Ae91ff8074A56E840E9623e5CE6'
const FIRST_BLOCK = 11692747
const V12_FIRST_BLOCK = 10929805

const media = (name) => fs.readFileSync(path.join(__dirname, 'media', name))

/** A file sealed as the website seals a private message's: 12 random bytes, then AES-GCM's output. */
function sealed(bytes) {
  const key = randomBytes(32)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  return {
    bytes: Buffer.concat([
      iv,
      cipher.update(bytes),
      cipher.final(),
      cipher.getAuthTag(),
    ]),
    password: key.toString('base64'),
  }
}

/** The saved data, by its key in the app's "social" database. `node` keeps the files. */
function socialSeed({me, alice, bob, stranger}, node) {
  const now = Math.floor(Date.now() / 1000)
  let hashes = 0
  const at = (ago) => {
    hashes += 1
    return {
      hash: `0x${hashes.toString(16).padStart(64, '0')}`,
      height: HEAD - Math.ceil(ago / 20) - 1,
      time: now - ago,
      index: 0,
    }
  }
  const wide = {media: node.addFile(media('wide.png')), mediaType: 'image/png'}
  const tall = {media: node.addFile(media('tall.png')), mediaType: 'image/png'}
  const clip = {
    media: node.addFile(media('clip.webm')),
    mediaType: 'video/webm',
    cover: node.addFile(media('cover.webp')),
  }

  const posts = []
  const post = (author, words, ago, items = [], replyTo = '') => {
    const [first, ...more] = items
    posts.push({
      ...at(ago),
      author: author.address,
      message: words,
      replyTo: String(replyTo),
      channel: '',
      hasMedia: items.length > 0,
      media: '',
      mediaType: '',
      ...first,
      ...(more.length > 0 ? {more} : {}),
      v17: true,
      id: posts.length + 1,
    })
    return posts.length
  }
  const mine = post(me, 'My first post', 9000)
  post(alice, 'Three pictures, as on idena.io/guide', 300, [wide, tall, wide])
  const video = post(bob, 'A short video', 400, [clip])
  const named = post(
    bob,
    `Thanks @me_tester for the help, and @${alice.address}`,
    500
  )
  const answer = post(alice, 'Good answer, @me_tester', 600, [], mine)
  const linking = post(bob, `See https://idena.social/post/${answer}`, 700)

  const message = (from, to, words, ago, id, more = null) => ({
    ...at(ago),
    from: from.address,
    participants: [from.address, to.address],
    text: words,
    textPassword: '',
    hasMedia: Boolean(more?.media),
    isReply: false,
    kind: 'private',
    messageId: id,
    ...more,
  })
  const secret = sealed(media('tall.png'))
  const messages = [
    message(me, alice, 'Do you have the picture?', 7200, 1),
    message(alice, me, 'Here it is', 7100, 2, {
      media: node.addFile(secret.bytes),
      mediaType: 'image/png',
      mediaPassword: secret.password,
    }),
    // The website's like of a message.
    message(alice, me, '❤️', 7050, 4, {isReply: true, replyToMessageId: '1'}),
    message(alice, me, 'Hello everyone', 7040, 5, {kind: 'public'}),
    message(stranger, me, 'Look at this', 7000, 3, {
      media: node.addFile(media('voice.webm')),
      mediaType: 'audio/webm',
    }),
  ]

  return {
    ids: {mine, video, named, answer, linking},
    files: {clip: clip.media, cover: clip.cover},
    db: {
      cacheV17: {
        contract: CONTRACT,
        version: 4,
        low: V12_FIRST_BLOCK,
        high: HEAD,
        posts,
        tips: [],
        likes: [],
        deletes: [],
        authors: {},
        authorsHeight: HEAD,
        olderAuthors: {},
        messages: [],
        messagesLow: V12_FIRST_BLOCK,
        keys: {},
        onePartLow: V12_FIRST_BLOCK,
        onePartTo: HEAD,
        onePartMessagesLow: V12_FIRST_BLOCK,
        mediaLow: V12_FIRST_BLOCK,
        mediaTo: HEAD,
        mediaPending: [],
        v12High: HEAD,
        v12AuthorsHeight: FIRST_BLOCK - 1,
      },
      [`messages-${me.address}`]: {
        tried: [],
        messages,
        seen: {},
        groupKeys: [],
        groupMessages: [],
        groupTried: [],
        sharedKeys: {},
        readBefore: now - 3 * 86400,
      },
      people: {
        version: 1,
        people: [
          {
            address: alice.address,
            name: '',
            following: true,
            message: true,
            blocked: false,
            muted: false,
          },
        ],
      },
      seenThrough: HEAD - 2500,
    },
  }
}

module.exports = {CONTRACT, HEAD, media, socialSeed}
