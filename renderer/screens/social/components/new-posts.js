/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Flex} from '@chakra-ui/react'
import {PrimaryButton} from '../../../shared/components/button'
import {scrollingParent} from '../scrolling'
import {UpIcon} from './icons'

/** The space between the page's pinned header and the button, in pixels. */
const GAP = 8

/**
 * The page's pinned header above `element`, inside `area`: the outermost sticky element before it or before what
 * holds it, or null.
 */
export function pinnedHeader(element, area, styleOf = getComputedStyle) {
  let header = null
  for (let node = element; node && node !== area; node = node.parentElement)
    for (
      let before = node.previousElementSibling;
      before;
      before = before.previousElementSibling
    )
      if (styleOf(before).position === 'sticky') header = before
  return header
}

/** Where the button sticks (its `top`), just under the header: the header's height varies, its lines wrap. */
function useTopUnderHeader(ref, isShown) {
  const [top, setTop] = React.useState(GAP)
  React.useLayoutEffect(() => {
    if (!isShown) return undefined
    const header = pinnedHeader(ref.current, scrollingParent(ref.current))
    if (!header) return undefined
    const measure = () =>
      setTop(
        (parseFloat(getComputedStyle(header).top) || 0) +
          header.offsetHeight +
          GAP
      )
    measure()
    if (!global.ResizeObserver) return undefined
    const observer = new ResizeObserver(measure)
    observer.observe(header)
    return () => observer.disconnect()
  }, [isShown, ref])
  return top
}

/**
 * "3 new posts", floating under the pinned header while `count` posts wait (held-feed.js); a click shows them. It
 * takes no height: put before the posts, in the box that holds them, it stays in view along them.
 */
export function NewPostsButton({count, onClick}) {
  const {t} = useTranslation()
  const ref = React.useRef()
  const top = useTopUnderHeader(ref, count > 0)
  return (
    <Flex
      ref={ref}
      role="status"
      position="sticky"
      top={`${top}px`}
      zIndex={1}
      h={0}
      align="flex-start"
      justify="center"
      pointerEvents="none"
    >
      {count > 0 && (
        <PrimaryButton
          leftIcon={<UpIcon boxSize={4} />}
          h="auto"
          minH={8}
          py={1}
          maxW="full"
          whiteSpace="normal"
          flexShrink={0}
          rounded="full"
          boxShadow="lg"
          pointerEvents="auto"
          onClick={onClick}
        >
          {t('{{count}} new posts', {count})}
        </PrimaryButton>
      )}
    </Flex>
  )
}
