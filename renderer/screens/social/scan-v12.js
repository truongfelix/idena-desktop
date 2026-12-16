// Contract v12 after contract v7 came (2026-12-12, block 11,692,747): read only, its calls after the switch hidden, as
// the website (notes/social-v7-mod-v3.md). Its post ids still count down from its newest post with its "p:" map, as
// they did while it was current: the scan reads v12's calls once more up to the head ("the tail", older apps still
// write there), with the map at that same head, and keeps both. A scan saved before the switch (version 3, v12 the
// current contract) is converted in place, never scanned again.

import {SOCIAL_CONTRACT} from './contract'
import {socialFeed, withPrefix} from './feed'
import {withMessages} from './scan'
import {CURRENT_VERSION, SOCIAL_VERSIONS} from './versions'

/** Contract v12 among the versions, or null (a test network without its copy). */
export const V12 = SOCIAL_VERSIONS.find(({name}) => name === 'v12') || null

/** Whether v12's tail and its author map are still to read (scanV12Tail). */
export const v12TailPending = (cache) =>
  Boolean(V12) && !Number.isFinite(cache.v12AuthorsHeight)

/**
 * A scan of the v12 contract (version 3, gaps already marked) as a scan of v7 (`version`): its posts and tips become
 * v12's; its author map stays v12's when it matches the posts (read at the scan's high, at or after the switch); the
 * blocks from the switch on are left to v7's scan, and v12's tail to scanV12Tail.
 */
export function fromV12Cache(saved, version) {
  const cut = CURRENT_VERSION.from
  const mark = (item) => (item.version ? item : {...item, version: 'v12'})
  const tailRead = saved.authorsHeight === saved.high && saved.high >= cut - 1
  const high = cut - 1
  return {
    ...saved,
    contract: SOCIAL_CONTRACT,
    version,
    high,
    posts: saved.posts.map(mark),
    tips: saved.tips.map(mark),
    authors: {},
    authorsHeight: Math.min(saved.authorsHeight, high),
    olderAuthors: {
      ...saved.olderAuthors,
      ...(tailRead ? {v12: saved.authors} : {}),
    },
    likes: [],
    deletes: [],
    v12High: saved.high,
    v12AuthorsHeight: tailRead ? saved.authorsHeight : null,
    // The tail reads v12's blocks up to the switch with their one-part calls and all their media.
    onePartTo: high,
    mediaTo: high,
    mediaPending: (saved.mediaPending || []).filter((height) => height < cut),
    ...(Number.isFinite(saved.groupsLow)
      ? {groupsLow: Math.min(saved.groupsLow, high + 1)}
      : {}),
  }
}

/**
 * Reads v12's calls after the blocks already read for it (v12High), up to the node's head, then its author map at that
 * head: kept when the head did not move meanwhile, else the next pass reads the few new blocks and tries again.
 */
export async function scanV12Tail(cache, source, {save = () => {}} = {}) {
  if (!v12TailPending(cache)) return cache
  const head = await source.head()
  let next = cache
  let from =
    Math.max(cache.v12High ?? CURRENT_VERSION.from - 1, V12.from - 1) + 1
  while (from <= head) {
    const to = Math.min(from + source.batchSize() - 1, head)
    // eslint-disable-next-line no-await-in-loop
    const found = await source.calls(from, to, V12)
    next = {
      ...next,
      posts: next.posts.concat(found.posts),
      tips: next.tips.concat(found.tips),
      messages: withMessages(next.messages, found.messages),
      keys: {...found.keys, ...next.keys},
      v12High: to,
    }
    // eslint-disable-next-line no-await-in-loop
    await save(next)
    from = to + 1
  }
  const authors = await source.authors(V12)
  if ((await source.head()) !== head) return next
  next = {
    ...next,
    olderAuthors: {...next.olderAuthors, v12: authors},
    v12High: head,
    v12AuthorsHeight: head,
  }
  await save(next)
  return next
}

/** A feed with the nodes (and their likes and tips) from block `cut` on left out, at every depth. */
function before(feed, cut) {
  const keep = ({height}) => height < cut
  const node = (item) =>
    keep(item.call)
      ? {
          ...item,
          likeCalls: item.likeCalls.filter(keep),
          tips: item.tips.filter(keep),
          replies: item.replies.map(node).filter(Boolean),
        }
      : null
  return feed.map(node).filter(Boolean)
}

/** v12's feed, its ids prefixed, without its calls after the switch; empty until its tail is read. */
export function v12Feed({posts, tips, olderAuthors = {}, v12AuthorsHeight}) {
  if (!V12 || !Number.isFinite(v12AuthorsHeight) || !olderAuthors.v12) return []
  const upTo = ({version, height}) =>
    version === 'v12' && height <= v12AuthorsHeight
  return withPrefix(
    before(
      socialFeed(posts.filter(upTo), olderAuthors.v12, tips.filter(upTo)),
      V12.to
    ),
    V12.prefix
  )
}
