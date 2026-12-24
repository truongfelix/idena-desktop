// The web addresses in a text written by others (a post, a message), to show them as links. Only http and https, or
// written without either ("www.idena.io", "idena.io/guide"), then opened with https: a link never shows another site
// than the one it opens.

/** Marks that reorder the text around them: an address with one could read as another, so it ends before it. */
const REORDERING = '\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069'

// The endings that make a site of a name written without "https://". Not those that are also a file's ("README.md"); a
// name ending as a word does ("thanks.it works", "casa.es grande") needs a path after it.
const SITE_ENDINGS =
  'com|org|net|io|dev|app|social|info|xyz|ai|gg|tv|eu|co\\.uk|uk|fr|ru|ua|pt|nl|ch|jp|site|online|tech|wiki|today|news|blog|cloud|network|finance|foundation|edu|gov'
const WORD_ENDINGS = 'me|be|ly|to|it|us|de|es|co'

const REST = `[^\\s<>"${REORDERING}]`
const LABELS = '(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+'
// Not the end of something else: an e-mail address, a path, a name in other letters ("р" is not "p").
const ALONE = `(?<![\\p{L}\\p{N}\\p{M}@./:_${REORDERING}-])`
const NAME_ENDS = '(?![\\p{L}\\p{N}\\p{M}@_-]|\\.[\\p{L}\\p{N}])'

const URL_IN_TEXT = new RegExp(
  [
    `https?://${REST}+`,
    `${ALONE}(?:www\\.${LABELS}[a-z]{2,}|${LABELS}(?:${SITE_ENDINGS}))${NAME_ENDS}(?::\\d{2,5}(?!\\d))?(?:[/?#]${REST}*)?`,
    `${ALONE}${LABELS}(?:${WORD_ENDINGS})/${REST}+`,
  ].join('|'),
  'giu'
)

const CLOSING = {')': '(', ']': '[', '}': '{'}

/** An address without the punctuation of the sentence around it: "(see https://a.b/c)." is https://a.b/c. */
function withoutPunctuation(url) {
  // Counted once: a text written by others can end with any number of them.
  const counts = {}
  for (const char of url) counts[char] = (counts[char] ?? 0) + 1

  let {length} = url
  for (; length > 0; length -= 1) {
    const last = url[length - 1]
    const opening = CLOSING[last]
    const isUnopened = opening && counts[last] > (counts[opening] ?? 0)
    if (!isUnopened && !/[.,;:!?'’”»*_]/u.test(last)) break
    counts[last] -= 1
  }
  return url.slice(0, length)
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

/** The longest site whose address may be cut on the screen: its end, which says whose it is, must stay in view. */
const MAX_CUT_HOST = 32

/**
 * How the link `url`, written `text`, shows: {label, canCut}. Without "https://", its site as the browser looks it up
 * (letters that imitate others show as "xn--…"); `canCut`: the end of a long one may be left out of view.
 */
export function linkLabel(text, url) {
  const {protocol, host} = new URL(url)
  // The site as written is the same, or it is replaced.
  const written = text.replace(/^https?:\/\//iu, '')
  const rest = written.slice(written.search(/[/\\?#]|$/u))
  const scheme = protocol === 'http:' ? 'http://' : ''
  return {
    label: `${scheme}${host}${rest === '/' ? '' : rest}`,
    canCut: host.length <= MAX_CUT_HOST,
  }
}

/** `text` in parts, in order: {text} or {text, url}; joined, their texts are the whole text. */
export function textParts(text) {
  const parts = []
  let from = 0
  for (const {0: found, index} of String(text ?? '').matchAll(URL_IN_TEXT)) {
    const written = withoutPunctuation(found)
    const url = /^https?:\/\//iu.test(written) ? written : `https://${written}`
    if (isPlainUrl(url)) {
      if (index > from) parts.push({text: text.slice(from, index)})
      parts.push({text: written, url})
      from = index + written.length
    }
  }
  if (from < String(text ?? '').length) parts.push({text: text.slice(from)})
  return parts
}
