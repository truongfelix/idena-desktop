import {scrollingParent} from './scrolling'

/** How far under the visible part of the page the next posts are asked for, in pixels: about a screen ahead. */
export const NEAR_END = 1000

/**
 * Calls `onNear` once, when `element` (the end of a list) is within NEAR_END of the visible part of what scrolls it;
 * returns what stops it. A list still short after that is watched again by the caller, a page at a time. Without
 * IntersectionObserver or a scrolling ancestor (everything would count as visible), it does nothing.
 */
export function watchNearEnd(
  element,
  onNear,
  {Observer = global.IntersectionObserver, areaOf = scrollingParent} = {}
) {
  const root = element && Observer ? areaOf(element) : null
  if (!root) return () => {}
  let done = false
  const observer = new Observer(
    (entries) => {
      if (done || !entries.some(({isIntersecting}) => isIntersecting)) return
      done = true
      observer.disconnect()
      onNear()
    },
    {root, rootMargin: `0px 0px ${NEAR_END}px 0px`}
  )
  observer.observe(element)
  return () => {
    done = true
    observer.disconnect()
  }
}
