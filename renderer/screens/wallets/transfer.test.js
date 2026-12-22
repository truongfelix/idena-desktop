/* global BigInt */
import {earlierTransfers, toUnits, transferSums} from './transfer'

describe('toUnits', () => {
  it('keeps every digit', () => {
    expect(toUnits('12.345678901234567891')).toBe(
      BigInt('12345678901234567891')
    )
    expect(toUnits('.5')).toBe(BigInt('500000000000000000'))
    expect(toUnits('7.')).toBe(BigInt('7000000000000000000'))
    expect(toUnits(150)).toBe(BigInt('150000000000000000000'))
  })

  it('reads an exponent, as a number field takes one', () => {
    expect(toUnits('1.5e3')).toBe(BigInt('1500000000000000000000'))
    expect(toUnits('1e-7')).toBe(BigInt('100000000000'))
    expect(toUnits('1e-19')).toBe(BigInt(0))
  })

  it('drops what is under the smallest unit', () => {
    expect(toUnits('0.0000000000000000019')).toBe(BigInt(1))
  })

  it('is null for no amount', () => {
    for (const text of ['', '.', 'abc', '-1', undefined, null])
      expect(toUnits(text)).toBeNull()
  })
})

describe('transferSums', () => {
  it('adds the fee and says what is left, exactly', () => {
    expect(transferSums({amount: '0.1', fee: '0.2', balance: '150'})).toEqual({
      total: '0.3',
      left: '149.7',
      isTooMuch: false,
    })
  })

  it('counts the fee against the balance', () => {
    expect(transferSums({amount: '150', fee: '0.01', balance: '150'})).toEqual({
      total: '150.01',
      left: '-0.01',
      isTooMuch: true,
    })
    expect(transferSums({amount: '150', balance: '150'}).isTooMuch).toBe(false)
  })

  it('claims nothing without a balance', () => {
    expect(transferSums({amount: '5', fee: '0.01'})).toEqual({
      total: '5.01',
      left: null,
      isTooMuch: false,
    })
  })
})

describe('earlierTransfers', () => {
  const me = `0x${'1'.repeat(40)}`
  const to = `0xabcd${'0'.repeat(32)}4321`
  const twin = `0xABCD${'7'.repeat(32)}4321`
  const other = `0x${'9'.repeat(40)}`
  const pages = (...lists) => {
    const asked = []
    const readPage = async (args) => {
      asked.push(args)
      const i = args.token ?? 0
      return {
        transactions: lists[i],
        token: i + 1 < lists.length ? i + 1 : null,
      }
    }
    return {asked, readPage}
  }

  it('finds an earlier transfer on a later page, in any case', async () => {
    const {readPage} = pages(
      [{from: me, to: twin}],
      [{from: me.toUpperCase(), to: to.toUpperCase(), timestamp: 1700000000}]
    )
    expect(await earlierTransfers({from: me, to}, readPage)).toEqual({
      isKnown: true,
      lastAt: 1700000000000,
      lookalike: null,
    })
  })

  it('does not count what came from the address', async () => {
    const {readPage} = pages([
      {from: to, to: me},
      {from: twin, to: me},
      {from: me, to: null},
      {from: me, to: other},
    ])
    expect(await earlierTransfers({from: me, to}, readPage)).toEqual({
      isKnown: false,
      lastAt: null,
      lookalike: null,
    })
  })

  it('tells of an address used before that this one looks like', async () => {
    const {readPage} = pages([{from: me, to: twin}])
    expect((await earlierTransfers({from: me, to}, readPage)).lookalike).toBe(
      twin
    )
  })

  it('stops after ten pages, and takes a node with no list', async () => {
    const {asked, readPage} = pages(...Array.from({length: 30}, () => []))
    await earlierTransfers({from: me, to}, readPage)
    expect(asked).toHaveLength(10)
    expect(
      (
        await earlierTransfers({from: me, to}, async () => ({
          transactions: null,
        }))
      ).isKnown
    ).toBe(false)
  })
})
