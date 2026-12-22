import {IDENTITY_COLORS, daysAgo, themedIdentityColor} from './format'
import {theme} from '../../shared/theme'

const at = (...parts) => new Date(...parts).getTime() / 1000

describe('daysAgo', () => {
  const now = at(2026, 5, 10, 0, 5)
  it('counts calendar days, not 24 hours', () => {
    expect(daysAgo(at(2026, 5, 10, 0, 1), now)).toBe(0)
    expect(daysAgo(at(2026, 5, 9, 23, 59), now)).toBe(1)
    expect(daysAgo(at(2026, 5, 8, 1, 0), now)).toBe(2)
  })
})

describe('themedIdentityColor', () => {
  it('has a dark color for every state with a light one', () => {
    const dark =
      theme.styles.global['@media (prefers-color-scheme: dark)'][':root']
    for (const state of Object.keys(IDENTITY_COLORS)) {
      expect(themedIdentityColor(state)).toBe(
        `var(--idena-id-${state}, ${IDENTITY_COLORS[state]})`
      )
      expect(dark[`--idena-id-${state}`]).toMatch(/^#[0-9A-F]{6}$/)
    }
    expect(themedIdentityColor('Undefined')).toBeNull()
  })
})
