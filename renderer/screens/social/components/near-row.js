/* eslint-disable react/prop-types */
import React from 'react'
import {Box} from '@chakra-ui/react'
import {scrollingParent} from '../scrolling'

/** How far over and under the visible part of the page the rows are drawn, in pixels. */
const NEAR = 1500

// The height of each row drawn before, while the app runs: on the way back to a list, its page is as long at once.
const heights = new Map()

/**
 * A row of a list that goes on as one scrolls: drawn (`children()`) while it is near what shows; far from it, an empty
 * box as high. Each step of the scan draws a list again, and hundreds of posts would hold the app. The row that holds
 * the keyboard's focus stays.
 */
export function NearRow({id, children}) {
  const ref = React.useRef()
  const [isNear, setIsNear] = React.useState(() => !heights.has(id))
  React.useEffect(() => {
    const row = ref.current
    const root = scrollingParent(row)
    if (!root || !global.IntersectionObserver) {
      setIsNear(true)
      return undefined
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[entries.length - 1].isIntersecting) {
          setIsNear(true)
          return
        }
        const {height} = row.getBoundingClientRect()
        if (height === 0 || row.contains(document.activeElement)) return
        heights.set(id, height)
        setIsNear(false)
      },
      {root, rootMargin: `${NEAR}px 0px`}
    )
    observer.observe(row)
    return () => observer.disconnect()
  }, [id])
  return (
    <Box ref={ref} h={isNear ? undefined : `${heights.get(id)}px`}>
      {isNear && children()}
    </Box>
  )
}
