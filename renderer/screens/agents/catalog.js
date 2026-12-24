// The Agents section's words for what an agent may do, read, when it runs and what it spends (main/agent/profiles.js,
// settings.js ACTIONS). Its rights follow the app's areas (ruling Q-64, notes/agent-areas.md): each action belongs
// to one. The catalog holds the actions that have a tool in this version.

import {nextRuns, runTime} from './calendar'
import {eventReadBy} from './social/events'

/** The areas, in the menu's order, by id. */
export function areaNames(t) {
  return {flips: t('Flips'), validation: t('Validation'), social: t('Social')}
}
export const AREAS = ['flips', 'validation', 'social']

/**
 * The actions an agent can be given, in the catalog's order: `info` says what each is for, `scope` what it acts on
 * or reads when that is fixed (the table's "Only" cell, B-280).
 */
export function actionCatalog(t) {
  return [
    // The Flips area's steps (B-258): each its own right; the agents hand a flip from one step to the next through
    // the drafts. One agent may hold them all, or each agent one.
    {
      id: 'flipStory',
      area: 'flips',
      scope: t('The flip you make, and the keyword pairs without a flip yet'),
      label: t('Write flip stories'),
      info: t(
        "Writes flip stories and their picture prompts, as your Instructions ask, from the flip's two keywords: in the flip editor when you ask, and in its runs a new draft for each keyword pair that has no flip yet, while flips are left to make. In its runs it also writes again, in the same draft, an agent draft that failed its evaluation, as many times as you set here (not when it may delete the draft).",
        {nsSeparator: '!!'}
      ),
      reads: [t('The two keywords of the flip you make')],
      defaults: {level: 'off', limit: 3, rewrites: 2},
      perDay: 'story',
    },
    {
      id: 'flipPictures',
      area: 'flips',
      scope: t('The flip you make, and the agent drafts with their story'),
      label: t('Make the pictures'),
      info: t(
        "Draws a story's pictures with its service's image model: in the flip editor when you ask, and in its runs the three pictures of each agent draft that has its story. Its service bills each picture.",
        {nsSeparator: '!!'}
      ),
      reads: [t('The picture prompts of the story')],
      defaults: {level: 'off', limit: 3, picturesPerDay: 9},
      perDay: 'pictures',
    },
    {
      id: 'flipDraft',
      area: 'flips',
      scope: t('Agent drafts with their pictures'),
      label: t('Draft the flip'),
      info: t(
        "Makes a flip of an agent draft that has its pictures, as the flip editor's Protect images and Shuffle steps do: the noise, the nonsense image (made as your choice in Protect images says), a shuffled order. Nothing is sent to the model.",
        {nsSeparator: '!!'}
      ),
      reads: [],
      defaults: {level: 'off', limit: 3},
      perDay: 'steps',
    },
    {
      id: 'flipJudge',
      area: 'flips',
      scope: t('Drafts ready to send, yours too'),
      label: t('Judge the flip'),
      info: t(
        'Asks the model about each draft ready to send as a validator would see it: its two orders, its keywords, the reasons to report. Your own drafts too: it changes nothing in them. It passes when the model finds the story, sees both keywords and finds nothing to report.',
        {nsSeparator: '!!'}
      ),
      reads: [t('The pictures and keywords of the drafts ready to send')],
      defaults: {level: 'off', limit: 5},
      perDay: 'steps',
    },
    {
      id: 'flipSubmit',
      area: 'flips',
      scope: t('Agent drafts the judge passed, unchanged since'),
      label: t('Submit the flip'),
      info: t(
        'Sends an agent draft the judge passed, unchanged since, outside the validation. A flip costs no fee.',
        {nsSeparator: '!!'}
      ),
      reads: [],
      defaults: {level: 'off', limit: 3},
      perDay: 'steps',
    },
    {
      id: 'flipDelete',
      area: 'flips',
      scope: t('Agent drafts the judge failed'),
      label: t('Delete a draft'),
      info: t(
        'Deletes an agent draft the judge failed. Your own drafts are never deleted.',
        {nsSeparator: '!!'}
      ),
      reads: [],
      defaults: {level: 'off', limit: 3},
      perDay: 'steps',
    },
    {
      id: 'flipDeleteSent',
      area: 'flips',
      scope: t('Sent flips the judge failed, yours too'),
      label: t('Delete a sent flip'),
      info: t(
        "Deletes a sent flip the judge failed, yours or an agent's. A deletion costs a fee: set the iDNA it may spend a day; past it, or without a limit, it waits for you.",
        {nsSeparator: '!!'}
      ),
      reads: [],
      defaults: {level: 'off', limit: 1},
      perDay: 'count',
      // It spends iDNA (the deletion's fee): the budget counts it.
      spends: true,
    },
    {
      id: 'answerFlip',
      area: 'validation',
      scope: t('The flips of the session'),
      label: t('Answer the flips'),
      info: t(
        'Answers the flips of a validation. Ask me: its answer is shown, you choose.',
        {nsSeparator: '!!'}
      ),
      reads: [t('The flips and keywords of the session')],
    },
    {
      id: 'report',
      area: 'validation',
      scope: t('The flips of the session'),
      label: t('Report flips'),
      info: t(
        'Reports the flips that break a rule, as When to report sets it.'
      ),
      reads: [t('The flips and keywords of the session')],
    },
    {
      id: 'post',
      area: 'social',
      label: t('Post on Social'),
      info: t('Writes posts of its own.'),
      reads: [],
      defaults: {level: 'off', limit: 1},
      perDay: 'count',
      // It spends iDNA (fees, a tip's amount): the budget counts it.
      spends: true,
    },
    {
      id: 'reply',
      area: 'social',
      scope: t('What it read'),
      label: t('Reply and comment'),
      info: t('Answers the posts, replies and comments it read.'),
      reads: [],
      defaults: {level: 'off', limit: 5},
      perDay: 'count',
      // It spends iDNA (fees, a tip's amount): the budget counts it.
      spends: true,
    },
    {
      id: 'like',
      area: 'social',
      scope: t('What it read'),
      label: t('Like posts'),
      info: t('Likes the posts, replies and comments it read.'),
      reads: [],
      defaults: {level: 'off', limit: 10},
      perDay: 'count',
      // It spends iDNA (fees, a tip's amount): the budget counts it.
      spends: true,
    },
    {
      id: 'message',
      area: 'social',
      scope: t(
        'Its conversations, the authors it read, who liked or tipped it'
      ),
      label: t('Private messages'),
      info: t(
        'Writes private messages: in its conversations, to the author of a post it read, or to someone who liked or tipped it.',
        {nsSeparator: '!!'}
      ),
      reads: [],
      defaults: {level: 'off', limit: 3},
      perDay: 'count',
      // It spends iDNA (fees, a tip's amount): the budget counts it.
      spends: true,
    },
    {
      id: 'tip',
      area: 'social',
      scope: t('Posts it read'),
      label: t('Tip posts'),
      info: t(
        'Tips the authors of posts it read. You set the amount of each tip; it picks the posts.'
      ),
      reads: [],
      defaults: {level: 'off', limit: 5, amount: 1},
      perDay: 'idna',
      // It spends iDNA (fees, a tip's amount): the budget counts it.
      spends: true,
    },
    // What it reads on Social (B-262): given like any action, on or off; reading spends nothing.
    {
      id: 'readPosts',
      area: 'social',
      kind: 'read',
      label: t('Read all Social posts'),
      info: t(
        'The new posts of everyone on Social: those of the last 24 hours, or the last N. It acts only on what it read.',
        {nsSeparator: '!!'}
      ),
      reads: [],
      defaults: {level: 'alone', window: 'day', count: 10},
    },
    {
      id: 'readOwnPosts',
      area: 'social',
      kind: 'read',
      scope: t('Its own'),
      label: t('Read its own posts'),
      info: t(
        'Its own last posts, to go on from them (a series, what it already said).'
      ),
      reads: [],
      defaults: {level: 'alone'},
    },
    {
      id: 'readNotifications',
      area: 'social',
      kind: 'read',
      label: t('Read its notifications'),
      info: t(
        'Only its own: the likes, answers and tips to its posts, replies and comments.',
        {nsSeparator: '!!'}
      ),
      reads: [],
      defaults: {level: 'alone'},
    },
    {
      id: 'readMessages',
      area: 'social',
      kind: 'read',
      label: t('Read its private messages'),
      info: t('Its one-to-one conversations with a new message.'),
      reads: [],
      defaults: {level: 'alone'},
    },
    // The posts that tag it (B-264): questions to a service, at most a number a day.
    {
      id: 'readTags',
      area: 'social',
      kind: 'read',
      label: t('Read the posts that tag it'),
      info: t(
        'The posts, replies and comments anywhere on Social that hold @ and its profile name, with the thread each one is in: its first post and the replies before it, whoever wrote them. At most the number a day you set (a day in UTC), first come first served: those past it are never read. Without a profile name, nothing tags it.',
        {nsSeparator: '!!'}
      ),
      reads: [],
      // Only validated identities, at first (owner 2026-11-15).
      defaults: {
        level: 'alone',
        limit: 5,
        who: {
          only: [],
          except: [],
          states: ['Newbie', 'Verified', 'Human'],
          trustAbove: null,
          minAge: null,
          minStake: null,
          mustWords: [],
          notWords: [],
        },
      },
    },
  ]
}

/** What the agent reads on Social (profiles.js reads), each in words. */
export function socialReadsList({reads}, t) {
  const out = []
  if (reads.posts.window === 'day')
    out.push(t('The posts of the last 24 hours'))
  if (reads.posts.window === 'span') {
    const hours = reads.posts.spanHours
    out.push(
      hours % 24 === 0
        ? t('The posts of the last {{n}} days, at each run', {
            n: hours / 24,
          })
        : t('The posts of the last {{n}} hours, at each run', {
            n: hours,
          })
    )
  }
  if (reads.posts.window === 'count')
    out.push(t('The last {{count}} posts', {count: reads.posts.count}))
  if (reads.own) out.push(t('Its own last posts'))
  if (reads.notifications)
    out.push(t('Its notifications: likes, answers, tips', {nsSeparator: '!!'}))
  if (reads.messages) out.push(t('Its private messages'))
  if (reads.tags)
    out.push(
      typeof reads.tags.perDay === 'number'
        ? t('The posts that tag it, {{count}} a day', {
            count: reads.tags.perDay,
          })
        : t('The posts that tag it')
    )
  return out
}

/** What an agent wants to do, as To approve says it, for every action an agent can ask for (settings.js ACTIONS). */
export function actionWants(action, t) {
  switch (action) {
    case 'answerFlip':
      return t('wants to answer a flip')
    case 'report':
      return t('wants to report a flip')
    case 'send':
      return t('wants to send iDNA')
    case 'post':
      return t('wants to post on Social')
    case 'tip':
      return t('wants to tip a post')
    case 'reply':
      return t('wants to reply on Social')
    case 'like':
      return t('wants to like a post')
    case 'message':
      return t('wants to send a private message')
    case 'ads':
      return t('wants to change an ad')
    case 'oracleVote':
      return t('wants to vote in an oracle voting')
    case 'invite':
      return t('wants to send an invitation')
    case 'flipStory':
      return t('wrote a flip story')
    case 'flipPictures':
      return t("drew a flip's pictures")
    case 'flipDraft':
      return t('made a flip of a draft')
    case 'flipJudge':
      return t('judged a flip')
    case 'flipSubmit':
      return t('wants to submit a flip')
    case 'flipDelete':
      return t('wants to delete a draft')
    case 'flipDeleteSent':
      return t('wants to delete a sent flip')
    default:
      return t('wants to act')
  }
}

/** An action's name, as Activity says it. */
export function actionName(action, t) {
  switch (action) {
    case 'answerFlip':
      return t('Answer the flips')
    case 'report':
      return t('Report flips')
    case 'send':
      return t('Send iDNA')
    case 'post':
      return t('Post on Social')
    case 'tip':
      return t('Tip posts')
    case 'reply':
      return t('Reply and comment')
    case 'like':
      return t('Like posts')
    case 'message':
      return t('Private messages')
    case 'social':
      return t('Idena Social')
    case 'ads':
      return t('Ads')
    case 'oracleVote':
      return t('Vote in oracle votings')
    case 'invite':
      return t('Invite_action')
    case 'flipStory':
      return t('Write flip stories')
    case 'flipPictures':
    case 'flipImage':
      return t('Make the pictures')
    case 'flipDraft':
      return t('Draft the flip')
    case 'flipJudge':
      return t('Judge the flip')
    case 'flipSubmit':
      return t('Submit the flip')
    case 'flipDelete':
      return t('Delete a draft')
    case 'flipDeleteSent':
      return t('Delete a sent flip')
    case 'readTags':
      return t('Read the posts that tag it')
    default:
      return action
  }
}

/** A line of To approve's steps in Activity (main/agent/pending.js), or null for another line. */
export function pendingActivityText({action, decision, detail}, t) {
  const name = actionName(action, t)
  const opts = {action: name, detail}
  if (['answerFlip', 'test', 'settings', 'key'].includes(action)) return null
  switch (decision) {
    case 'ask':
      return t('{{action}}: waits for your approval', {
        ...opts,
        nsSeparator: '!!',
      })
    case 'approved':
      return detail
        ? t('{{action}}: done after your approval ({{detail}})', {
            ...opts,
            nsSeparator: '!!',
          })
        : t('{{action}}: done after your approval', {
            ...opts,
            nsSeparator: '!!',
          })
    case 'declined':
      return t('{{action}}: declined by you', {...opts, nsSeparator: '!!'})
    case 'dropped':
      return t('{{action}}: taken off To approve ({{detail}})', {
        ...opts,
        nsSeparator: '!!',
      })
    case 'alone':
      return t('{{action}}: done alone ({{detail}})', {
        ...opts,
        nsSeparator: '!!',
      })
    case 'skipped':
      return t('{{action}}: skipped ({{detail}})', {
        ...opts,
        nsSeparator: '!!',
      })
    case 'off':
      return t('{{action}}: refused ({{detail}})', {
        ...opts,
        nsSeparator: '!!',
      })
    case 'failed':
      return t('{{action}}: failed ({{detail}})', {...opts, nsSeparator: '!!'})
    default:
      return null
  }
}

export const LEVELS = ['off', 'ask', 'alone']

export function levelLabel(level, t) {
  if (level === 'alone') return t('Alone')
  if (level === 'ask') return t('Ask me')
  return t('Off')
}

/** Whether the agent holds a right that is not Off (the table keeps a right set to Off as a row, B-280). */
const holds = (agent, id) =>
  Boolean(agent.actions[id]) && agent.actions[id].level !== 'off'

/** The agent's actions that are not Off in one line, each with its level, in the catalog's order. */
export function actionsLine(agent, catalog, t) {
  const rows = catalog.filter(({id}) => holds(agent, id))
  if (!rows.length) return t('None yet')
  return rows
    .map(({id, label, kind}) => {
      const {level} = agent.actions[id]
      // A read is on or off (B-262).
      if (kind === 'read')
        return `${label} (${level === 'off' ? t('Off') : t('On')})`
      return `${label} (${levelLabel(level, t)})`
    })
    .join(', ')
}

/** The events that run it besides its schedule (profiles.js EVENTS), in words. */
export function eventNames(t) {
  return {
    like: t('a like'),
    answer: t('an answer'),
    tip: t('a tip'),
    message: t('a private message'),
    tag: t('a post that tags it'),
  }
}

const inValidation = (agent) =>
  ['answerFlip', 'report'].some((id) => holds(agent, id))
/** Whether it runs only in the validation: its schedule then changes nothing. */
export const onlyInValidation = (agent) =>
  inValidation(agent) &&
  !Object.keys(agent.actions).some(
    (id) => !['answerFlip', 'report'].includes(id) && holds(agent, id)
  )

/**
 * When it runs, in words: at each validation (what it does there needs no schedule), on its schedule, and when what
 * it reads comes to it; a calendar's next run in `language` (the app's).
 */
export function runsLine(agent, t, language) {
  const {events = [], reads = {}} = agent
  const lines = inValidation(agent) ? [t('At each validation')] : []
  if (onlyInValidation(agent)) return lines[0]
  const scheduled = scheduleLine(agent, t, language)
  if (scheduled) lines.push(scheduled)
  const names = eventNames(t)
  const started = events
    .filter((id) => names[id] && eventReadBy(id, reads))
    .map((id) => names[id])
  if (started.length)
    lines.push(t('When it gets {{events}}', {events: started.join(', ')}))
  return lines.length ? lines.join(' · ') : t('When I ask')
}

/** Its schedule in words, or null when nothing but the person runs it. */
function scheduleLine({schedule}, t, language) {
  if (schedule.kind === 'hourly') return t('Every hour')
  if (schedule.kind === 'daily')
    return t('Every day at {{time}}', {time: schedule.time})
  if (schedule.kind === 'calendar') {
    if (!schedule.calendar?.date) return t('On a calendar, no first day set')
    const [next] = nextRuns(schedule, Date.now(), 1)
    return next
      ? t('On a calendar, next run {{when}}', {
          when: runTime(next, language),
        })
      : t('On a calendar, no run left')
  }
  return null
}

/**
 * What the model is sent: what its actions that are not Off need, and what it reads on Social, each once. Nothing
 * else is sent to it.
 */
export function readsList(agent, catalog, t) {
  const reads = []
  catalog.forEach(({id, reads: needs}) => {
    const row = agent.actions[id]
    if (!row || row.level === 'off') return
    needs.forEach((item) => {
      if (!reads.includes(item)) reads.push(item)
    })
  })
  socialReadsList(agent, t).forEach((item) => reads.push(item))
  return reads.length ? reads : [t('Nothing')]
}

/** The agent's actions that spend iDNA (the budget counts them), by label. */
export const spendingActions = (agent, catalog) =>
  catalog.filter(({id, spends}) => spends && agent.actions[id])

/** Those of them it does alone. */
export const spendsAlone = (agent, catalog) =>
  spendingActions(agent, catalog).filter(
    ({id}) => agent.actions[id].level === 'alone'
  )

/**
 * The most it may spend alone a day, in words (B-269): its overall limit when set, else what its Alone actions' own
 * limits add up to (each one's iDNA a day, fees included); none for an agent whose actions spend nothing (`catalog`
 * given), whatever was set before.
 */
export function budgetLine(agent, t, catalog = null) {
  if (catalog && spendingActions(agent, catalog).length === 0)
    return t('Spends no iDNA')
  // What spends alone: the actions set to Alone among those that spend iDNA (Ask me spends only on a click).
  const spending = (catalog || actionCatalog((text) => text))
    .filter(({spends}) => spends)
    .map(({id}) => id)
  const limits = Object.entries(agent.actions || {})
    .filter(
      ([id, row]) => spending.includes(id) && row && row.level === 'alone'
    )
    .map(([, row]) =>
      typeof row.spendPerDay === 'number' ? row.spendPerDay : null
    )
  const own = limits.reduce((sum, limit) => sum + (limit || 0), 0)
  const overall =
    typeof agent.budgetPerDay === 'number' ? agent.budgetPerDay : null
  // Nothing spends alone (no Alone action that spends): no overall limit changes that.
  if (!limits.length) return t('Spends no iDNA')
  // An action without its own limit spends within the overall one, up to all of it.
  let most = own
  if (overall !== null)
    most = limits.every((limit) => limit !== null)
      ? Math.min(overall, own)
      : overall
  if (!most) return t('Spends no iDNA')
  return t('Up to {{amount}} iDNA a day', {
    amount: Math.round(most * 100) / 100,
  })
}

/** Where the model runs, as the cards show it. */
export function connectionLine({provider, model}, t) {
  const where = {
    local: t('On this computer'),
    openai: t('OpenAI-compatible service'),
    anthropic: t('Anthropic API'),
  }[provider]
  return model ? `${model} · ${where}` : t('No model chosen yet')
}

/** The letter on the agent's badge. */
export const initialOf = (name) => (name.trim()[0] || 'A').toUpperCase()

/** The actions only one agent may hold (main/agent/profiles.js SINGLE_HOLDER_ACTIONS). */
export const SINGLE_HOLDER = ['answerFlip', 'report']

/**
 * Whether the agent can be given an action: one only one agent may hold (the validation's answers, its reports) is
 * held by another agent, named. Returns null when it can.
 */
export function heldBy(actionId, agent, agents) {
  if (!SINGLE_HOLDER.includes(actionId)) return null
  const holder = agents.find(
    (other) => other.id !== agent.id && other.actions[actionId]
  )
  return holder ? holder.name : null
}

/** Who already holds an action only one agent may hold. */
export function heldText(id, name, t) {
  return id === 'report'
    ? t('{{name}} already reports in the validation', {name})
    : t('{{name}} already answers the validation', {name})
}
