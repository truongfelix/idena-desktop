import {PicturesMode, hiding, wordFilter} from './hiding'
import {
  HeldPicture,
  Relation,
  aroundCount,
  heldPicture,
  pinnedAbove,
  profileNames,
  profileStats,
  relationHints,
  tabAfterKey,
} from './profile-page'
import {a, b, c, post} from './test-helpers'

const keys = (list) => list.map(({key}) => key)

describe("the counts of a profile's line", () => {
  it('show what says something, the zeros behind More, in order', () => {
    const {main, more} = profileStats(
      {trustedBy: 3, trustsGiven: 0, members: 1, invitees: 0},
      false
    )
    expect(keys(main)).toEqual(['trustedBy', 'members'])
    expect(keys(more)).toEqual(['trustsGiven', 'invitees'])
  })

  it('show no zero and move nothing while one is read', () => {
    const {main, more} = profileStats(
      {trustedBy: 0, trustsGiven: 2, members: null},
      true
    )
    expect(main).toEqual([
      {key: 'trustedBy', value: null},
      {key: 'trustsGiven', value: 2},
      {key: 'members', value: null},
    ])
    expect(more).toEqual([])
  })

  it('keep a failed read in view, never as a zero', () => {
    const {main, more} = profileStats({trustedBy: null, members: 0}, false)
    expect(main).toEqual([{key: 'trustedBy', value: null}])
    expect(keys(more)).toEqual(['members'])
  })

  it('are never an empty line, and leave out what there is not', () => {
    const {main, more} = profileStats(
      {trustedBy: 0, members: 0, following: undefined},
      false
    )
    expect(keys(main)).toEqual(['trustedBy'])
    expect(keys(more)).toEqual(['members'])
  })
})

it('cuts a text around its count, wherever a language puts it', () => {
  expect(aroundCount('12 members', 12)).toEqual(['', '12', ' members'])
  expect(aroundCount('Vertraut von … Leuten', '…')).toEqual([
    'Vertraut von ',
    '…',
    ' Leuten',
  ])
  expect(aroundCount('Trusted by nobody yet', 0)).toEqual([
    'Trusted by nobody yet',
    '',
    '',
  ])
})

describe('the name of a profile', () => {
  const alice = {name: 'alice', inStanding: true}
  it('is the claimed one, the private one as a note when it differs', () => {
    expect(profileNames(alice, 'Alice from work')).toEqual({
      name: '@alice',
      note: 'Alice from work',
    })
    expect(profileNames(alice, 'Alice')).toEqual({name: '@alice', note: null})
    expect(profileNames(alice, null)).toEqual({name: '@alice', note: null})
  })
  it('is the private one, or none, out of good standing', () => {
    const lost = {...alice, inStanding: false}
    expect(profileNames(lost, 'Al')).toEqual({name: 'Al', note: null})
    expect(profileNames(undefined, null)).toEqual({name: null, note: null})
  })
})

describe('what relates a profile to me', () => {
  const trust = {givers: [{address: a}]}
  const given = [{target: 'r/idena'}, {target: a}]
  const member = (voucher) => ({state: 'Undefined', voucher})

  it('is told from the Trusts and the voucher read', () => {
    expect(
      relationHints({me: a, address: b, trust, given, profile: member(c)})
    ).toEqual([Relation.TrustsYou, Relation.YouTrust, Relation.VouchedBy])
    expect(relationHints({me: a, address: b, profile: member(a)})).toEqual([
      Relation.YouVouch,
    ])
  })

  it('is nothing while unknown, on my own profile, or for an identity', () => {
    expect(relationHints({me: a, address: b})).toEqual([])
    expect(relationHints({me: a, address: a, trust, given})).toEqual([])
    expect(relationHints({me: null, address: b, trust, given})).toEqual([])
    expect(
      relationHints({
        me: a,
        address: b,
        profile: {state: 'Human', voucher: c},
      })
    ).toEqual([])
  })
})

it('goes through the tabs with the arrows, Home and End', () => {
  const tabs = ['posts', 'likes', 'media']
  expect(tabAfterKey(tabs, 'posts', 'ArrowRight')).toBe('likes')
  expect(tabAfterKey(tabs, 'media', 'ArrowRight')).toBe('posts')
  expect(tabAfterKey(tabs, 'posts', 'ArrowLeft')).toBe('media')
  expect(tabAfterKey(tabs, 'likes', 'Home')).toBe('posts')
  expect(tabAfterKey(tabs, 'likes', 'End')).toBe('media')
  expect(tabAfterKey(tabs, 'likes', 'Enter')).toBeNull()
})

describe('a picture of the grid', () => {
  const call = post('0xAB', b, 'a spoiler', 1, {hasMedia: true})
  const held = (rules, text = call.message, me = a) =>
    heldPicture({call, me, hidden: hiding(rules), text})
  const words = wordFilter(['spoiler'])

  it('shows by default, and always on my own profile', () => {
    expect(held({})).toBeNull()
    expect(held({words, posts: new Set(['0xab'])}, 'spoiler', b)).toBeNull()
  })
  it('is held where the post would not show it', () => {
    expect(held({posts: new Set(['0xab'])})).toBe(HeldPicture.ByUser)
    expect(held({words})).toBe(HeldPicture.ByWord)
    expect(held({pictures: PicturesMode.TapToShow})).toBe(HeldPicture.TapToShow)
  })
  it('waits for a text on IPFS only with hidden words', () => {
    const waiting = (rules) =>
      heldPicture({call, me: a, hidden: hiding(rules), text: undefined})
    expect(waiting({words})).toBe(HeldPicture.Reading)
    expect(waiting({})).toBeNull()
  })
})

it('finds what is pinned above, before it or before what holds it', () => {
  const area = {name: 'area'}
  const pinned = {position: 'sticky'}
  const line = {position: 'static', previousElementSibling: pinned}
  const column = {parentElement: area, previousElementSibling: line}
  const page = {parentElement: column, previousElementSibling: null}
  const positionOf = ({position}) => position
  expect(pinnedAbove(page, area, positionOf)).toBe(pinned)
  area.previousElementSibling = pinned
  column.previousElementSibling = null
  expect(pinnedAbove(page, area, positionOf)).toBeNull()
})
