import {conversationNote} from './messages'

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
