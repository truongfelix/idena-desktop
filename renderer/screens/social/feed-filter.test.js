import {FeedPeriod, FeedSort} from './feed'
import {person} from './people'
import {
  DEFAULT_FEED_FILTER,
  FeedTab,
  TAB_FILTERS,
  applyFeedFilter,
  feedTab,
  filterSummary,
  isDefaultFilter,
  isTabFilter,
} from './feed-filter'
import {a, b, c} from './test-helpers'

// The phone app's feed filter (SocialFeedFilter.kt): the same posts, in the same order, named the same way.

const labels = {
  people: 'People I follow',
  topics: 'Topics I follow',
  both: 'People and topics I follow',
  sorts: {
    [FeedSort.Newest]: 'Newest posts',
    [FeedSort.Likes]: 'Most liked',
  },
  periods: {[FeedPeriod.Epoch]: 'This epoch', [FeedPeriod.Week]: '7 days'},
}

const post = (id, author, channel = '', height = id) => ({
  id,
  call: {author, channel, height},
  likeCalls: [],
  tips: [],
  replies: [],
})

describe('the feed filter', () => {
  it('opens on all posts, the latest activity first', () => {
    expect(isDefaultFilter(DEFAULT_FEED_FILTER)).toBe(true)
    expect(DEFAULT_FEED_FILTER.sort).toBe(FeedSort.Activity)
    expect(filterSummary(DEFAULT_FEED_FILTER, labels)).toBeNull()
  })

  it('names a filter that is not the default, the period only for a ranked order', () => {
    expect(filterSummary({...DEFAULT_FEED_FILTER, people: true}, labels)).toBe(
      'People I follow'
    )
    expect(
      filterSummary(
        {...DEFAULT_FEED_FILTER, people: true, topics: true},
        labels
      )
    ).toBe('People and topics I follow')
    expect(
      filterSummary({...DEFAULT_FEED_FILTER, sort: FeedSort.Newest}, labels)
    ).toBe('Newest posts')
    expect(
      filterSummary(
        {
          ...DEFAULT_FEED_FILTER,
          topics: true,
          sort: FeedSort.Likes,
          period: FeedPeriod.Week,
        },
        labels
      )
    ).toBe('Topics I follow · Most liked · 7 days')
  })

  it('shows the people and the topics followed, each only when asked', () => {
    const feed = [post(3, a), post(2, b, 'r/idena'), post(1, c)]
    const options = {
      people: {[a]: person(a, {following: true})},
      followedTopics: ['idena'],
      now: 0,
      epochStart: null,
    }
    const ids = (filter) =>
      applyFeedFilter(
        feed,
        {...DEFAULT_FEED_FILTER, sort: FeedSort.Newest, ...filter},
        options
      ).map(({id}) => id)
    expect(ids({})).toEqual([3, 2, 1])
    expect(ids({people: true})).toEqual([3])
    expect(ids({topics: true})).toEqual([2])
    expect(ids({people: true, topics: true})).toEqual([3, 2])
  })
})

describe('the tabs over the feed', () => {
  it('open on the latest activity of everyone', () => {
    expect(feedTab(DEFAULT_FEED_FILTER)).toBe(FeedTab.Latest)
  })

  it('are each on with the filter they set, which needs no line to name it', () => {
    for (const tab of Object.values(FeedTab)) {
      expect(feedTab(TAB_FILTERS[tab])).toBe(tab)
      expect(isTabFilter(TAB_FILTERS[tab])).toBe(true)
    }
  })

  it('stay on for a narrower choice, which the line names', () => {
    const people = {...DEFAULT_FEED_FILTER, people: true}
    expect(feedTab(people)).toBe(FeedTab.Following)
    expect(isTabFilter(people)).toBe(false)
    const epoch = {
      ...TAB_FILTERS[FeedTab.Popular],
      period: FeedPeriod.Epoch,
    }
    expect(feedTab(epoch)).toBe(FeedTab.Popular)
    expect(isTabFilter(epoch)).toBe(false)
  })

  it('do not mind the period of an order that has none', () => {
    const latest = {...DEFAULT_FEED_FILTER, period: FeedPeriod.All}
    expect(isTabFilter(latest)).toBe(true)
  })

  it('are all off for any other filter', () => {
    const others = [
      {...DEFAULT_FEED_FILTER, sort: FeedSort.Tips},
      {...DEFAULT_FEED_FILTER, sort: FeedSort.Comments},
      {...DEFAULT_FEED_FILTER, people: true, sort: FeedSort.Newest},
      {...TAB_FILTERS[FeedTab.Popular], topics: true},
    ]
    for (const filter of others) {
      expect(feedTab(filter)).toBeNull()
      expect(isTabFilter(filter)).toBe(false)
    }
  })
})
