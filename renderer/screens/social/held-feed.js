// The feed while one reads down it: new blocks keep coming, and a feed that takes them in at once moves what is being
// read. Near its top the feed is live; once scrolled down, the order of the posts drawn is held (held-feed-hooks.js
// decides when, from the scroll) and the new posts of others wait, counted, until the reader asks for them or goes
// back to the top.

/** The feed stays live while the page is scrolled down at most this many pixels. */
export const LIVE_SCROLL = 100

/**
 * Holds the feed as drawn: `ids` of its first `shown` posts, in order, and the last block it was read through
 * (`height`): a post of a later block is a new one, any other was there before (the scan reads older blocks too).
 */
export const startHold = (posts, shown, height) => ({
  ids: posts.slice(0, shown).map(({id}) => id),
  height,
})

/** The hold with what is drawn since (the next page, one's own new post); the same hold when there is nothing more. */
export function extendHold(hold, posts, shown) {
  const held = new Set(hold.ids)
  const drawn = posts.slice(0, shown).map(({id}) => id)
  if (drawn.every((id) => held.has(id))) return hold
  const now = new Set(drawn)
  // One that left (hidden, blocked) keeps a place: it may come back.
  return {...hold, ids: drawn.concat(hold.ids.filter((id) => !now.has(id)))}
}

/**
 * The feed as shown under `hold` (null: as it is), from `live`, the feed now, in its order: {posts, waiting}.
 * The posts drawn stay in their order, each as it is now (its likes, its answers), without those that left; below
 * them, where nothing on screen moves, the others in the feed's order, older posts just read included. The new posts
 * of others are left out and counted (`waiting`), and `me`'s come first; in a ranked order both are among the others:
 * the top is not where they would be.
 */
export function heldFeed({hold, live, me, isRanked = false}) {
  if (!hold) return {posts: live, waiting: 0}
  const held = new Set(hold.ids)
  const now = new Map()
  const own = []
  const others = []
  let waiting = 0
  for (const node of live) {
    const {id, call} = node
    const isNew = call.height > hold.height
    if (held.has(id)) now.set(id, node)
    else if (isNew && !isRanked) {
      if (call.author === me) own.push(node)
      else waiting += 1
    } else others.push(node)
  }
  const drawn = hold.ids.filter((id) => now.has(id)).map((id) => now.get(id))
  return {posts: own.concat(drawn, others), waiting}
}
