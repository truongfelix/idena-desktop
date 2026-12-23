import React from 'react'
import '../../../i18n'
import {renderToStaticMarkup} from 'react-dom/server'
import {ProfileHeader} from './profile-header'
import {a, b} from '../test-helpers'

const mockQuery = {trust: {}, given: {}, members: {}}
const mockPeople = {}

jest.mock('../provider', () => ({
  useSocial: () => ({
    me: '0xaaaa000000000000000000000000000000000001',
    people: mockPeople,
    names: {},
    followedTopics: [],
    moderation: {state: {}},
    communityModeration: false,
    sending: {canAct: true, isInFlight: () => false},
  }),
}))
jest.mock('../profile-hooks', () => ({
  useTrust: () => mockQuery.trust,
  useTrustsGiven: () => mockQuery.given,
  useMembers: () => mockQuery.members,
  useRetryProfile: () => () => {},
}))
jest.mock('../hooks', () => ({useIpfsContent: () => ({})}))
jest.mock('../components/hide-menu', () => ({
  SavedPostsButton: () => null,
  SettingsButton: () => null,
  ProfileMenu: () => null,
}))

const read = (data) => ({data, isLoading: false})
const reading = {isLoading: true}
const activity = {
  likesReceived: 0,
  likesGiven: 0,
  tipsReceived: 0,
  tipsGiven: 0,
}

const render = (props = {}) =>
  renderToStaticMarkup(
    <ProfileHeader
      address={b}
      name={null}
      nameNote={null}
      profile={{state: 'Human', inStanding: true}}
      isReading={false}
      identityQuery={read({state: 'Human', age: 3, stake: '0'})}
      isMe={false}
      isBlocked={false}
      activity={activity}
      openChat={() => {}}
      {...props}
    />
  )

describe("a profile's header", () => {
  beforeEach(() => {
    mockQuery.trust = read({givers: [{address: a}], counted: [{address: a}]})
    mockQuery.given = read([{target: a}])
    mockQuery.members = read([])
  })

  it('holds the actions, the identity and the hints', () => {
    const html = render()
    for (const text of ['Follow', 'Message', 'Trusted', 'Human', 'age 3'])
      expect(html).toContain(text)
    expect(html).toContain('Trusts you')
    expect(html).toContain('You trust them')
    expect(html).toContain(`title="${b}"`)
  })

  it('has Edit profile in place of them on my own', () => {
    const html = render({address: a, isMe: true, openChat: undefined})
    expect(html).toContain('Edit profile')
    for (const text of ['Follow<', 'Message', 'Trusts you'])
      expect(html).not.toContain(text)
  })

  it('offers only Unblock for a blocked account', () => {
    const html = render({isBlocked: true, activity: null})
    expect(html).toContain('Unblock')
    for (const text of ['Follow<', 'Message', 'Trusted<'])
      expect(html).not.toContain(text)
  })

  it('names no state while the identity is read, and says when it failed', () => {
    mockQuery.trust = reading
    const waiting = render({identityQuery: reading})
    expect(waiting).not.toContain('Not validated')
    const failed = render({identityQuery: {isLoading: false, isError: true}})
    expect(failed).toContain('Identity: the node did not answer.')
    expect(failed).toContain('Retry')
  })

  it('offers the editor once the profile is read, and Retry when that failed', () => {
    const button = (html, label) =>
      html.match(new RegExp(`<button[^>]*>${label}<`))?.[0]
    const mine = {address: a, isMe: true}
    expect(
      button(render({...mine, onEdit: () => {}}), 'Edit profile')
    ).not.toContain('disabled=""')
    expect(button(render({...mine, onEdit: null}), 'Edit profile')).toContain(
      'disabled=""'
    )
    const failed = render({...mine, onEdit: null, onRetry: () => {}})
    expect(button(failed, 'Edit profile')).toBeUndefined()
    expect(button(failed, 'Retry')).toBeDefined()
  })
})
