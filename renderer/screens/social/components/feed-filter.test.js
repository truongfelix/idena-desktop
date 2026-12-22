import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {FeedFilterButton, FeedFilterLine, FeedTabs} from './feed-filter'
import {FeedSort} from '../feed'
import {DEFAULT_FEED_FILTER, FeedTab, TAB_FILTERS} from '../feed-filter'

describe('the feed filter button', () => {
  // Inside the search field, the closed panel's box made the Feed page wider than the window (B-99): the panel
  // goes to a portal, out of the page's flow, and no part of it is in the field.
  it('keeps its panel out of the page', () => {
    const html = renderToStaticMarkup(
      <FeedFilterButton
        filter={DEFAULT_FEED_FILTER}
        onChange={() => {}}
        peopleCount={0}
        topicsCount={0}
        openList={() => {}}
      />
    )
    expect(html).toContain('Filter the feed')
    expect(html).not.toContain('chakra-popover__popper')
  })
})

describe('the feed tabs', () => {
  const pressed = (filter) =>
    [
      ...renderToStaticMarkup(
        <FeedTabs filter={filter} onChange={() => {}} />
      ).matchAll(/aria-pressed="(true|false)"[^>]*>([^<]*)</g),
    ]
      .filter(([, isOn]) => isOn === 'true')
      .map(([, , label]) => label)

  it('light the one the filter is of, or none', () => {
    expect(pressed(DEFAULT_FEED_FILTER)).toEqual(['Latest'])
    expect(pressed(TAB_FILTERS[FeedTab.Popular])).toEqual(['Popular'])
    expect(pressed({...DEFAULT_FEED_FILTER, sort: FeedSort.Tips})).toEqual([])
  })

  it('leave the line to the filters they do not say in full', () => {
    const line = (filter) =>
      renderToStaticMarkup(
        <FeedFilterLine filter={filter} onChange={() => {}} />
      )
    expect(line(TAB_FILTERS[FeedTab.Following])).toBe('')
    expect(line({...DEFAULT_FEED_FILTER, people: true})).toContain(
      'People I follow'
    )
    expect(line({...DEFAULT_FEED_FILTER, sort: FeedSort.Tips})).toContain(
      'Most tipped'
    )
  })
})
