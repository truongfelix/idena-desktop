import {FeedPeriod, FeedSort, idKey, sortFeed} from './feed'
import {feedPosts, hidesText} from './hiding'
import {postTopic, topicList} from './topics'

// The column beside the Feed: the topics where most people take part, people to follow and the most liked posts, worked
// out from the posts already read on this computer. Counts are of different people, not of posts or likes: one account
// writing or liking a lot does not lift anything.

const DAY = 24 * 3600
/** Taking part in a topic counts for this long, as the "7 days" of the feed's filter. */
export const TOPIC_WINDOW = 7 * DAY
/** The likes that suggest a person count for this long. */
export const PEOPLE_WINDOW = 30 * DAY
/** The lists are worked out again at most this often (seconds), so that they do not move while one reads them. */
export const REBUILD_AFTER = 5 * 60

export const MAX_TOPICS = 5
export const MAX_PEOPLE = 5
/** People worked out for the MAX_PEOPLE shown: the Trusts stored may count no longer (peopleShown). */
export const PEOPLE_READ = 2 * MAX_PEOPLE
export const MAX_POPULAR = 3
/** Posts worked out for the MAX_POPULAR shown: some may be hidden meanwhile, or by a word of their text on IPFS. */
const POPULAR_READ = 4 * MAX_POPULAR

function visitThread(node, visit) {
  visit(node)
  node.replies.forEach((reply) => visitThread(reply, visit))
}

/** Whether a node shows what its author wrote: not a placeholder of a post deleted or hidden by moderators. */
const isWhole = (node) => !node.moderated && !node.call.deleted

/** Whether what a node says counts here: a muted account's, or a text hidden on this computer, does not. */
const counts = (node, {hidden, me}) =>
  isWhole(node) &&
  (node.call.author === me ||
    (!hidden.muted.has(node.call.author) && !hidesText(hidden, node.call, me)))

/**
 * The topics with the most different people who wrote a post or an answer there in the last TOPIC_WINDOW, the latest
 * activity first on a tie; so a quiet week gives the topics active last, with 0 `people`. Each: topicList's entry and
 * `people`.
 */
export function activeTopics({posts, hidden, me, now}, max = MAX_TOPICS) {
  const writers = new Map()
  for (const post of posts) {
    const name = postTopic(post)
    // eslint-disable-next-line no-continue
    if (name === null) continue
    if (!writers.has(name)) writers.set(name, new Set())
    visitThread(post, (node) => {
      if (node.call.time >= now - TOPIC_WINDOW && counts(node, {hidden, me}))
        writers.get(name).add(node.call.author)
    })
  }
  return topicList(posts)
    .map((topic) => ({...topic, people: writers.get(topic.name).size}))
    .sort((a, b) => b.people - a.people)
    .slice(0, max)
}

/** Whether an account may be suggested: not one's own, muted, blocked or banned. */
const canSuggest = (address, {hidden, me, isBanned}) =>
  address !== me &&
  !hidden.muted.has(address) &&
  !hidden.blocked.has(address) &&
  !isBanned(address)

/** The Trusts an account was given, as stored with its profile; none shows out of good standing (profiles.js). */
const storedTrust = (profile) =>
  profile?.inStanding
    ? (profile.trusted || 0) + (profile.trustedVouched || 0)
    : 0

/**
 * The authors of the last PEOPLE_WINDOW not followed yet, the most trusted first, then those the most different
 * people liked: {address, trust, likedBy}, `trust` as stored. Someone's likes count once per author; one's own on oneself and a banned
 * account's do not. An author nobody trusts or likes is left out. On a tie, the one liked last, then by address.
 */
export function peopleToFollow(input, max = PEOPLE_READ) {
  const {posts, people, profiles = {}, me, now, isBanned} = input
  // Not known yet: one's own account would be among them.
  if (!me) return []
  const since = now - PEOPLE_WINDOW
  const authors = new Map()
  for (const post of posts)
    visitThread(post, (node) => {
      const {author, time} = node.call
      if (!counts(node, input)) return
      const likes = node.likeCalls.filter(
        (like) => like.author !== author && like.time >= since
      )
      if (time < since && likes.length === 0) return
      if (!authors.has(author))
        authors.set(author, {likers: new Set(), last: 0})
      const entry = authors.get(author)
      for (const like of likes) entry.likers.add(like.author)
      entry.last = Math.max(entry.last, ...likes.map((like) => like.time))
    })
  return [...authors.entries()]
    .filter(
      ([address]) => !people[address]?.following && canSuggest(address, input)
    )
    .map(([address, {likers, last}]) => ({
      address,
      trust: storedTrust(profiles[address]),
      likedBy: [...likers].filter((liker) => !isBanned(liker)).length,
      last,
    }))
    .filter(({trust, likedBy}) => trust > 0 || likedBy > 0)
    .sort(
      (a, b) =>
        b.trust - a.trust ||
        b.likedBy - a.likedBy ||
        b.last - a.last ||
        (a.address < b.address ? -1 : 1)
    )
    .slice(0, max)
    .map(({address, trust, likedBy}) => ({address, trust, likedBy}))
}

/**
 * The people to show of `people` (peopleToFollow), each with `trustedBy`: the Trusts that count now, from `trusts`
 * (the query of each one's Trust, readTrust), null while they are read, or when that failed for someone with a stored
 * Trust. In the order of the numbers shown once all are read, a failed one at its stored Trust, without those with
 * nothing to say; in the stored order until then: nobody moves twice.
 */
export function peopleShown(people, trusts, max = MAX_PEOPLE) {
  const read = people.map((one, index) => {
    const {data, isLoading} = trusts[index] ?? {}
    if (data) return {...one, trustedBy: data.counted.length}
    return {...one, trustedBy: isLoading || one.trust > 0 ? null : 0}
  })
  const all = trusts.some((trust) => trust?.isLoading)
    ? read
    : read.sort(
        (a, b) =>
          (b.trustedBy ?? b.trust) - (a.trustedBy ?? a.trust) ||
          b.likedBy - a.likedBy
      )
  return all
    .filter(({trustedBy, likedBy}) => trustedBy !== 0 || likedBy > 0)
    .slice(0, max)
}

/** The ids (idKey) of the most liked posts of the week, as the feed's filter ranks them. */
export function popularPosts({posts, now}, max = POPULAR_READ) {
  const authors = new Set()
  return sortFeed(posts.filter(isWhole), FeedSort.Likes, {
    period: FeedPeriod.Week,
    now,
  })
    .filter(({call}) => {
      const author = call.author.toLowerCase()
      if (authors.has(author)) return false
      authors.add(author)
      return true
    })
    .slice(0, max)
    .map(({id}) => idKey(id))
}

const BUILDERS = {
  topics: activeTopics,
  people: peopleToFollow,
  popular: popularPosts,
}

/** What the lists are worked out from: `feed` is the feed as shown (visibleFeed), here without what leaves the feeds. */
export const discoverInput = ({feed, hidden, me, ...rest}) => ({
  ...rest,
  hidden,
  me,
  posts: feedPosts(feed, hidden, me),
})

/** Whether the profiles of all who wrote the `posts` are read: only then does the Trust they were given count. */
const areProfilesRead = ({posts, profiles = {}}) =>
  posts.length > 0 && posts.every(({call}) => profiles[call.author])

/**
 * The lists after `current` (null as the column opens). They are worked out again, but not while `held` (someone points
 * at them), once REBUILD_AFTER has passed, the profiles are read (areProfilesRead), the older blocks are all read
 * (`allRead`), or twice as many posts are read (a first scan). Until then they stay as they are, the same object; only
 * a list still empty is filled, as when the posts load after the column opened.
 */
export function nextLists(current, input, held = false) {
  const {now, allRead, posts} = input
  const hasProfiles = areProfilesRead(input)
  const isDue =
    !current ||
    now - current.builtAt >= REBUILD_AFTER ||
    (allRead && !current.allRead) ||
    (hasProfiles &&
      (!current.hasProfiles || posts.length >= 2 * current.postCount))
  if (isDue && !(current && held))
    return {
      builtAt: now,
      allRead,
      hasProfiles,
      postCount: posts.length,
      topics: activeTopics(input),
      people: peopleToFollow(input),
      popular: popularPosts(input),
    }
  const filled = Object.entries(BUILDERS)
    .filter(([key]) => current[key].length === 0)
    .map(([key, build]) => [key, build(input)])
    .filter(([, list]) => list.length > 0)
  return filled.length > 0
    ? {...current, ...Object.fromEntries(filled)}
    : current
}

/**
 * The lists as shown now: what was hidden, muted, blocked, banned or deleted since they were worked out leaves at
 * once. A person just followed stays (the row says Following). `popular` as the posts themselves, as they are now.
 */
export function shownLists(lists, input) {
  const {posts} = input
  const topics = new Set(posts.map(postTopic))
  const byId = new Map(posts.map((node) => [idKey(node.id), node]))
  return {
    topics: lists.topics.filter(({name}) => topics.has(name)),
    people: lists.people.filter(({address}) => canSuggest(address, input)),
    popular: lists.popular
      .map((id) => byId.get(id))
      .filter((node) => node && isWhole(node)),
  }
}
