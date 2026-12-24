import {SINGLE_HOLDER, heldBy} from './catalog'
import {newCalendar} from './calendar-fields'
import {flipStarts, withLevels} from './rights'

// The ready-made jobs a new agent starts from (new-agent.js): each fills in its name, Instructions, actions and when
// it runs, all to change after. None sends by itself: what it would send is asked first.

/** The hours of posts the weekly post reads: a week. */
const WEEK_HOURS = 168
/** The longest reply or post of these jobs, in characters. */
const SHORT_TEXT = 300

/** [{id, title, info}]: the jobs offered, "Start empty" last. */
export const jobsList = (t) => [
  {
    id: 'tags',
    title: t('Reply to people who tag me'),
    info: t('Reads the posts that tag you and writes a reply to each.'),
  },
  {
    id: 'post',
    title: t('Write a weekly post'),
    info: t(
      'Once a week, reads what people wrote on Social and writes a post.'
    ),
  },
  {
    id: 'flips',
    title: t('Make my flips'),
    info: t(
      'Writes the stories, makes the drafts and checks them. You send them.'
    ),
  },
  {
    id: 'validation',
    title: t('Answer the validation'),
    info: t(
      'Shows its answer to each flip of the session, and the flips to report.'
    ),
  },
  {
    id: 'empty',
    title: t('Start empty'),
    info: t('Choose every action yourself.'),
  },
]

/**
 * What the job `id` sets on a new agent: {name, instructions, actions, events, schedule, maxText}. `suggestions` are
 * the app's own texts for flips (app-texts.js), `agents` those that exist: a right only one agent may hold is left
 * out when another has it. `now` (ms): its calendar starts then, so no run is due at once.
 */
export function jobSettings(id, {t, catalog, agents = [], suggestions, now}) {
  const levels = (wanted) =>
    withLevels(
      {},
      catalog,
      Object.fromEntries(
        Object.entries(wanted).filter(
          ([action]) =>
            !SINGLE_HOLDER.includes(action) ||
            !heldBy(action, {id: null}, agents)
        )
      )
    )
  const every = (unit) => ({
    kind: 'calendar',
    time: '09:00',
    calendar: {...newCalendar(now), unit},
  })
  const texts = suggestions || {}
  const base = {
    name: t('New agent'),
    instructions: '',
    actions: {},
    events: [],
    schedule: {kind: 'manual', time: '09:00'},
    maxText: null,
  }
  switch (id) {
    case 'tags':
      return {
        ...base,
        name: t('Replier'),
        instructions: t(
          'Reply like a helpful friend, in the language of the post. Keep it short and concrete. If you are not sure, say so. Do not reply to advertising.'
        ),
        actions: levels({reply: 'ask', readTags: 'alone'}),
        events: ['tag'],
        maxText: SHORT_TEXT,
      }
    case 'post': {
      const actions = levels({
        post: 'ask',
        readPosts: 'alone',
        readOwnPosts: 'alone',
      })
      return {
        ...base,
        name: t('Weekly post'),
        instructions: t(
          'Write one short post about what people talked about on Idena Social this week. Be friendly and concrete, and do not repeat your earlier posts. If nothing is worth a post, write none.'
        ),
        actions: {
          ...actions,
          readPosts: {
            ...actions.readPosts,
            window: 'span',
            spanHours: WEEK_HOURS,
          },
        },
        schedule: every('week'),
        maxText: SHORT_TEXT,
      }
    }
    case 'flips':
      return {
        ...base,
        name: t('Flip maker'),
        instructions: [texts.flipStory, texts.answerFlip]
          .filter(Boolean)
          .join('\n\n'),
        actions: levels(
          flipStarts(t).find((start) => start.id === 'drafts').levels
        ),
        schedule: every('day'),
      }
    case 'validation':
      return {
        ...base,
        name: t('Validation helper'),
        instructions: texts.answerFlip || '',
        actions: levels({answerFlip: 'ask', report: 'ask'}),
      }
    default:
      return base
  }
}

/** Another agent already does the job `id`: its name, or null. */
export const jobHolder = (id, agents) =>
  id === 'validation' ? heldBy('answerFlip', {id: null}, agents) || null : null

/**
 * The agent after another job is picked: that job's settings, but the name and Instructions the person changed since
 * the job `before` ({name, instructions} as it set them) are kept.
 */
export function withJob(agent, job, before) {
  const kept = (field) =>
    before && agent[field] !== (before[field] || '').trim()
      ? {[field]: agent[field]}
      : {}
  return {...agent, ...job, ...kept('name'), ...kept('instructions')}
}

/** The connection of an agent, for another one to use the same. */
export const connectionOf = ({provider, address, model, imageModel}) => ({
  provider,
  address,
  model,
  imageModel,
})

/** The agents whose connection another may take: one for each different connection with a model, the newest first. */
export function connectionsOf(agents) {
  const seen = new Set()
  return [...agents].reverse().filter((agent) => {
    const key = JSON.stringify(connectionOf(agent))
    if (!agent.model || seen.has(key)) return false
    seen.add(key)
    return true
  })
}
