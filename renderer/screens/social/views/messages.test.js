import {conversationNote, isReadOnlyChat} from './messages'

jest.mock('../provider', () => ({useSocial: () => ({})}))
jest.mock('../node', () => ({socialRpc: jest.fn()}))

const t = (text) => text

describe('conversationNote', () => {
  it('says anyone can read a public conversation', () => {
    expect(conversationNote('public', t)).toMatch(/^Anyone can read/)
  })

  it('says who gets a message is public with the recipients shown', () => {
    expect(conversationNote('clear', t)).toMatch(/who gets it, when/)
  })

  it('keeps who gets a private message hidden', () => {
    expect(conversationNote('private', t)).toMatch(/who gets it is not/)
  })

  it("keeps the older groups' note", () => {
    expect(conversationNote('group', t)).toMatch(/^Only the group's members/)
  })
})

describe('isReadOnlyChat', () => {
  const me = `0x${'a'.repeat(40)}`
  const b = `0x${'b'.repeat(40)}`
  const c = `0x${'c'.repeat(40)}`

  it('lets the account write in its conversations, of every kind', () => {
    expect(isReadOnlyChat(`${me}-${b}`, me)).toBe(false)
    expect(isReadOnlyChat(`public:${b}-${c}-${me}`, me)).toBe(false)
    expect(isReadOnlyChat(`clear:${me}-${b}`, me)).toBe(false)
  })

  it("keeps other people's conversations read only", () => {
    expect(isReadOnlyChat(`public:${b}-${c}`, me)).toBe(true)
    expect(isReadOnlyChat(`${b}-${c}`, me)).toBe(true)
  })

  it('waits for the account before judging', () => {
    expect(isReadOnlyChat(`public:${b}-${c}`, '')).toBe(false)
  })
})
