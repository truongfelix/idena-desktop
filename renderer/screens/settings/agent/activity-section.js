/* eslint-disable react/prop-types */
import * as React from 'react'
import {Box, Button, Flex, Stack, Text, useClipboard} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {HDivider} from '../../../shared/components/components'
import {SettingsSection} from '../components'
import {pendingActivityText} from '../../agents/catalog'

/** The time of a line: the hour alone today, the date too before (B-252). */
export function formatTime(ms, now = Date.now()) {
  const at = new Date(ms)
  const today = new Date(now)
  const sameDay =
    at.getFullYear() === today.getFullYear() &&
    at.getMonth() === today.getMonth() &&
    at.getDate() === today.getDate()
  return at.toLocaleString(
    [],
    sameDay ? {timeStyle: 'short'} : {dateStyle: 'short', timeStyle: 'short'}
  )
}

/** One line of the log (main/agent/agent.js) in words. */
export function activityText({action, decision, detail}, t) {
  const pending = pendingActivityText({action, decision, detail}, t)
  if (pending) return pending
  switch (action) {
    case 'answerFlip':
      if (decision === 'failed')
        return t('A flip got no answer: {{detail}}', {
          detail,
          nsSeparator: '!!',
        })
      if (decision === 'off')
        return t('A flip was not sent: the agent may not answer', {
          nsSeparator: '!!',
        })
      return t('Answered a flip: {{detail}}', {detail, nsSeparator: '!!'})
    case 'test':
      return decision === 'failed'
        ? t('Test flip failed: {{detail}}', {detail, nsSeparator: '!!'})
        : t('Test flip answered: {{detail}}', {detail, nsSeparator: '!!'})
    case 'settings':
      if (decision === 'added') return t('Agent added')
      if (decision === 'removed') return t('Agent removed')
      if (decision === 'paused') return t('All agents paused')
      if (decision === 'resumed') return t('All agents resumed')
      if (decision === 'exported') return t('Agent exported to a file')
      if (decision === 'imported') return t('Agent imported from a file')
      return t('Settings saved')
    case 'flipStory':
      if (decision === 'failed')
        return t('A flip story failed: {{detail}}', {
          detail,
          nsSeparator: '!!',
        })
      if (decision === 'off')
        return t('A flip story was not written: the agent may not', {
          nsSeparator: '!!',
        })
      return t('Wrote a flip story: {{detail}}', {detail, nsSeparator: '!!'})
    case 'flipImage':
      return decision === 'failed'
        ? t('A story picture failed: {{detail}}', {
            detail,
            nsSeparator: '!!',
          })
        : t('Drew a story picture')
    // Its internet (B-294): the searches an answer made, or why it could not search.
    case 'webSearch':
      return decision === 'off'
        ? t('No web search: {{detail}}', {detail, nsSeparator: '!!'})
        : t('Searched the web: {{detail}}', {detail, nsSeparator: '!!'})
    case 'key':
      return decision === 'removed' ? t('Key removed') : t('Key saved')
    // A question to its model (B-336): the model and the tokens billed.
    case 'model':
      return t('Asked the model: {{detail}}', {detail, nsSeparator: '!!'})
    // A run's last line (B-336), when its first one is gone from the log.
    case 'runEnd':
      return runEndText({decision, detail}, t)
    // What started a run (B-274, B-336).
    case 'run':
      if (decision === 'try')
        return t('Try a run: started by you', {nsSeparator: '!!'})
      if (decision === 'now')
        return t('Run now: a run started by you', {nsSeparator: '!!'})
      if (decision === 'daily')
        return t('Daily run: its time of the day came', {nsSeparator: '!!'})
      if (decision === 'hourly') return t('Hourly run')
      if (decision === 'calendar')
        return t('Calendar run: its time came', {nsSeparator: '!!'})
      if (decision === 'event')
        return t('Run on an event: a like, an answer, a tip or a message', {
          nsSeparator: '!!',
        })
    // Another kind: as it is (the default).
    // falls through
    default:
      return `${action} ${decision}`
  }
}

/** How a run ended (B-336), in words: what it did, or why it did nothing. */
export function runEndText({decision, detail}, t) {
  if (decision === 'done') return detail || t('Done')
  if (decision === 'nothing new')
    return t('Nothing new to read: the model was not asked.', {
      nsSeparator: '!!',
    })
  if (decision === 'off')
    return t('Not allowed: {{detail}}', {detail, nsSeparator: '!!'})
  if (decision === 'unknown')
    return t('No last line: the app may have closed during it.', {
      nsSeparator: '!!',
    })
  return t('It failed: {{detail}}', {detail, nsSeparator: '!!'})
}

/** The person's own lines (settings, keys, an action approved or declined): never inside a run's block. */
const isPersons = ({action, decision}) =>
  ['settings', 'key'].includes(action) ||
  ['approved', 'declined'].includes(decision)

/** The mark of a run (B-336): how it ended, that it goes on, or that its last line never came (the app closed). */
function runMark(end, t) {
  if (!end) return t('RUNNING')
  if (end.decision === 'unknown') return t('NO END')
  if (end.decision === 'done') return t('DONE')
  if (end.decision === 'nothing new') return t('NOTHING NEW')
  if (end.decision === 'off') return t('NOT ALLOWED')
  return t('FAILED')
}

/** What the column on the right says: who decided. */
function how(decision, t) {
  if (decision === 'alone') return t('ALONE')
  if (['ask', 'approved', 'declined'].includes(decision)) return t('ASKED')
  if (decision === 'failed') return t('FAILED')
  return ''
}

/**
 * The log as shown (B-252): the lines that say the same thing in a row (five "Settings saved") as one, with their
 * count and the newest time; newest first, as the log comes.
 */
export function groupActivity(activity, t) {
  const rows = []
  activity.forEach((entry) => {
    const text = activityText(entry, t)
    const who = how(entry.decision, t)
    const last = rows[rows.length - 1]
    if (last && last.text === text && last.how === who) last.count += 1
    else rows.push({at: entry.at, text, how: who, count: 1})
  })
  return rows
}

/**
 * The log by run (B-336), newest first: each run's lines between its first ('run': what started it) and its last
 * ('runEnd': how it went) as one block {kind: 'run', at, start, end, rows}; the lines outside a run as before, each
 * {kind: 'row', …} (groupActivity). A run with no last line yet goes on; a last line whose first is gone from the log
 * is a line of its own.
 */
export function runBlocks(activity, t) {
  const blocks = []
  let outside = []
  let open = null
  const flush = () => {
    if (!outside.length) return
    groupActivity(outside.slice().reverse(), t)
      .reverse()
      .forEach((row) => blocks.push({kind: 'row', ...row}))
    outside = []
  }
  const close = () => {
    if (!open) return
    const {after, ...run} = open
    blocks.push({...run, rows: groupActivity(open.lines.slice().reverse(), t)})
    open = null
    outside = after
  }
  // Oldest first, as the lines were written.
  activity
    .slice()
    .reverse()
    .forEach((entry) => {
      if (entry.action === 'run') {
        // A run still open when the next one starts never wrote its last line.
        if (open) open.end = {decision: 'unknown'}
        close()
        flush()
        // `after`: the person's lines meanwhile, shown as lines of their own after the block.
        open = {
          kind: 'run',
          at: entry.at,
          start: entry,
          end: null,
          lines: [],
          after: [],
        }
      } else if (entry.action === 'runEnd' && open) {
        open.end = entry
        close()
      } else if (open && isPersons(entry)) open.after.push(entry)
      else if (open) open.lines.push(entry)
      else outside.push(entry)
    })
  close()
  flush()
  return blocks.map(({lines, ...block}) => block).reverse()
}

/** Copy, under a long line or a failure: the whole text, as it came. */
function CopyText({text}) {
  const {t} = useTranslation()
  const {hasCopied, onCopy} = useClipboard(text)
  return (
    <Button size="xs" variant="link" colorScheme="blue" onClick={onCopy}>
      {hasCopied ? t('Copied') : t('Copy')}
    </Button>
  )
}

/** A line longer than this, or one that failed, gets Copy. */
const LONG_LINE = 120

/** One line of the log: its time, its whole text (it wraps, never cut), who decided. */
function ActivityRow({row}) {
  const {t} = useTranslation()
  const long = row.text.length > LONG_LINE || row.how === t('FAILED')
  return (
    <Flex py={1.5} gap={4} align="baseline" minW={0}>
      <Text
        flexShrink={0}
        whiteSpace="nowrap"
        color="muted"
        fontSize="sm"
        sx={{fontVariantNumeric: 'tabular-nums'}}
      >
        {formatTime(row.at)}
      </Text>
      <Box flex={1} minW={0}>
        <Text whiteSpace="pre-wrap" wordBreak="break-word">
          {row.text}
          {row.count > 1 && (
            <Text as="span" color="muted">{` ×${row.count}`}</Text>
          )}
        </Text>
        {long && <CopyText text={row.text} />}
      </Box>
      {row.how && (
        <Text flexShrink={0} fontSize="xs" fontWeight={500} color="muted">
          {row.how}
        </Text>
      )}
    </Flex>
  )
}

/** A run (B-336): what started it, how it went, its lines when opened. */
function RunBlock({block, isOpen, onToggle}) {
  const {t} = useTranslation()
  const failed = block.end && block.end.decision === 'failed'
  return (
    <Box
      borderWidth={1}
      borderColor={failed ? 'red.012' : 'gray.100'}
      borderRadius="md"
      my={2}
    >
      <Flex
        as="button"
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        w="full"
        textAlign="left"
        gap={4}
        px={3}
        py={2}
        align="baseline"
      >
        <Text flexShrink={0} color="muted" fontSize="sm">
          {formatTime(block.at)}
        </Text>
        <Box flex={1} minW={0}>
          <Text fontWeight={500}>{activityText(block.start, t)}</Text>
          <Text color="muted" whiteSpace="pre-wrap" wordBreak="break-word">
            {block.end ? runEndText(block.end, t) : t('It is running now.')}
          </Text>
        </Box>
        <Text
          flexShrink={0}
          fontSize="xs"
          fontWeight={500}
          color={failed ? 'red.text' : 'muted'}
        >
          {runMark(block.end, t)}
        </Text>
      </Flex>
      {isOpen && (
        <Stack spacing={0} px={3} pb={2} pl={8}>
          {block.rows.length === 0 ? (
            <Text color="muted" fontSize="sm">
              {t('No line of its own.')}
            </Text>
          ) : (
            block.rows.map((row, i) => (
              // eslint-disable-next-line react/no-array-index-key
              <ActivityRow key={`${row.at}-${i}`} row={row} />
            ))
          )}
          {block.end && block.end.detail && (
            <CopyText text={block.end.detail} />
          )}
        </Stack>
      )}
    </Box>
  )
}

export function ActivitySection({activity, onClear}) {
  const {t} = useTranslation()
  const blocks = runBlocks(activity, t).slice(0, 50)
  // The newest run open; the others as the person left them.
  const [toggled, setToggled] = React.useState({})
  const newestRun = blocks.find((block) => block.kind === 'run')
  const isOpen = (block) =>
    block.at in toggled ? toggled[block.at] : block === newestRun
  const rows = blocks
  return (
    <SettingsSection
      title={t('Activity')}
      info={t(
        'Everything the agent did, asked for or was refused, newest first. The log is kept until the app closes.'
      )}
      foldId="agent.activity"
      summary={activity.length ? formatTime(activity[0].at) : t('Nothing yet.')}
    >
      {rows.length === 0 ? (
        <Text color="muted">{t('Nothing yet.')}</Text>
      ) : (
        <Stack spacing={0}>
          {rows.map((block, i) => (
            // eslint-disable-next-line react/no-array-index-key
            <React.Fragment key={`${block.at}-${i}`}>
              {i > 0 && block.kind === 'row' && rows[i - 1].kind === 'row' && (
                <HDivider />
              )}
              {block.kind === 'run' ? (
                <RunBlock
                  block={block}
                  isOpen={isOpen(block)}
                  onToggle={() =>
                    setToggled((now) => ({...now, [block.at]: !isOpen(block)}))
                  }
                />
              ) : (
                <ActivityRow row={block} />
              )}
            </React.Fragment>
          ))}
        </Stack>
      )}
      <Flex mt={3} gap={4} align="center" justify="flex-end">
        {onClear && rows.length > 0 && (
          <Button size="sm" variant="link" colorScheme="blue" onClick={onClear}>
            {t('Clear')}
          </Button>
        )}
      </Flex>
    </SettingsSection>
  )
}
