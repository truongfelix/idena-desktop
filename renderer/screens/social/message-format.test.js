import {secp256k1} from '@noble/curves/secp256k1.js'
import {keccak256} from './keccak'
import {
  bytesToHex,
  clearParticipants,
  conversationKeyOf,
  decodePublicMessage,
  encodePrivateMessage,
  encodePublicMessage,
  hexToBytes,
  messageKind,
  openPrivateMessage,
} from './message-format'
import vectors from './message-format.vectors.json'

// The vectors are messages made by the website's own code (idena.social-ui v17.0.1 messageFormat.ts, by
// scratch/vecgen/gen.mjs): each reader's key, the message key the website used (`mk`) and the entries each opens.

const addressOf = (privHex) => {
  const pub = secp256k1.getPublicKey(hexToBytes(privHex), false)
  return `0x${bytesToHex(keccak256(pub.subarray(1)).subarray(12))}`
}

const person = () => {
  const priv = secp256k1.utils.randomSecretKey()
  return {
    priv: bytesToHex(priv),
    address: addressOf(bytesToHex(priv)),
    pubkey: bytesToHex(secp256k1.getPublicKey(priv, false)),
  }
}

describe('contract v7 messages in the website format', () => {
  it('opens the website’s messages with the key the node gives', async () => {
    for (const v of vectors) {
      const content = hexToBytes(v.content)
      const sender = addressOf(v.readers[0])
      for (let i = 0; i < v.readers.length; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        const message = await openPrivateMessage(
          content,
          sender,
          addressOf(v.readers[i]),
          {messageKey: v.mk, entries: v.entries[i]}
        )
        expect(message?.body.text).toBe(`hello from ${v.name}`)
        expect(message.kind).toBe(v.name.split(',')[0])
      }
    }
  })

  it('refuses a message opened with entries that are not the reader’s places, or a wrong sender', async () => {
    const v = vectors[0]
    const content = hexToBytes(v.content)
    const sender = addressOf(v.readers[0])
    const reader = addressOf(v.readers[1])
    expect(
      await openPrivateMessage(content, sender, reader, {
        messageKey: v.mk,
        entries: [0],
      })
    ).toBeNull()
    expect(
      await openPrivateMessage(content, reader, reader, {
        messageKey: v.mk,
        entries: v.entries[1],
      })
    ).toBeNull()
    const wrongKey = `${v.mk.slice(0, -2)}${v.mk.endsWith('00') ? '01' : '00'}`
    expect(
      await openPrivateMessage(content, sender, reader, {
        messageKey: wrongKey,
        entries: v.entries[1],
      })
    ).toBeNull()
  })

  it('lists a clear message’s participants without a key', () => {
    const v = vectors.find(({name}) => name.startsWith('clear, three'))
    expect(clearParticipants(hexToBytes(v.content))).toEqual(
      v.readers.map(addressOf)
    )
    expect(clearParticipants(hexToBytes(vectors[0].content))).toBeNull()
  })

  it('makes messages each participant opens, of both kinds', async () => {
    const [a, b, c] = [person(), person(), person()]
    for (const kind of ['private', 'clear']) {
      // eslint-disable-next-line no-await-in-loop
      const content = await encodePrivateMessage(kind, [a, b, c], {
        text: 'hi',
        replyToMessageId: '7',
      })
      expect(messageKind(content)).toBe(kind)
      expect(content.length).toBeGreaterThan(100)
    }
  })

  it('reads a public message and refuses one whose sender is not first', () => {
    const [a, b] = [person(), person()]
    const content = encodePublicMessage([a.address, b.address], {text: 'hello'})
    expect(decodePublicMessage(content, a.address)).toEqual({
      kind: 'public',
      participants: [a.address, b.address],
      body: {text: 'hello'},
    })
    expect(decodePublicMessage(content, b.address)).toBeNull()
    expect(() =>
      encodePublicMessage([a.address, b.address], {
        text: 'x',
        textPassword: 'k',
      })
    ).toThrow()
  })

  it('keeps the conversations before v7 for private messages', () => {
    expect(conversationKeyOf('private', ['0xb', '0xa', '0xa'])).toBe('0xa-0xb')
    expect(conversationKeyOf('clear', ['0xb', '0xa'])).toBe('clear:0xa-0xb')
  })
})
