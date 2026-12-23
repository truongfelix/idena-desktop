// "@name" in what is written: the names offered while one is typed, and those of a text that lead to a profile. Only
// claimed names (profiles.js) count: a name given here, on this computer, says nothing to others.

/** The most names offered at once. */
export const MAX_OFFERED_NAMES = 6

/**
 * The "@…" being typed where the caret is in `text`: {from, query}, `from` the place of its "@"; null when there is
 * none. An "@" inside a word (an e-mail address) starts none.
 */
export function mentionAt(text, caret) {
  const found = /(?:^|[^\p{L}\p{N}_@./])@([a-z0-9_]{0,20})$/iu.exec(
    text.slice(0, caret)
  )
  if (!found || /^[a-z0-9_]/i.test(text.slice(caret))) return null
  const query = found[1].toLowerCase()
  return {from: caret - query.length - 1, query}
}

/**
 * The accounts to offer for `query`: [{address, name}], from `claimed` ({address: "@name"}). A name that starts with
 * it comes before one that holds it, then those of `first` (the people of the thread or the conversation, then those
 * followed), then by name.
 */
export function offeredNames(query, claimed, first = []) {
  const rank = new Map(first.map((address, i) => [address, i]))
  const place = ({address}) => rank.get(address) ?? first.length
  return Object.entries(claimed)
    .map(([address, name]) => ({address, name, at: name.indexOf(query, 1)}))
    .filter(({at}) => at > 0)
    .sort(
      (a, b) =>
        Number(a.at > 1) - Number(b.at > 1) ||
        place(a) - place(b) ||
        a.name.localeCompare(b.name)
    )
    .slice(0, MAX_OFFERED_NAMES)
    .map(({address, name}) => ({address, name}))
}

/** `text` with the "@…" of `mention` (mentionAt) written as `name` and a space: {text, caret}. */
export function withMention(text, caret, {from}, name) {
  const after = text.slice(caret)
  const written = `${text.slice(0, from)}${name} `
  return {
    text: written + after.replace(/^ /, ''),
    caret: written.length,
  }
}

// "@name", "@0x…" or an address alone (40 digits: a transaction's hash has 64).
const MENTION =
  /(^|[^\p{L}\p{N}_@./])(?:(@?)(0x[0-9a-f]{40})|@([a-z0-9_]{3,20}))(?![\p{L}\p{N}_@])/giu

/**
 * `text` in parts, in order: {text} or {text, address} for an "@name" of `addressOf` (a Map by lowercase name) and for
 * an address, after an "@" or not (`address` in lowercase).
 */
export function mentionParts(text, addressOf) {
  const parts = []
  let from = 0
  for (const {0: found, 1: before, 3: written, 4: name, index} of text.matchAll(
    MENTION
  )) {
    const address = (
      written ?? addressOf.get(name.toLowerCase())
    )?.toLowerCase()
    const start = index + before.length
    if (address) {
      if (start > from) parts.push({text: text.slice(from, start)})
      from = index + found.length
      parts.push({text: text.slice(start, from), address})
    }
  }
  if (from < text.length) parts.push({text: text.slice(from)})
  return parts
}

/** Whether `text` calls the account `me`: "@name" (`name`: "@…", its claimed one, or null) or "@" and its address. */
export const mentionsAccount = (text, me, name) =>
  text.includes('@') &&
  mentionParts(text, new Map(name ? [[name.slice(1), me]] : [])).some(
    (part) => part.address === me && part.text.startsWith('@')
  )

/** The most accounts of one text whose profile is read: a text can hold thousands of addresses. */
const MAX_CALLED = 10

/** The accounts `text` calls by their address ("@0x…"), in lowercase, the first ones. */
export const calledAddresses = (text) =>
  text?.includes('@0x')
    ? mentionParts(text, new Map())
        .filter((part) => part.address && part.text.startsWith('@'))
        .slice(0, MAX_CALLED)
        .map(({address}) => address)
    : []
