/* eslint-disable react/prop-types */
import React from 'react'
import {Box, Flex, Text} from '@chakra-ui/react'
import {pinnedAbove, tabAfterKey} from '../profile-page'
import {scrollingParent} from '../scrolling'

// The tabs of a profile's page and of its lists, and how they stay in view: under the Social page's own pinned row,
// whose height changes (its tabs wrap, a line of status joins it), so it is measured.

const tabId = (value) => `profile-tab-${value}`
const PANEL_ID = 'profile-tab-panel'

/**
 * Underlined tabs: `tabs` ({value, label, count?}; a zero shows no count, and stays reachable), the one of `value`
 * selected. The arrows, Home and End go from one to another. The panel takes tabPanelProps.
 */
export const ProfileTabs = React.forwardRef(
  ({tabs, value, onChange, label, ...props}, ref) => {
    const values = tabs.map((tab) => tab.value)
    const onKeyDown = (e) => {
      // Alt and an arrow is the way back.
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      const next = tabAfterKey(values, value, e.key)
      if (next === null) return
      e.preventDefault()
      document.getElementById(tabId(next))?.focus({preventScroll: true})
      onChange(next)
    }
    return (
      <Flex
        ref={ref}
        role="tablist"
        aria-label={label}
        wrap="wrap"
        bg="surface"
        borderBottomWidth={1}
        borderColor="gray.100"
        {...props}
      >
        {tabs.map(({value: one, label: text, count}) => {
          const isSelected = one === value
          return (
            <Box
              key={one}
              as="button"
              type="button"
              role="tab"
              id={tabId(one)}
              aria-selected={isSelected}
              aria-controls={PANEL_ID}
              tabIndex={isSelected ? 0 : -1}
              px={3}
              h={10}
              mb="-1px"
              fontSize="md"
              fontWeight={count === 0 && !isSelected ? 400 : 500}
              color={isSelected ? 'gray.900' : 'muted'}
              borderBottomWidth={2}
              borderColor={isSelected ? 'blue.500' : 'transparent'}
              _hover={{color: 'gray.900', bg: 'gray.50'}}
              _focusVisible={{boxShadow: 'outline'}}
              onClick={() => onChange(one)}
              onKeyDown={onKeyDown}
            >
              {text}
              {count > 0 && (
                <Text as="span" fontSize="sm" fontWeight={400} color="muted">
                  {` ${count}`}
                </Text>
              )}
            </Box>
          )
        })}
      </Flex>
    )
  }
)
ProfileTabs.displayName = 'ProfileTabs'

/** What the panel of ProfileTabs carries. */
export const tabPanelProps = (value) => ({
  role: 'tabpanel',
  id: PANEL_ID,
  'aria-labelledby': tabId(value),
})

/** What the keyboard reaches in the panel stops under the `height` pixels pinned over it, not behind them. */
export const clearOf = (height) => ({
  '& button, & a, & [tabindex]': {scrollMarginTop: `${height + 8}px`},
})

/** The `top` (pixels) that sets a sticky box right under what is pinned above `ref` (pinnedAbove), as it is now. */
export function useStickyTop(ref) {
  const [top, setTop] = React.useState(0)
  React.useLayoutEffect(() => {
    const header = pinnedAbove(ref.current, scrollingParent(ref.current))
    if (!header) return undefined
    // Rounded down: at most a pixel of it goes behind the header, never a gap between them.
    const measure = () =>
      setTop(
        Math.floor(
          (parseFloat(getComputedStyle(header).top) || 0) +
            header.getBoundingClientRect().height
        )
      )
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(measure)
    observer.observe(header, {box: 'border-box'})
    return () => observer.disconnect()
  }, [ref])
  return top
}

/** Whether the bottom of `ref` went up behind a bar `height` pixels high whose sticky place is `barRef`. */
export function useIsBehind(ref, barRef, height) {
  const [isBehind, setIsBehind] = React.useState(false)
  React.useEffect(() => {
    const area = scrollingParent(ref.current)
    if (!area) return undefined
    const update = () => {
      if (ref.current && barRef.current)
        setIsBehind(
          ref.current.getBoundingClientRect().bottom <=
            barRef.current.getBoundingClientRect().top + height
        )
    }
    update()
    area.addEventListener('scroll', update, {passive: true})
    window.addEventListener('resize', update)
    return () => {
      area.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [barRef, height, ref])
  return isBehind
}

/**
 * Keeps a change of tab at the start of the content: `goToStart()`, called with the change, scrolls back to where the
 * panel begins under the pinned tabs, when it was scrolled past that; otherwise the page stays where it is. The panel
 * then keeps the height of the screen (`minH`): a short or empty list does not send the page back to its top.
 */
export function useTabStart() {
  const tabsRef = React.useRef()
  const panelRef = React.useRef()
  const isDue = React.useRef(false)
  const [, redraw] = React.useReducer((n) => n + 1, 0)
  const [minH, setMinH] = React.useState(undefined)
  const pastStart = () =>
    tabsRef.current.getBoundingClientRect().bottom -
    panelRef.current.getBoundingClientRect().top
  const goToStart = () => {
    const area = scrollingParent(tabsRef.current)
    if (!area || pastStart() <= 1) return
    isDue.current = true
    // The selected tab clicked again changes nothing else.
    redraw()
    const under =
      area.getBoundingClientRect().top +
      area.clientHeight -
      tabsRef.current.getBoundingClientRect().bottom
    setMinH(`${Math.max(0, Math.floor(under))}px`)
  }
  // Every time it is drawn: the new list may come with the same height. Nothing is measured but after goToStart.
  React.useLayoutEffect(() => {
    if (!isDue.current) return
    isDue.current = false
    const area = scrollingParent(tabsRef.current)
    if (area) area.scrollTop -= pastStart()
  })
  return {tabsRef, panelRef, minH, goToStart}
}
