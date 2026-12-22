import {PicturesMode} from './hiding'
import {showsVoucher} from './vouching'

// What a profile's page decides without drawing anything: which counts stand out, what relates its person to me, where
// the arrow keys go in its tabs, and what a picture of its grid may show.

/**
 * The counts of a profile's line: `main` those that say something, `more` the zeros, one click away. `counts`: {key:
 * number, null while it is not known, undefined to leave it out}, in their order. While `isReading` any of them,
 * nothing moves away yet: a zero already known stays "…" (null) with the others, and they all settle in one change. A
 * count whose read failed stays in `main`, as null: nobody takes it for a zero. `main` is never empty.
 */
export function profileStats(counts, isReading) {
  const all = Object.entries(counts)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => ({key, value}))
  if (isReading)
    return {
      main: all.map(({key, value}) => ({key, value: value || null})),
      more: [],
    }
  const main = all.filter(({value}) => value !== 0)
  const more = all.filter(({value}) => value === 0)
  return main.length === 0
    ? {main: more.slice(0, 1), more: more.slice(1)}
    : {main, more}
}

/** A translated text cut around its count, for the number to stand out: [before, count, after]. */
export function aroundCount(text, count) {
  const at = text.indexOf(String(count))
  return at < 0
    ? [text, '', '']
    : [text.slice(0, at), String(count), text.slice(at + String(count).length)]
}

/**
 * How a profile's page names its person: the claimed name first, while its holder is in good standing, the private name
 * given here (`privateName`, or null) as a `note` when it says something else (B-72); the private name alone when none
 * is shown; {name: null} without either.
 */
export function profileNames(profile, privateName) {
  const claimed = profile?.inStanding && profile.name ? profile.name : null
  if (!claimed) return {name: privateName, note: null}
  const isSame = privateName?.toLowerCase() === claimed.toLowerCase()
  return {name: `@${claimed}`, note: isSame ? null : privateName}
}

export const Relation = {
  TrustsYou: 'trustsYou',
  YouTrust: 'youTrust',
  YouVouch: 'youVouch',
  VouchedBy: 'vouchedBy',
}

/**
 * What is known of the profile of `address` and `me`, from what its page reads anyway: the Trust it received (`trust`,
 * readTrust), the Trusts it gives (`given`, readTrustsGiven) and its `profile` (readProfiles); nothing while they are
 * read. Who follows whom is private: it is never told.
 */
export function relationHints({me, address, trust, given, profile}) {
  if (!me || address === me) return []
  return [
    given?.some(({target}) => target === me) && Relation.TrustsYou,
    trust?.givers.some((giver) => giver.address === me) && Relation.YouTrust,
    showsVoucher(profile) &&
      (profile.voucher === me ? Relation.YouVouch : Relation.VouchedBy),
  ].filter(Boolean)
}

/** The tab a key goes to from `current` among `tabs`, round at the ends; null for any other key. */
export function tabAfterKey(tabs, current, key) {
  const at = tabs.indexOf(current)
  switch (key) {
    case 'ArrowRight':
      return tabs[(at + 1) % tabs.length]
    case 'ArrowLeft':
      return tabs[(at - 1 + tabs.length) % tabs.length]
    case 'Home':
      return tabs[0]
    case 'End':
      return tabs[tabs.length - 1]
    default:
      return null
  }
}

export const HeldPicture = {
  ByUser: 'byUser',
  ByWord: 'byWord',
  Reading: 'reading',
  TapToShow: 'tapToShow',
}

/**
 * Why the grid does not show the picture of a post (`call`), or null: the rules of a post's body (post.js, PostBody),
 * for the post hidden, the hidden words and "Pictures in posts" at Click to show. `text`: the post's own, undefined
 * while it comes from IPFS.
 */
export function heldPicture({call, me, hidden, text}) {
  if (call.author === me) return null
  if (hidden.posts.has(String(call.hash).toLowerCase()))
    return HeldPicture.ByUser
  if (!hidden.words.isEmpty) {
    if (text === undefined) return HeldPicture.Reading
    if (hidden.words.matches(text)) return HeldPicture.ByWord
  }
  return hidden.pictures === PicturesMode.TapToShow
    ? HeldPicture.TapToShow
    : null
}

/**
 * What stays pinned at the top above `element`: the nearest sticky box before it, or before one of its ancestors inside
 * `area` (what scrolls); null without one.
 */
export function pinnedAbove(
  element,
  area,
  positionOf = (node) => getComputedStyle(node).position
) {
  for (let node = element; node && node !== area; node = node.parentElement)
    for (
      let before = node.previousElementSibling;
      before;
      before = before.previousElementSibling
    )
      if (positionOf(before) === 'sticky') return before
  return null
}
