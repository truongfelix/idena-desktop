import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {theme} from '@chakra-ui/react'
import {ProfileTabs} from './profile-tabs'
import {badgeSize} from './profile-public'

jest.mock('../provider', () => ({useSocial: () => ({})}))

const html = renderToStaticMarkup(
  <ProfileTabs
    tabs={[
      {value: 'posts', label: 'Posts', count: 4},
      {value: 'likes', label: 'Likes', count: 0},
    ]}
    value="posts"
    onChange={() => {}}
    label="Profile"
  />
)

describe("a profile's tabs", () => {
  it('are tabs, only the selected one in the way of the Tab key', () => {
    expect(html).toContain('role="tablist"')
    expect(html).toMatch(/aria-selected="true"[^>]*tabindex="0"/i)
    expect(html).toMatch(/aria-selected="false"[^>]*tabindex="-1"/i)
  })
  it('keep an empty one, without a 0', () => {
    expect(html).toContain('Likes')
    expect(html).toContain(' 4')
    expect(html).not.toMatch(/>\s*0\s*</)
  })
})

it("sets a picture's badge at a step of the size scale", () => {
  for (const size of [7, 8, 10, 12, 24, 28])
    expect(Object.keys(theme.sizes)).toContain(String(badgeSize(size)))
  expect(badgeSize(28)).toBe(12)
})
