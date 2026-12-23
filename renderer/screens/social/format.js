/** An identity's state (dna_identity) as idena.social names it: "Not validated" without one. */
export const identityStatus = (state) =>
  !state || state === 'Undefined' ? 'Not validated' : state

/** The statuses shown without an age: no identity of its own. */
const NO_AGE = new Set(['Not validated', 'Vouched'])

/** Whether a status (identityStatus, memberStatus) is shown with its identity's age. */
export const showsAge = (status, age) => age > 0 && !NO_AGE.has(status)

/**
 * How long ago `time` was at `now` (Unix seconds), as Reddit shows it: 5s, 10min, 7h, 1d, 5mo, 2y (a month counted
 * as 30 days, a year as 365); "now" for a time in the future (a computer clock behind the block's).
 */
export function timeAgo(time, now) {
  const s = now - time
  if (s < 0) return 'now'
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}min`
  if (s < 86400) return `${Math.floor(s / 3600)}h`
  if (s < 30 * 86400) return `${Math.floor(s / 86400)}d`
  if (s < 365 * 86400) return `${Math.floor(s / (30 * 86400))}mo`
  return `${Math.floor(s / (365 * 86400))}y`
}

/**
 * A tip amount in iDNA as idena.social shows it (getDisplayTipAmount): at most 3 decimals, "0.000" for a tip
 * below that.
 */
export function tipText(amount) {
  const value = Number(amount) || 0
  const rounded = Number(value.toFixed(3))
  return rounded === 0 && value > 0 ? '0.000' : String(rounded)
}

/**
 * The color of an identity state or status ("Vouched"), as the phone app shows it (light theme); null for none.
 * Human, Candidate and Suspended are darker here: the phone's are too pale for small letters on white or on a post
 * under the pointer.
 */
export const IDENTITY_COLORS = {
  Human: '#8F6608',
  Verified: '#1565C0',
  Newbie: '#2E7D32',
  Candidate: '#00737D',
  Invite: '#7B1FA2',
  Suspended: '#BF4300',
  Zombie: '#C62828',
  Killed: '#5D4037',
  Vouched: '#AD1457',
}

export const identityColor = (state) => IDENTITY_COLORS[state] || null

/** "Human · age 12"; the state or status (identityStatus, memberStatus) alone without an identity or at age 0. */
export function identityLabel(stateOrStatus, age) {
  const status = identityStatus(stateOrStatus)
  return showsAge(status, age) ? `${status} · age ${age}` : status
}

/**
 * The same color as a CSS value that reads on the dark theme too: the theme gives the dark one as a variable
 * (shared/theme.js, DARK_IDENTITY_COLORS), the light one stands without it.
 */
export const themedIdentityColor = (state) =>
  IDENTITY_COLORS[state]
    ? `var(--idena-id-${state}, ${IDENTITY_COLORS[state]})`
    : null

/** The date and time of `time` (Unix seconds) in full, in the language `lng`. */
export const fullTime = (time, lng) =>
  new Intl.DateTimeFormat(lng || undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(time * 1000))

/** The time of day of `time` (Unix seconds), in the language `lng`. */
export const clockTime = (time, lng) =>
  new Intl.DateTimeFormat(lng || undefined, {timeStyle: 'short'}).format(
    new Date(time * 1000)
  )

/** How many of the computer's days `time` is before `now` (both Unix seconds): 0 today, 1 yesterday. */
export function daysAgo(time, now) {
  const midnight = (seconds) => new Date(seconds * 1000).setHours(0, 0, 0, 0)
  // Rounded: a day of a clock change has 23 or 25 hours.
  return Math.round((midnight(now) - midnight(time)) / 86400000)
}

/** The day of `time` (Unix seconds) in the language `lng`, with its year when it is not this one's. */
export function dayText(time, now, lng) {
  const date = new Date(time * 1000)
  const sameYear = date.getFullYear() === new Date(now * 1000).getFullYear()
  return new Intl.DateTimeFormat(lng || undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(sameYear ? {} : {year: 'numeric'}),
  }).format(date)
}
