// What a validation machine's state says to the screen and to the agent.
import {
  filterRegularFlips,
  rearrangeFlips,
  readyFlip,
  decodedWithKeywords,
} from './utils'

const AUTOPILOT_STEPS = [
  ['shortSession.solve.answer.normal', 'short'],
  ['shortSession.solve.answer.submitShortSession.confirm', 'shortConfirm'],
  ['shortSession.solve.answer.submitShortSession.fail', 'shortFail'],
  ['longSession.solve.answer.welcomeQualification', 'welcome'],
  ['longSession.solve.answer.flips', 'long'],
  ['longSession.solve.answer.finishFlips', 'finish'],
  ['longSession.solve.answer.keywords', 'keywords'],
  ['longSession.solve.answer.review', 'review'],
  ['longSession.solve.answer.submitLongSession.fail', 'longFail'],
]

/** The validation's step for Autopilot (agent/autopilot.js autopilotPlan), or null where it does nothing. */
export function autopilotStep(state) {
  const found = AUTOPILOT_STEPS.find(([path]) => state.matches(path))
  return found ? found[1] : null
}

/** Where the agent is in a validation: 'short', 'long' (the stories), 'keywords', or null (not answering). */
export function agentPhase(state) {
  if (isSubmitting(state) || !isSolving(state)) return null
  if (isShortSession(state)) return 'short'
  return isLongSessionKeywords(state) ? 'keywords' : 'long'
}

export function isShortSession(state) {
  return state.matches('shortSession')
}

export function isLongSessionFlips(state) {
  return ['flips', 'finishFlips']
    .map((substate) => `longSession.solve.answer.${substate}`)
    .some(state.matches)
}

export function isLongSessionKeywords(state) {
  return ['keywords', 'submitLongSession']
    .map((substate) => `longSession.solve.answer.${substate}`)
    .some(state.matches)
}

export function isSolving(state) {
  return ['shortSession', 'longSession'].some(state.matches)
}

export function isSubmitting(state) {
  return [
    'shortSession.solve.answer.submitShortSession.submitting',
    'longSession.solve.answer.finishFlips',
    'longSession.solve.answer.submitLongSession',
  ].some(state.matches)
}

export function showsSubmitFailed(state, isQuitQuestionOpen) {
  return isSubmitFailed(state) && !isQuitQuestionOpen
}

function isSubmitFailed(state) {
  return [
    ['shortSession', 'submitShortSession'],
    ['longSession', 'submitLongSession'],
  ]
    .map(([state1, state2]) => `${state1}.solve.answer.${state2}.fail`)
    .some(state.matches)
}

export function isFirstFlip(state) {
  return ['shortSession', 'longSession']
    .map((substate) => `${substate}.solve.nav.firstFlip`)
    .some(state.matches)
}

export function isLastFlip(state) {
  return ['shortSession', 'longSession']
    .map((type) => `${type}.solve.nav.lastFlip`)
    .some(state.matches)
}

export function hasManyFlips(state) {
  return sessionFlips(state).length > 1
}

export function canSubmit(state) {
  if (isShortSession(state) || isLongSessionFlips(state))
    return (hasAllAnswers(state) || isLastFlip(state)) && !isSubmitting(state)

  if (isLongSessionKeywords(state))
    return (
      (hasAllRelevanceMarks(state) || isLastFlip(state)) && !isSubmitting(state)
    )
}

export function sessionFlips(state) {
  const {
    context: {shortFlips, longFlips},
  } = state
  return isShortSession(state)
    ? rearrangeFlips(filterRegularFlips(shortFlips))
    : rearrangeFlips(longFlips.filter(readyFlip))
}

function hasAllAnswers(state) {
  const {
    context: {shortFlips, longFlips},
  } = state
  const flips = isShortSession(state)
    ? shortFlips.filter(({decoded, extra}) => decoded && !extra)
    : longFlips.filter(({decoded}) => decoded)
  return flips.length && flips.every(({option}) => option)
}

export function hasAllRelevanceMarks({context: {longFlips}}) {
  const flips = longFlips.filter(decodedWithKeywords)
  return flips.every(({relevance}) => relevance)
}

/** A warning's red: the short session is on black, where the bright one is readable. */
export function warningColor(state) {
  return isShortSession(state) ? 'red.500' : 'red.text'
}
