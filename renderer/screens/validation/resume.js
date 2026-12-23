import {actionTypes, resolveSend, start} from 'xstate/lib/actions'

/**
 * A saved validation as it goes on when the app is opened again. A restored machine runs only the actions of the last
 * change saved, so what an earlier one had started would never go on: the flips on their way, a submit, the end of
 * each session. Here every active state starts its calls again, and its timers with the time left on the clock.
 */
export function resumeValidation(machine, saved) {
  if (!saved || saved.done) return saved
  const {context, _event: event} = saved
  const states = machine.getStateNodes(saved.value)
  const timers = states
    // `after` first: xstate adds a state's timers to its entry actions when it reads them.
    .flatMap(({after, onEntry}) => (after.length > 0 ? onEntry : []))
    .filter(({type, delay}) => type === actionTypes.send && delay !== undefined)
    .map((action) =>
      resolveSend(action, context, event, machine.options.delays)
    )
  const calls = states.flatMap(({activities}) => activities).map(start)
  return {
    ...saved,
    actions: [...timers, ...calls],
    activities: Object.fromEntries(
      calls.map((call) => [call.activity.id, call])
    ),
  }
}
