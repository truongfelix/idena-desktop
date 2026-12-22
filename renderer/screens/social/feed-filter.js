import {FeedPeriod, FeedSort, sortFeed} from './feed'
import {followingFeed} from './people'

// The feed's filter, behind the icon at the end of the search bar, as the phone app's (SocialFeedFilter.kt): whose
// posts (all, or those of the people and the topics followed), the order, and the period of a ranked order. A line
// under the search names a filter that is not the default, with ✕ to reset it. The tabs over the feed are the filters
// most used: a tab only sets the filter, and the tab that is on is read from it.

/** The feed as it opens: all posts, the latest activity first (the period counts only for a ranked order). */
export const DEFAULT_FEED_FILTER = {
  people: false,
  topics: false,
  sort: FeedSort.Activity,
  period: FeedPeriod.Epoch,
}

/** Whether a sort ranks the posts (by likes, answers or tips) over a period. */
export const isRanked = (sort) =>
  ![FeedSort.Newest, FeedSort.Activity].includes(sort)

/** Whether only followed posts show. */
export const isFollowed = (filter) => filter.people || filter.topics

/** Whether the filter is the feed as it opens. */
export const isDefaultFilter = (filter) =>
  !isFollowed(filter) && filter.sort === FeedSort.Activity

/** The tabs over the feed. */
export const FeedTab = {
  Latest: 'latest',
  Following: 'following',
  Popular: 'popular',
  Newest: 'newest',
}

/** The filter each tab sets. */
export const TAB_FILTERS = {
  [FeedTab.Latest]: DEFAULT_FEED_FILTER,
  [FeedTab.Following]: {...DEFAULT_FEED_FILTER, people: true, topics: true},
  [FeedTab.Popular]: {
    ...DEFAULT_FEED_FILTER,
    sort: FeedSort.Likes,
    period: FeedPeriod.Week,
  },
  [FeedTab.Newest]: {...DEFAULT_FEED_FILTER, sort: FeedSort.Newest},
}

/**
 * The tab a filter belongs to, or null. A choice inside a tab keeps it: Following with the people or the topics
 * alone, Popular over another period. Another order of the followed posts is no tab's.
 */
export function feedTab({people, topics, sort}) {
  if (people || topics)
    return sort === FeedSort.Activity ? FeedTab.Following : null
  if (sort === FeedSort.Activity) return FeedTab.Latest
  if (sort === FeedSort.Newest) return FeedTab.Newest
  return sort === FeedSort.Likes ? FeedTab.Popular : null
}

/** Whether a tab says all of the filter: no line has to name it. */
export function isTabFilter(filter) {
  const tab = TAB_FILTERS[feedTab(filter)]
  return (
    tab !== undefined &&
    filter.people === tab.people &&
    filter.topics === tab.topics &&
    (!isRanked(filter.sort) || filter.period === tab.period)
  )
}

/**
 * One line naming a filter that is not the default ("People I follow · Most liked · This epoch"), from `labels`
 * (the shown texts: {people, topics, both, sorts: {sort: text}, periods: {period: text}}); null for the default.
 */
export function filterSummary(filter, labels) {
  if (isDefaultFilter(filter)) return null
  let whose = null
  if (filter.people && filter.topics) whose = labels.both
  else if (filter.people) whose = labels.people
  else if (filter.topics) whose = labels.topics
  return [
    whose,
    filter.sort !== FeedSort.Activity ? labels.sorts[filter.sort] : null,
    isRanked(filter.sort) ? labels.periods[filter.period] : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * The feed (newest first) as the filter shows it: the followed posts only (the people of `people` marked Following,
 * the topics of `followedTopics`) when it asks for them, in its order (sortFeed: `now`, `epochStart`).
 */
export function applyFeedFilter(
  feed,
  filter,
  {people, followedTopics, now, epochStart}
) {
  const shown = isFollowed(filter)
    ? followingFeed(
        feed,
        filter.people ? people : {},
        filter.topics ? followedTopics : []
      )
    : feed
  return sortFeed(shown, filter.sort, {
    period: filter.period,
    now,
    epochStart,
  })
}
