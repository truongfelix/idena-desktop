import React from 'react'
import {LIVE_SCROLL, extendHold, heldFeed, startHold} from './held-feed'
import {keep, keptValue, useKeptState} from './kept-state'
import {scrollingParent} from './scrolling'

const HOLD = 'home.hold'

/**
 * The feed held while it is scrolled down (held-feed.js). `boxRef`: an element of the page always drawn, to find what
 * scrolls; `feedKey` names the feed (its filter): another one starts afresh; `live`: its posts now; `shown`: how many
 * are drawn; `height`: the last block read; `isShown`: false while the search takes the feed's place. The hold is
 * kept while the app runs, so that the way back from a thread finds the same posts at the same place.
 *
 * Returns {posts, waiting, isLive, showNew, startAfresh}: the posts to draw, how many new ones wait, whether nothing
 * is held, what shows them at the top, and what a new filter or search calls.
 */
export function useHeldFeed({
  boxRef,
  feedKey,
  live,
  shown,
  me,
  height,
  isRanked,
  isShown,
}) {
  const [kept, setKept] = useKeptState(HOLD, null)
  const hold = isShown && kept?.feedKey === feedKey ? kept : null
  const {posts, waiting} = React.useMemo(
    () => heldFeed({hold, live, me, isRanked}),
    [hold, isRanked, live, me]
  )

  const latestRef = React.useRef()
  latestRef.current = {hold, posts, shown, height, feedKey, isShown}
  const areaRef = React.useRef(null)

  // Run at each scroll event: it reads one number, and the page is drawn again only when the hold starts or ends.
  const follow = React.useCallback(() => {
    const area = areaRef.current
    const latest = latestRef.current
    if (!area || !latest.isShown) return
    const isDown = area.scrollTop > LIVE_SCROLL
    if (isDown && !latest.hold && latest.posts.length > 0)
      setKept({
        ...startHold(latest.posts, latest.shown, latest.height),
        feedKey: latest.feedKey,
      })
    else if (!isDown && latest.hold) setKept(null)
  }, [setKept])

  // A layout effect: its listener is gone before the next view, which scrolls the page to its own place, is painted.
  React.useLayoutEffect(() => {
    const area = scrollingParent(boxRef.current)
    areaRef.current = area
    if (!area) return undefined
    area.addEventListener('scroll', follow, {passive: true})
    return () => area.removeEventListener('scroll', follow)
  }, [boxRef, follow])

  // As the feed opens too, once the page is at its place (Page, page-scroll.js: a layout effect).
  const hasPosts = posts.length > 0
  React.useEffect(follow, [feedKey, follow, hasPosts, isShown])

  // What is drawn since joins the hold, unless it just ended; kept without drawing again: it is on screen already.
  React.useEffect(() => {
    if (hold && keptValue(HOLD, null) === hold)
      keep(HOLD, extendHold(hold, posts, shown))
  }, [hold, posts, shown])

  const startAfresh = React.useCallback(() => {
    // Before the posts change: at 0, the browser keeps no post in place.
    if (areaRef.current?.scrollTop > LIVE_SCROLL) areaRef.current.scrollTop = 0
    setKept(null)
  }, [setKept])

  return {
    posts,
    waiting,
    isLive: isShown && hold === null,
    showNew: startAfresh,
    startAfresh,
  }
}
