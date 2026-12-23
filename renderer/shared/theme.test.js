import {theme} from './theme'
import {warningColor} from '../screens/validation/session-state'

// Text must be readable: 4.5 to 1 at least (WCAG AA), in both themes.
const AA = 4.5

const root = theme.styles.global[':root']
const themes = {
  light: root,
  dark: {
    ...root,
    ...theme.styles.global['@media (prefers-color-scheme: dark)'][':root'],
  },
}

const numbers = (text) => text.match(/[\d.]+/g).map(Number)

/** [red, green, blue, alpha] of a colour of the theme, its variable read from `variables`. */
function parse(color, variables) {
  const [red, green, blue, alpha = 1] = numbers(
    color.replace(/var\((--[\w-]+)\)/, (_, name) => variables[name])
  )
  return [red, green, blue, alpha]
}

const over = ([red, green, blue, alpha], below) =>
  [red, green, blue].map((part, i) => part * alpha + below[i] * (1 - alpha))

function luminance(rgb) {
  const [red, green, blue] = rgb.map((part) => {
    const share = part / 255
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrast(one, other) {
  const [low, high] = [luminance(one), luminance(other)].sort((a, b) => a - b)
  return (high + 0.05) / (low + 0.05)
}

const {colors} = theme

it.each(['blue', 'red', 'green', 'orange'])(
  'white text on solid %s is readable',
  (name) => {
    const white = [255, 255, 255]
    const {solid, solidHover = solid} = colors[name]
    for (const fill of [solid, solidHover])
      expect(contrast(white, numbers(fill))).toBeGreaterThanOrEqual(AA)
  }
)

it('a red primary button is red, the others are blue', () => {
  const {primary} = theme.components.Button.variants
  expect(primary({colorScheme: 'red'}).bg).toBe('red.solid')
  expect(primary({colorScheme: 'gray'}).bg).toBe('blue.solid')
})

describe.each(Object.entries(themes))('the %s theme', (_, variables) => {
  const read = (color) => parse(color, variables)

  it.each(['red', 'green', 'orange', 'purple'])(
    '%s text is readable',
    (name) => {
      const text = read(colors[name].text)
      for (const box of [colors.surface, colors.gray[50]]) {
        expect(contrast(text, read(box).slice(0, 3))).toBeGreaterThanOrEqual(AA)
        const tint = over(read(colors[name]['020']), read(box))
        expect(contrast(text, tint)).toBeGreaterThanOrEqual(AA)
      }
    }
  )

  it.each([
    ['short', () => [0, 0, 0]],
    ['long', () => read(colors.surface).slice(0, 3)],
  ])('a warning is readable in the %s session', (session, background) => {
    const state = {
      matches: (path) => String(path).startsWith(`${session}Session`),
    }
    const [name, shade] = warningColor(state).split('.')
    expect(
      contrast(read(colors[name][shade]), background())
    ).toBeGreaterThanOrEqual(AA)
  })

  it.each(['red', 'green', 'orange'])(
    'the %s status of the sidebar is readable',
    (name) => {
      const tint = over(read(colors[name]['020']), read(colors.panel))
      expect(contrast(read(colors[name].onDark), tint)).toBeGreaterThanOrEqual(
        AA
      )
    }
  )
})
