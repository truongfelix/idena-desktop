// The web addresses in a text written by others (a post, a message), to show them as links. Only http and https, as
// written: a link never shows another address than the one it opens.

/** Marks that reorder the text around them: an address with one could read as another, so it ends before it. */
const REORDERING = '\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069'

const URL_IN_TEXT = new RegExp(`https?://[^\\s<>"${REORDERING}]+`, 'giu')

const CLOSING = {')': '(', ']': '[', '}': '{'}

const count = (text, char) => text.split(char).length - 1

/** An address without the punctuation of the sentence around it: "(see https://a.b/c)." is https://a.b/c. */
function withoutPunctuation(url) {
  let end = url
  for (;;) {
    const last = end.slice(-1)
    const opening = CLOSING[last]
    const isUnopened = opening && count(end, last) > count(end, opening)
    if (!isUnopened && !/[.,;:!?'’”»*_]/u.test(last)) return end
    end = end.slice(0, -1)
  }
}

/** Whether the address names a site, without a user name before it ("https://bank.com@other.site"). */
function isPlainUrl(url) {
  try {
    const {hostname, username, password} = new URL(url)
    return hostname.length > 0 && !username && !password
  } catch {
    return false
  }
}

/** `text` in parts, in order: {text} or {text, url}; joined, their texts are the whole text. */
export function textParts(text) {
  const parts = []
  let from = 0
  for (const {0: found, index} of String(text ?? '').matchAll(URL_IN_TEXT)) {
    const url = withoutPunctuation(found)
    if (isPlainUrl(url)) {
      if (index > from) parts.push({text: text.slice(from, index)})
      parts.push({text: url, url})
      from = index + url.length
    }
  }
  if (from < String(text ?? '').length) parts.push({text: text.slice(from)})
  return parts
}
