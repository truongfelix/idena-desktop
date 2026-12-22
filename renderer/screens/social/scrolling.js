/** The nearest ancestor of `element` that scrolls its content, or null. */
export function scrollingParent(element) {
  for (let node = element?.parentElement; node; node = node.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node
  }
  return null
}
