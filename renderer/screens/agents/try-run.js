/* eslint-disable react/prop-types */
import * as React from 'react'
import {useTranslation} from 'react-i18next'
import {Box, Checkbox, Flex, Stack, Text} from '@chakra-ui/react'
import {
  Dialog,
  DialogBody,
  DialogFooter,
  Input,
} from '../../shared/components/components'
import {PrimaryButton, SecondaryButton} from '../../shared/components/button'
import {useSocial} from '../social/provider'
import {agentErrorText} from '../settings/agent/api'
import {useIdentityState} from '../../shared/providers/identity-context'
import {useEpochState} from '../../shared/providers/epoch-context'
import {actionName} from './catalog'
import {
  checkAgentRun,
  flipsReady,
  isFlipsAgent,
  isSocialAgent,
  runAgentNow,
  socialReady,
} from './runner'
import {MAX_READ_AGAIN_HOURS} from './social/run'

// Try a run (B-336), in the agent page's header, in place of Run now and Read again: the app first reads what the
// run would read and what each action may do, and says whether the model would be asked; the model is asked only on
// the person's click. A practice sends nothing (what it proposes waits in To approve, nothing counts in its day), and
// its read point can stay where it was, so the same posts can be tried again.

/** What a run says, in words. */
export function runLine({result, detail}, t) {
  switch (result) {
    case 'done':
      return detail
    case 'nothing new':
      return t('Nothing new since its last run: the model was not asked.', {
        nsSeparator: '!!',
      })
    case 'running':
      return t('It is running now.')
    case 'off':
      return t('Not allowed: {{detail}}', {detail, nsSeparator: '!!'})
    default:
      return t('It failed: {{detail}}', {detail, nsSeparator: '!!'})
  }
}

/**
 * The message after a run that threw: the reason alone, as Activity shows it (B-273), not Electron's "Error invoking
 * remote method" before it.
 */
export const failedLine = (error, t) =>
  runLine({result: 'failed', detail: agentErrorText(error)}, t)

/** The hours typed to read again, as a whole number from 1 to MAX_READ_AGAIN_HOURS; empty: none (0); else null. */
export function hoursOf(text) {
  const value = String(text).trim()
  if (!value) return 0
  if (!/^[0-9]{1,2}$/.test(value)) return null
  const hours = Number(value)
  if (hours === 0) return 0
  return hours >= 1 && hours <= MAX_READ_AGAIN_HOURS ? hours : null
}

/** Why Try a run is off, or nothing. */
function buttonTitle({enabled, paused, waits}, t) {
  if (!enabled) return t('Turn the agent on first.')
  if (paused)
    return t('Every agent is paused: none acts until you resume them.', {
      nsSeparator: '!!',
    })
  if (waits === 'social')
    return t('Waits for Social to read the chain up to now.')
  if (waits === 'flips')
    return t('Waits for the node to give the identity and the epoch.')
  return undefined
}

/** What the check found it would read, each kind with its number, in words. */
export function readLines(found, t) {
  const read = found.read || {}
  return [
    [read.post, t('posts')],
    [read.answer, t('answers to it')],
    [read.tag, t('posts that tag it')],
    [read.like, t('likes to it')],
    [read.tip, t('tips to it')],
    [read.chat, t('conversations')],
    [found.own, t('of its own last posts')],
  ]
    .filter(([n]) => n > 0)
    .map(([n, what]) => `${n} ${what}`)
}

/**
 * Each Social action it holds, as it stands now: Alone, Ask me, past its limit today, or Off with the reason. A
 * practice puts each one that is not Off in To approve.
 */
export function actionLine({decision, reason}, practice, t) {
  if (decision === 'off')
    return t('Off ({{reason}})', {reason, nsSeparator: '!!'})
  if (practice) return t('to To approve (practice)')
  if (decision === 'alone') return t('Alone')
  if (reason === 'asks first') return t('Ask me')
  return t('not today: {{reason}}', {reason, nsSeparator: '!!'})
}

/**
 * The verdict of a check: whether the model would be asked and could do something, with the reason when not.
 * {asks, can, why}: `can` false when no action it holds may be done now (all Off, or past their limits outside a
 * practice).
 */
export function verdictOf(found, practice) {
  if (!found || found.result !== 'check') return null
  const usable = (found.actions || []).filter(({decision, reason}) => {
    if (decision === 'off') return false
    if (practice) return true
    return decision === 'alone' || reason === 'asks first'
  })
  if (!found.asks) return {asks: false, can: usable.length > 0, why: 'nothing'}
  if (!usable.length) return {asks: true, can: false, why: 'blocked'}
  return {asks: true, can: true, why: null}
}

/**
 * Whether Try a run runs an agent's Flips steps with its Social part asking the model nothing: outside a practice,
 * when that part has nothing to read or its check failed; never while it would ask the model with every action
 * blocked, nor while a run goes on.
 */
export function flipsWithoutModel({onSocial, practice, flips, verdict, found}) {
  return (
    onSocial &&
    !practice &&
    flips &&
    !(verdict && verdict.asks) &&
    !(found && found.result === 'running')
  )
}

function Verdict({verdict, t}) {
  if (!verdict) return null
  const good = verdict.asks && verdict.can
  let title = t('The model will be asked, and it can act.')
  let body = t(
    'Whether it does is its choice. Its answer, and its reason when it does nothing, show here and in Activity.'
  )
  if (verdict.why === 'nothing') {
    title = t('The model would not be asked: it has nothing to read.', {
      nsSeparator: '!!',
    })
    body = t(
      'Nothing new since its last run, and it holds no Post. Read again the last hours below, or give its Read all Social posts a fixed window.'
    )
  } else if (verdict.why === 'blocked') {
    title = t(
      'The model would be asked, but none of its actions can be done now.'
    )
    body = t(
      'Each one is Off or past its limit of the day (below). A practice puts them in To approve.'
    )
  }
  return (
    <Box
      p={4}
      borderRadius="md"
      bg={good ? 'green.010' : 'red.010'}
      color={good ? 'green.500' : 'red.500'}
    >
      <Text fontWeight={500}>{title}</Text>
      <Text color="brandGray.500">{body}</Text>
    </Box>
  )
}

/**
 * Try a run, in the agent page's header (B-336): for an agent that is on and holds a Social action or a Flips step.
 * It waits for Social to read the chain up to now (a Social agent), or for the identity and the epoch (Flips).
 */
export function TryRun({agent, paused, onDone}) {
  const {t} = useTranslation()
  const social = useSocial()
  const identity = useIdentityState()
  const epoch = useEpochState()
  const [isOpen, setIsOpen] = React.useState(false)
  const [practice, setPractice] = React.useState(true)
  const [keepPoint, setKeepPoint] = React.useState(true)
  const [hoursText, setHoursText] = React.useState('')
  const [found, setFound] = React.useState(null)
  const [checking, setChecking] = React.useState(false)
  const [isRunning, setIsRunning] = React.useState(false)
  const [line, setLine] = React.useState(null)
  const hours = hoursOf(hoursText)
  // The hours read again as the next check takes them (none while the field is wrong).
  const hoursRef = React.useRef(undefined)
  hoursRef.current = hours || undefined
  const onSocial = isSocialAgent(agent)

  // The check again whenever what it reads changes (its hours read again); the latest one only.
  const asked = React.useRef(0)
  const check = React.useCallback(
    async (readAgainHours) => {
      if (!onSocial) return
      asked.current += 1
      const mine = asked.current
      setChecking(true)
      let next
      try {
        next = await checkAgentRun(agent, social, t, {readAgainHours})
      } catch (error) {
        next = {result: 'failed', detail: agentErrorText(error)}
      }
      if (mine !== asked.current) return
      setFound(next)
      setChecking(false)
    },
    // The agent as saved and Social as read now.
    [agent, social, t, onSocial]
  )

  // A run going on (its schedule's) when the dialog opened: checked again until it ends.
  // The latest check, so that Social's updates do not restart the wait.
  const checkRef = React.useRef(check)
  checkRef.current = check
  React.useEffect(() => {
    if (!isOpen || !found || found.result !== 'running') return undefined
    const timer = setTimeout(() => checkRef.current(hoursRef.current), 5000)
    return () => clearTimeout(timer)
  }, [isOpen, found])

  if (!onSocial && !isFlipsAgent(agent)) return null
  let waits = null
  if (onSocial && !socialReady(social)) waits = 'social'
  else if (isFlipsAgent(agent) && !flipsReady({identity, epoch}))
    waits = 'flips'
  const verdict = verdictOf(found, practice)
  const flipsOnly = flipsWithoutModel({
    onSocial,
    practice,
    flips: isFlipsAgent(agent),
    verdict,
    found,
  })
  const canRun =
    !isRunning &&
    !checking &&
    hours !== null &&
    (!onSocial || (verdict && verdict.asks && verdict.can) || flipsOnly)

  const open = () => {
    setLine(null)
    setFound(null)
    // Each opening reads from its point: hours typed before are not kept.
    setHoursText('')
    setIsOpen(true)
    check(undefined)
  }

  const run = async () => {
    setIsRunning(true)
    let said
    try {
      said = runLine(
        await runAgentNow(agent, social, t, 'try', {
          // Its boxes are a Social agent's: an agent only in the Flips area runs as on its schedule.
          practice: onSocial && practice,
          keepPoint,
          readAgainHours: hours || undefined,
        }),
        t
      )
    } catch (error) {
      said = failedLine(error, t)
    } finally {
      setIsRunning(false)
    }
    setLine(said)
    onDone()
    // What a next try would read now (its point moved, its day counted).
    check(hours || undefined)
  }

  return (
    <>
      <SecondaryButton
        isDisabled={!agent.enabled || paused || waits !== null}
        title={buttonTitle({enabled: agent.enabled, paused, waits}, t)}
        onClick={open}
      >
        {t('Try a run…')}
      </SecondaryButton>
      <Dialog
        size="lg"
        title={t('Try a run of {{name}}', {name: agent.name})}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
      >
        <DialogBody>
          <Stack spacing={5}>
            <Text color="muted">
              {onSocial
                ? t(
                    'The app checks first. The model is asked only when you click Ask the model.'
                  )
                : t('Its Flips steps run now, as on its schedule.')}
            </Text>
            {onSocial && checking && !found && (
              <Text color="muted">{t('Checking…')}</Text>
            )}
            {onSocial && found && found.result !== 'check' && (
              <Text color="red.500">{runLine(found, t)}</Text>
            )}
            <Verdict verdict={verdict} t={t} />
            {verdict && (
              <Stack spacing={1}>
                <Text fontWeight={500}>{t('What it will read')}</Text>
                {readLines(found, t).length ? (
                  readLines(found, t).map((one) => <Text key={one}>{one}</Text>)
                ) : (
                  <Text color="muted">{t('Nothing')}</Text>
                )}
                {found.postsPassed > 0 && (
                  <Text color="muted">
                    {t('{{count}} more posts past its posts of the day', {
                      count: found.postsPassed,
                      nsSeparator: '!!',
                    })}
                  </Text>
                )}
                <Text color="muted">
                  {t(
                    'About {{characters}} characters sent, about {{tokens}} tokens',
                    {
                      characters: found.characters,
                      tokens: Math.ceil(found.characters / 4),
                    }
                  )}
                </Text>
              </Stack>
            )}
            {verdict && (
              <Stack spacing={1}>
                <Text fontWeight={500}>{t('What it may do')}</Text>
                {found.actions.map((one) => (
                  <Flex key={one.action} gap={3}>
                    <Text minW="40%">{actionName(one.action, t)}</Text>
                    <Text color="muted">{actionLine(one, practice, t)}</Text>
                  </Flex>
                ))}
              </Stack>
            )}
            {onSocial && (
              <Stack spacing={3} p={4} borderRadius="md" bg="gray.50">
                <Checkbox
                  isChecked={practice}
                  onChange={(e) => setPractice(e.target.checked)}
                >
                  {t('Practice: what it proposes goes to To approve', {
                    nsSeparator: '!!',
                  })}
                </Checkbox>
                <Checkbox
                  // Only a practice keeps it: a run that acts alone moves it (social/run.js).
                  isChecked={keepPoint && practice}
                  isDisabled={!practice}
                  onChange={(e) => setKeepPoint(e.target.checked)}
                >
                  {t('Keep its read point: its next run reads the same again', {
                    nsSeparator: '!!',
                  })}
                </Checkbox>
                <Flex align="center" gap={2} wrap="wrap">
                  <Text>{t('Read again the last')}</Text>
                  <Input
                    size="sm"
                    w="64px"
                    inputMode="numeric"
                    maxLength={2}
                    placeholder="0"
                    aria-label={t('Hours to read again, from 1 to 24')}
                    value={hoursText}
                    onChange={(e) => setHoursText(e.target.value)}
                    onBlur={() => hours !== null && check(hours || undefined)}
                    onKeyDown={(e) =>
                      e.key === 'Enter' && e.currentTarget.blur()
                    }
                  />
                  <Text>{t('hours (at most 24)')}</Text>
                </Flex>
                {practice && isFlipsAgent(agent) && (
                  <Text color="muted">
                    {t(
                      'A practice runs its Social part only: its Flips steps do not run.',
                      {
                        nsSeparator: '!!',
                      }
                    )}
                  </Text>
                )}
                {hours === null && (
                  <Text color="red.500">
                    {t('Hours to read again, from 1 to 24')}
                  </Text>
                )}
              </Stack>
            )}
            {line && (
              <Box p={4} borderRadius="md" borderWidth={1}>
                <Text fontWeight={500}>{t('Its run')}</Text>
                <Text whiteSpace="pre-wrap" wordBreak="break-word">
                  {line}
                </Text>
              </Box>
            )}
          </Stack>
        </DialogBody>
        <DialogFooter>
          <SecondaryButton onClick={() => setIsOpen(false)}>
            {t('Close')}
          </SecondaryButton>
          <PrimaryButton
            isDisabled={!canRun}
            isLoading={isRunning}
            onClick={run}
          >
            {onSocial && !flipsOnly ? t('Ask the model') : t('Run')}
          </PrimaryButton>
        </DialogFooter>
      </Dialog>
    </>
  )
}
