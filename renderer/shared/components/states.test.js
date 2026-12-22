import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {ChakraProvider, extendTheme} from '@chakra-ui/react'
import {theme} from '../theme'
import {EmptyState, ErrorDetails, ErrorState, LoadingRows} from './states'

const render = (element) =>
  renderToStaticMarkup(
    <ChakraProvider theme={extendTheme(theme)}>{element}</ChakraProvider>
  )

describe('the empty, failed and loading states of a page', () => {
  it('says what is missing, what it is for and what to do', () => {
    const html = render(
      <EmptyState title="No flips yet" description="A flip is a story.">
        <a href="/flips/new">New flip</a>
      </EmptyState>
    )
    expect(html).toContain('No flips yet')
    expect(html).toContain('A flip is a story.')
    expect(html).toContain('href="/flips/new"')
  })

  it('puts the raw error behind a closed "Details", after the plain sentence', () => {
    const html = render(
      <ErrorState
        title="The votings could not be read from your node."
        error="the method does not exist"
        onRetry={() => {}}
      />
    )
    expect(html).toContain('role="alert"')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toMatch(/hidden=""[^>]*>.*the method does not exist/)
    expect(html.indexOf('could not be read')).toBeLessThan(
      html.indexOf('the method does not exist')
    )
    expect(html).toContain('Try again')
  })

  it('offers no retry and no details when there are none', () => {
    const html = render(<ErrorState title="Failed" />)
    expect(html).not.toContain('<button')
    expect(render(<ErrorDetails error={null} />)).not.toContain('<button')
    expect(render(<ErrorDetails error={new Error('boom')} />)).toContain('boom')
  })

  // The themed colours are CSS variables, which Chakra's own skeleton drops: its bars had no colour at all.
  it('gives the loading bars a colour of the theme', () => {
    const html = render(<LoadingRows count={2} />)
    expect(html).toContain('role="status"')
    expect(html.match(/chakra-skeleton/g)).toHaveLength(2)
    expect(html).toMatch(/background:rgb\(var\(--idena-gray-100\)\)/)
  })
})

describe('the secondary text', () => {
  const luminance = (rgb) => {
    const [r, g, b] = rgb.map((value) => {
      const x = value / 255
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (one, other) => {
    const [low, high] = [luminance(one), luminance(other)].sort((a, b) => a - b)
    return (high + 0.05) / (low + 0.05)
  }
  const {global: styles} = theme.styles
  const read = (variables, name) =>
    variables[`--idena-${name}`].split(' ').map(Number)

  it.each([
    ['light', styles[':root']],
    ['dark', styles['@media (prefers-color-scheme: dark)'][':root']],
  ])('is readable in the %s theme (4.5 to 1)', (_, variables) => {
    const muted = read(variables, 'muted')
    expect(contrast(muted, read(variables, 'surface'))).toBeGreaterThan(4.5)
    expect(contrast(muted, read(variables, 'gray-50'))).toBeGreaterThan(4.5)
  })
})
