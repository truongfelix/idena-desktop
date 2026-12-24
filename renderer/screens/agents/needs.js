import {spendsAlone} from './catalog'
import {isOn} from './rights'
import {nothingToActOn} from './page-sections'

// What an agent still needs before it can work, as its page and its card say it. An agent that needs something is not
// turned on; the main process refuses the last one too (main/agent/profiles.js aloneWithoutLimit).

/** The Flips steps the app does by itself, without the model. */
const WITHOUT_MODEL = [
  'flipDraft',
  'flipSubmit',
  'flipDelete',
  'flipDeleteSent',
]

/** The actions Alone that spend iDNA without a limit a day, their own or the overall one (0 blocks them all). */
export const aloneWithoutLimit = (agent, catalog) =>
  spendsAlone(agent, catalog)
    .filter(({id}) => {
      const own = agent.actions[id].spendPerDay ?? null
      const overall = agent.budgetPerDay ?? null
      return (own === null && overall === null) || own === 0 || overall === 0
    })
    .map(({id}) => id)

/** [{tab, text}]: what is missing, each with the tab of the agent's page that sets it. */
export function agentNeeds(agent, catalog, t) {
  const acting = catalog.filter(
    ({id, kind}) => kind !== 'read' && isOn(agent, id)
  )
  const needs = []
  if (!acting.length)
    needs.push({tab: 'job', text: t('Give it something to do.')})
  if (nothingToActOn(agent))
    needs.push({
      tab: 'job',
      text: t(
        'Its actions on Social have nothing to act on: give it something to read.',
        {nsSeparator: '!!'}
      ),
    })
  if (aloneWithoutLimit(agent, catalog).length)
    needs.push({
      tab: 'job',
      text: t('What it does alone needs a limit of iDNA a day.'),
    })
  if (acting.some(({id}) => !WITHOUT_MODEL.includes(id))) {
    if (!agent.model) needs.push({tab: 'model', text: t('Choose its model.')})
    if (agent.provider !== 'local' && !agent.hasKey)
      needs.push({tab: 'model', text: t('Add the key of its service.')})
  }
  return needs
}
