import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {NewPostsButton, pinnedHeader} from './new-posts'

describe('the new posts button', () => {
  // The hook that places it runs in the window only.
  const render = (count) => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    const html = renderToStaticMarkup(
      <NewPostsButton count={count} onClick={() => {}} />
    )
    error.mockRestore()
    return html
  }

  it('shows only while posts wait, in a line read out politely', () => {
    expect(render(0)).toContain('role="status"')
    expect(render(0)).not.toContain('<button')
    expect(render(3)).toContain('<button')
  })
})

describe("the page's pinned header", () => {
  const element = (position, children = []) => {
    const node = {position}
    children.forEach((child, i) => {
      child.parentElement = node
      child.previousElementSibling = children[i - 1] ?? null
    })
    return node
  }
  const styleOf = ({position}) => ({position})

  it('is found before what holds the feed, past a pinned column beside it', () => {
    const feed = element('static')
    const column = element('sticky')
    const header = element('sticky')
    const row = element('static', [column, feed])
    const area = element('relative', [element('static'), header, row])
    expect(pinnedHeader(feed, area, styleOf)).toBe(header)
  })

  it('is null without one', () => {
    const feed = element('static')
    const area = element('relative', [element('static'), feed])
    expect(pinnedHeader(feed, area, styleOf)).toBeNull()
  })
})
