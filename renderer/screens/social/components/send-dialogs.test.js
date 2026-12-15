import {detailSentence} from './send-dialogs'

jest.mock('../node', () => ({socialRpc: jest.fn()}))

describe('detailSentence', () => {
  it('ends a detail without punctuation with a period', () => {
    expect(detailSentence('Tip 1 iDNA to 0xa…b for this post')).toBe(
      'Tip 1 iDNA to 0xa…b for this post. '
    )
  })

  it('keeps a detail that ends with its own period as it is', () => {
    expect(
      detailSentence(
        'The post leaves Idena Social for everyone. Copies stay on the chain: anyone can still read it there.'
      )
    ).toBe(
      'The post leaves Idena Social for everyone. Copies stay on the chain: anyone can still read it there. '
    )
  })
})
