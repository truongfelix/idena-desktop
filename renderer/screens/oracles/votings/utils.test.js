import {TextEncoder, TextDecoder} from 'util'

const {mapVoting, votingFact, isKnownAmount} = require('./utils')

global.TextEncoder = TextEncoder
global.TextDecoder = TextDecoder

const factHex = (value) =>
  `0x${Buffer.from(
    typeof value === 'string' ? value : JSON.stringify(value)
  ).toString('hex')}`

describe('votingFact', () => {
  it('reads the fields the app writes', () => {
    const fact = {
      title: 'Title',
      desc: 'Desc',
      options: [
        {id: 0, value: 'yes'},
        {id: 1, value: 'no'},
      ],
      adCid: 'bafy',
    }
    expect(votingFact(factHex(fact))).toEqual(fact)
  })

  it('leaves out text fields of other types', () => {
    expect(
      votingFact(
        factHex({
          title: {text: 'object'},
          desc: ['array'],
          options: 'not a list',
          adCid: 5,
        })
      )
    ).toEqual({title: '', desc: '', options: []})
  })

  it('keeps only options with a text and an id', () => {
    expect(
      votingFact(
        factHex({
          options: [
            {id: 0, value: 'yes'},
            null,
            'no',
            {id: 2, value: {text: 'object'}},
            {value: 'no id'},
            {id: '3', value: 'text id'},
          ],
        })
      ).options
    ).toEqual([
      {id: 0, value: 'yes'},
      {id: '3', value: 'text id'},
    ])
  })

  it('gives an untitled voting for facts that are not an object', () => {
    for (const fact of [
      factHex('null'),
      factHex('[1, 2]'),
      factHex('"text"'),
      factHex('{broken'),
      '0x',
      null,
      undefined,
    ]) {
      expect(votingFact(fact)).toEqual({title: '', desc: '', options: []})
    }
  })
})

describe('mapVoting', () => {
  it('keeps what the node reports when the fact names the same fields', () => {
    const voting = mapVoting({
      contractAddress: '0xbb',
      author: '0x01',
      state: 'Open',
      fact: factHex({
        title: 'Title',
        id: '0xaa',
        contractHash: '0xaa',
        status: 'Archived',
        issuer: '0x02',
        rewardsFund: 1000,
      }),
    })
    expect(voting).toMatchObject({
      id: '0xbb',
      contractHash: '0xbb',
      status: 'Open',
      issuer: '0x01',
      rewardsFund: 0,
      title: 'Title',
    })
  })
})

describe('isKnownAmount', () => {
  it('tells amounts from missing values', () => {
    expect([0, '0', 12.5, '12.5'].every(isKnownAmount)).toBe(true)
    expect(
      [undefined, null, '', 'abc', NaN, Infinity].some(isKnownAmount)
    ).toBe(false)
  })
})
