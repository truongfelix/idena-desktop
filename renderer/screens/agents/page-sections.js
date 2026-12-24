/* eslint-disable react/prop-types */
import * as React from 'react'
import {
  Box,
  Button,
  ButtonGroup,
  Checkbox,
  Flex,
  Stack,
  Text,
  Wrap,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {
  FormControlWithLabel,
  Input,
  Textarea,
} from '../../shared/components/components'
import {SettingsSection} from '../settings/components'
import {useAppTexts} from './app-texts'
import {eventReadBy} from './social/events'
import {
  CalendarFields,
  movedTo,
  newCalendar,
  withCalendar,
} from './calendar-fields'
import {stamped} from './calendar'
import {
  actionCatalog,
  actionsLine,
  eventNames,
  onlyInValidation,
  readsList,
  runsLine,
} from './catalog'

// The agent page's sections (B-255): its Instructions, when it runs and what it spends (what it reads is among its
// actions since B-262). Each says
// what it is for in the ⓘ beside its title, written for any agent; no small print under the fields.

/** A text field saved when it loses the focus, not at each key. */
export function useDraft(value) {
  const [draft, setDraft] = React.useState(value)
  React.useEffect(() => setDraft(value), [value])
  return [draft, setDraft]
}

/** The textarea's grip: a bar under it, dragged up or down to change its height. */
function Grip({target}) {
  const start = React.useRef(null)
  return (
    <Flex
      role="separator"
      aria-orientation="horizontal"
      aria-label="resize"
      h={4}
      mt={1}
      align="center"
      justify="center"
      cursor="ns-resize"
      borderRadius="md"
      _hover={{bg: 'gray.10'}}
      onPointerDown={(e) => {
        const box = target.current
        if (!box) return
        start.current = {y: e.clientY, height: box.offsetHeight}
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const box = target.current
        if (!start.current || !box) return
        const height = Math.max(
          96,
          start.current.height + e.clientY - start.current.y
        )
        box.style.height = `${height}px`
      }}
      onPointerUp={() => {
        start.current = null
      }}
    >
      <Box w={16} h={1} borderRadius="full" bg="muted" />
    </Flex>
  )
}

/** The Instructions' field on the page, for Try it to lead there. */
export const INSTRUCTIONS_DOM_ID = 'agent-instructions'

export function InstructionsSection({agent, onChange}) {
  const {t} = useTranslation()
  const [draft, setDraft] = useDraft(agent.instructions)
  const box = React.useRef(null)
  return (
    <SettingsSection
      title={t('Instructions')}
      foldId="agent.instructions"
      info={t(
        "Your words to the agent: who it is, what it should do and how. They go to the model with each of its actions; the app adds only the data each action reads and the form of the answer, shown in each action's ⓘ.",
        {nsSeparator: '!!'}
      )}
      summary={
        agent.instructions.trim().split('\n')[0] ||
        t('None yet', {nsSeparator: '!!'})
      }
    >
      <Textarea
        ref={box}
        id={INSTRUCTIONS_DOM_ID}
        aria-label={t('Instructions')}
        rows={8}
        resize="none"
        value={draft}
        maxLength={20000}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => {
          const next = e.currentTarget.value
          // Saved trimmed: a text that differs only by its ends is no change.
          if (next.trim() !== agent.instructions)
            onChange((a) => ({...a, instructions: next}))
        }}
      />
      <Grip target={box} />
      <Suggestions agent={agent} onChange={onChange} />
    </SettingsSection>
  )
}

const isHeld = (agent, ids) =>
  ids.some((id) => agent.actions[id] && agent.actions[id].level !== 'off')

/**
 * The suggested Instructions of the actions the agent holds (B-268): the app's former texts, added at the end of the
 * Instructions for the person to keep, edit or delete. One already there is not offered again.
 */
function Suggestions({agent, onChange}) {
  const {t} = useTranslation()
  const texts = useAppTexts()
  if (!texts) return null
  const offers = [
    [['flipStory'], 'flipStory', t('Add the suggestion for flip stories')],
    [
      // The judge of the drafts asks the validation's question (B-258).
      ['answerFlip', 'report', 'flipJudge'],
      'answerFlip',
      t('Add the suggestion for the validation'),
    ],
    [
      ['post', 'reply', 'like', 'message', 'tip'],
      'social',
      t('Add the suggestion for Social'),
    ],
  ].filter(
    ([ids, key]) =>
      isHeld(agent, ids) &&
      texts.suggestions[key] &&
      !agent.instructions.includes(texts.suggestions[key].split('\n')[0])
  )
  if (!offers.length) return null
  return (
    <Wrap spacing={4} mt={2}>
      {offers.map(([, key, label]) => (
        <Button
          key={key}
          size="sm"
          variant="link"
          colorScheme="blue"
          onClick={() =>
            onChange((a) => ({
              ...a,
              instructions: [a.instructions.trim(), texts.suggestions[key]]
                .filter(Boolean)
                .join('\n\n'),
            }))
          }
        >
          {label}
        </Button>
      ))}
    </Wrap>
  )
}

/** Whether the agent holds actions on what others wrote (reply, like, tip, message) but reads nothing of it. */
export function nothingToActOn({actions, reads}) {
  const acting = ['reply', 'like', 'tip', 'message'].some(
    (name) => actions[name] && actions[name].level !== 'off'
  )
  return (
    acting &&
    reads.posts.window === 'off' &&
    !reads.notifications &&
    !reads.messages &&
    !reads.tags
  )
}

/**
 * The events the agent page offers (B-276): only those it reads (B-255: one it does not read would start a run that
 * shows it nothing), [[id, label]]; reading none, none at all (owner 2026-11-16).
 */
export const eventsOffered = (agent, names) =>
  Object.entries(names).filter(([id]) => eventReadBy(id, agent.reads))

/** How an agent runs (B-336): every hour, day, week or month is a calendar (its presets). */
const RUN_KINDS = ['calendar', 'manual']

/**
 * The calendar's presets (B-336): every hour, day, week (on its first day's weekday) or month, from its first day and
 * at its time; the one it matches is shown picked. `every` and the rest stay editable below.
 */
export function presetOf(calendar) {
  if (!calendar || calendar.every !== 1) return null
  if (calendar.unit === 'week')
    return (calendar.days || []).length <= 1 ? 'week' : null
  return ['hour', 'day', 'month'].includes(calendar.unit) ? calendar.unit : null
}

/** The calendar's fields for a preset, from the calendar `saved` (its first day kept). */
export function presetCalendar(saved, unit) {
  const [year, month, day] = (saved.date || '').split('-').map(Number)
  const weekday = saved.date ? new Date(year, month - 1, day).getDay() : null
  return {
    unit,
    every: 1,
    ...(unit === 'week' && weekday !== null ? {days: [weekday]} : {}),
    ...(unit === 'month' ? {monthBy: 'date'} : {}),
  }
}

function Presets({schedule, onChange}) {
  const {t} = useTranslation()
  const picked = presetOf(schedule.calendar)
  const names = {
    hour: t('Every hour'),
    day: t('Every day'),
    week: t('Every week'),
    month: t('Every month'),
  }
  return (
    <Wrap spacing={2} align="center">
      <Text color="muted">{t('Quick start:', {nsSeparator: '!!'})}</Text>
      {Object.entries(names).map(([unit, label]) => (
        <Button
          key={unit}
          size="sm"
          borderRadius="full"
          variant="outline"
          colorScheme={picked === unit ? 'blue' : 'gray'}
          aria-pressed={picked === unit}
          onClick={() =>
            onChange((a) =>
              withCalendar(
                a,
                (saved) => presetCalendar(saved, unit),
                Date.now()
              )
            )
          }
        >
          {label}
        </Button>
      ))}
    </Wrap>
  )
}

/**
 * The agent in short (B-336), under When it runs: when it runs next, what each run reads, what it may do. The same
 * lines as its card in the list.
 */
function RunSummary({agent}) {
  const {t, i18n} = useTranslation()
  const catalog = actionCatalog(t)
  const acting = catalog.filter(({kind}) => kind !== 'read')
  return (
    <Stack spacing={1} p={4} borderRadius="md" bg="gray.50" fontSize="sm">
      <Text>
        <Text as="span" fontWeight={500}>
          {t('Runs')}
        </Text>
        {` · ${runsLine(agent, t, i18n.language)}`}
      </Text>
      <Text>
        <Text as="span" fontWeight={500}>
          {t('Each run reads')}
        </Text>
        {` · ${readsList(agent, catalog, t).join(', ')}`}
      </Text>
      <Text>
        <Text as="span" fontWeight={500}>
          {t('It may')}
        </Text>
        {` · ${actionsLine(agent, acting, t)}`}
      </Text>
    </Stack>
  )
}

/** A calendar for an agent picking "On a calendar": its settings kept, from today when it has no first day. */
function firstCalendar(saved) {
  const fresh = newCalendar()
  const kept = {...fresh, ...saved, date: ''}
  return {...kept, ...movedTo(kept, fresh.date)}
}

/** "When it runs": its schedule and the events that start a run (what it spends is on its actions, B-269). */
export function ScheduleSection({agent, onChange: change}) {
  const {t} = useTranslation()
  // Every change of its schedule is stamped when it made a run of its calendar due (calendar.js stamped).
  const onChange = (update) =>
    change((a) => {
      const next = update(a)
      return {...next, schedule: stamped(a.schedule, next.schedule, Date.now())}
    })
  const [time, setTime] = useDraft(agent.schedule.time)
  const events = eventsOffered(agent, eventNames(t))
  const kindNames = {
    calendar: t('On a calendar'),
    manual: t('Only when I ask'),
  }
  // "At each validation", kept from an older build, runs nothing outside the validation: the same as when asked.
  const picked = agent.schedule.kind === 'calendar' ? 'calendar' : 'manual'
  if (onlyInValidation(agent))
    return (
      <Text>
        {t(
          'It answers at each validation, while the app is open and the agent is on. There is nothing else to set.'
        )}
      </Text>
    )
  return (
    <SettingsSection
      title={t('When it runs')}
      foldId="agent.schedule"
      info={t(
        'On its schedule, and when something comes to it. What it may spend is set on each action that costs money.',
        {nsSeparator: '!!'}
      )}
      summary={kindNames[picked]}
    >
      <Stack spacing={4} maxW="xl">
        <Flex gap={4} wrap="wrap" align="flex-end">
          <FormControlWithLabel label={t('Runs')} flex="1 1 auto">
            <ButtonGroup size="md" isAttached variant="outline">
              {RUN_KINDS.map((kind) => (
                <Button
                  key={kind}
                  aria-pressed={picked === kind}
                  colorScheme={picked === kind ? 'blue' : 'gray'}
                  variant={picked === kind ? 'solid' : 'outline'}
                  onClick={() => {
                    if (kind === picked) return
                    // A first calendar starts today (B-328); one set before keeps its settings.
                    onChange((a) => ({
                      ...a,
                      schedule: {
                        ...a.schedule,
                        kind,
                        // Its settings kept; a missing first day is today, its days and end date following it.
                        ...(kind === 'calendar' && !a.schedule.calendar?.date
                          ? {calendar: firstCalendar(a.schedule.calendar)}
                          : {}),
                      },
                    }))
                  }}
                >
                  {kindNames[kind]}
                </Button>
              ))}
            </ButtonGroup>
          </FormControlWithLabel>
          {agent.schedule.kind === 'calendar' && (
            <FormControlWithLabel label={t('At')} w="140px">
              <Input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                onBlur={(e) => {
                  const next = e.currentTarget.value
                  if (next && next !== agent.schedule.time)
                    onChange((a) => ({
                      ...a,
                      schedule: {...a.schedule, time: next},
                    }))
                }}
              />
            </FormControlWithLabel>
          )}
        </Flex>
        {agent.schedule.kind === 'calendar' && (
          <Presets schedule={agent.schedule} onChange={onChange} />
        )}
        {agent.schedule.kind === 'calendar' && (
          <CalendarFields
            key={agent.id}
            schedule={agent.schedule}
            onChange={onChange}
          />
        )}
        {events.length > 0 && (
          <Stack spacing={2}>
            <Text>
              {t(
                'Also runs when it gets (what it reads: its notifications, its private messages, the posts that tag it)',
                {nsSeparator: '!!'}
              )}
            </Text>
            <Wrap spacing={4}>
              {events.map(([id, label]) => (
                <Checkbox
                  key={id}
                  isChecked={agent.events.includes(id)}
                  onChange={(e) => {
                    const on = e.target.checked
                    onChange((a) => ({
                      ...a,
                      events: on
                        ? [...a.events.filter((one) => one !== id), id]
                        : a.events.filter((one) => one !== id),
                    }))
                  }}
                >
                  {label}
                </Checkbox>
              ))}
            </Wrap>
          </Stack>
        )}
        <RunSummary agent={agent} />
      </Stack>
    </SettingsSection>
  )
}
