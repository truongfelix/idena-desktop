/* eslint-disable react/prop-types */
import * as React from 'react'
import {useTranslation} from 'react-i18next'
import {Box, Button, Flex, Heading, Stack, Text} from '@chakra-ui/react'
import {Select} from '../../shared/components/components'
import {PrimaryButton, SecondaryButton} from '../../shared/components/button'
import {useSocial} from '../social/provider'
import {agentErrorText, writeFlipStory} from '../settings/agent/api'
import {runEndText} from '../settings/agent/activity-section'
import {PracticeReports} from '../settings/agent/model-section'
import {useIdentityState} from '../../shared/providers/identity-context'
import {useEpochState} from '../../shared/providers/epoch-context'
import {actionName} from './catalog'
import {flipsDeps} from './flips/execute'
import {isOn} from './rights'
import {rowDomId, MAX_TEXT_DOM_ID} from './actions-section'
import {INSTRUCTIONS_DOM_ID} from './page-sections'
import {
  checkAgentRun,
  flipsReady,
  isFlipsAgent,
  isSocialAgent,
  runAgentNow,
  socialReady,
  tryAgent,
} from './runner'
import {MAX_READ_AGAIN_HOURS} from './social/run'

// Try it, beside the settings of an agent's page: what the agent would do with them as they are there, saved or not,
// on or off. The model is asked on the person's click, on real posts (Social), two keywords (flip stories) or the
// practice flips (the validation), and its answer is shown; nothing is sent, counted or kept. Each result leads to the
// setting that changes it. Run now, below, is a real run of the agent as saved.

/** How many of the posts left out are named. */
const LEFT_OUT_SHOWN = 5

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

/** Why a proposal would not be done, in words, or null (social/run.js triedRun). */
export function whyNotText({why, long, reason}, t) {
  switch (why) {
    case null:
      return null
    case 'long':
      return t('Not done: {{length}} characters, at most {{most}}', {
        ...long,
        nsSeparator: '!!',
      })
    case 'who':
      return t('not done: outside its criteria', {nsSeparator: '!!'})
    case 'author':
      return t('not done: once per author', {nsSeparator: '!!'})
    case 'first':
      return t('not done: they did not write to it first', {nsSeparator: '!!'})
    case 'limit':
      return t('Not done: past its limit a day', {nsSeparator: '!!'})
    default:
      return t('not done: {{reason}}', {reason, nsSeparator: '!!'})
  }
}

/** The read action whose criteria left an item out (social/digest.js `who`). */
const READ_OF = {
  posts: 'readPosts',
  notifications: 'readNotifications',
  messages: 'readMessages',
  tags: 'readTags',
}

/** Where a result leads: [label, the id of the setting on the page]. */
export function fixesOf({action, why, text}, t) {
  if (why === 'long') return [[t('Change it'), MAX_TEXT_DOM_ID]]
  if (['who', 'author', 'first', 'limit'].includes(why))
    return [[t('Change it'), rowDomId(action)]]
  if (why) return []
  return [
    text && [t('Too long'), MAX_TEXT_DOM_ID],
    action !== 'post' && [t('Wrong person'), rowDomId(action)],
    [t('Say it otherwise'), INSTRUCTIONS_DOM_ID],
  ].filter(Boolean)
}

function Fix({label, onClick}) {
  return (
    <Button size="sm" variant="outline" borderRadius="full" onClick={onClick}>
      {label}
    </Button>
  )
}

function Card({children}) {
  return (
    <Stack
      as="article"
      spacing={2}
      p={4}
      bg="surface"
      borderWidth={1}
      borderColor="gray.100"
      borderRadius="md"
      wordBreak="break-word"
    >
      {children}
    </Stack>
  )
}

function Said({name, said}) {
  if (!name) return null
  return (
    <Text
      fontSize="sm"
      color="muted"
      pl={2}
      borderLeftWidth={2}
      borderColor="gray.100"
      noOfLines={4}
    >
      {said ? `${name} · ${said}` : name}
    </Text>
  )
}

function Tried({tried, onFix}) {
  const {t} = useTranslation()
  if (!tried) return null
  if (tried.result !== 'tried')
    return (
      <Text color="red.text">
        {runEndText({decision: tried.result, detail: tried.detail}, t)}
      </Text>
    )
  return (
    <Stack spacing={3}>
      {!tried.asked && (
        <Text>
          {t('Nothing to read there: the model was not asked.', {
            nsSeparator: '!!',
          })}
        </Text>
      )}
      {tried.asked && !tried.proposals.length && (
        <Text>
          {tried.note
            ? t('The model proposed nothing: “{{note}}”', {
                note: tried.note,
                nsSeparator: '!!',
              })
            : t('The model proposed nothing.')}
        </Text>
      )}
      {tried.proposals.map((one, i) => {
        const why = whyNotText(one, t)
        return (
          <Card key={i}>
            <Text fontSize="sm" fontWeight={500}>
              {actionName(one.action, t) || one.action}
            </Text>
            <Said name={one.name} said={one.said} />
            {one.text && <Text whiteSpace="pre-line">{one.text}</Text>}
            {why && (
              <Text fontSize="sm" color="orange.text">
                {why}
              </Text>
            )}
            <Flex gap={2} wrap="wrap">
              {fixesOf(one, t).map(([label, target]) => (
                <Fix key={target} label={label} onClick={() => onFix(target)} />
              ))}
            </Flex>
          </Card>
        )
      })}
      {tried.leftOut.length > 0 && (
        <Text fontWeight={500}>
          {t('Not read: outside its criteria', {nsSeparator: '!!'})}
          {` · ${tried.leftOut.length}`}
        </Text>
      )}
      {tried.leftOut.slice(0, LEFT_OUT_SHOWN).map((one, i) => (
        <Card key={i}>
          <Said name={one.name} said={one.said} />
          <Flex>
            <Fix
              label={t('Change it')}
              onClick={() => onFix(rowDomId(READ_OF[one.kind]))}
            />
          </Flex>
        </Card>
      ))}
    </Stack>
  )
}

/** Its Social actions, on the posts of the last day or those since its last run. */
function TrySocial({agent, isReady, social, onFix, onDone}) {
  const {t} = useTranslation()
  const [hours, setHours] = React.useState(MAX_READ_AGAIN_HOURS)
  const [found, setFound] = React.useState(null)
  const [tried, setTried] = React.useState(null)
  const [isAsking, setIsAsking] = React.useState(false)
  const socialRef = React.useRef(social)
  socialRef.current = social

  // What it would read, again at each change of its settings; the model is not asked.
  React.useEffect(() => {
    if (!isReady) return undefined
    let live = true
    const timer = setTimeout(
      () =>
        checkAgentRun(agent, socialRef.current, t, {readAgainHours: hours})
          .catch(() => null)
          .then((next) => live && setFound(next)),
      300
    )
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [agent, hours, isReady, t])

  const reads = found && found.result === 'check' ? readLines(found, t) : []
  return (
    <Stack spacing={3}>
      <Select
        aria-label={t('What it reads')}
        value={hours}
        onChange={(e) => setHours(Number(e.target.value))}
      >
        <option value={MAX_READ_AGAIN_HOURS}>
          {t('What came in the last 24 hours')}
        </option>
        <option value={0}>{t('What came since its last run')}</option>
      </Select>
      {!isReady && (
        <Text color="muted">
          {t('Waits for Social to read the chain up to now.')}
        </Text>
      )}
      {found && found.result === 'check' && (
        <Text fontSize="sm" color="muted">
          {[
            reads.join(', ') || t('Nothing', {nsSeparator: '!!'}),
            t('about {{tokens}} tokens', {
              tokens: Math.ceil(found.characters / 4),
            }),
          ].join(' · ')}
        </Text>
      )}
      <Flex>
        <PrimaryButton
          isDisabled={!isReady || !agent.model}
          isLoading={isAsking}
          onClick={async () => {
            setIsAsking(true)
            try {
              setTried(
                await tryAgent(agent, social, t, {readAgainHours: hours})
              )
            } catch (error) {
              setTried({result: 'failed', detail: agentErrorText(error)})
            } finally {
              setIsAsking(false)
              onDone()
            }
          }}
        >
          {tried ? t('Try again') : t('Try it')}
        </PrimaryButton>
      </Flex>
      <Tried tried={tried} onFix={onFix} />
    </Stack>
  )
}

/** The keywords' numbers in the app's list, for a try without a keyword pair of one's own. */
const KEYWORDS = 3000
const anyPair = () => {
  const first = Math.floor(Math.random() * KEYWORDS)
  return {words: [first, (first + 1 + Math.floor(KEYWORDS / 2)) % KEYWORDS]}
}

/** Its flip stories: one, for a keyword pair of the person's, or two keywords of the list. No draft is made. */
function TryStory({agent, identity, onFix, onDone}) {
  const {t} = useTranslation()
  const [state, setState] = React.useState({})
  const write = async () => {
    setState((now) => ({...now, isAsking: true}))
    try {
      const [pair = anyPair()] = identity?.flipKeyWordPairs || []
      const words = (await flipsDeps({t}).loadWords(pair)).map(
        ({name, desc}) => ({name, desc})
      )
      const {stories} = await writeFlipStory(agent.id, {
        words,
        parts: ['story', 'prompts'],
        notThese: [],
        draft: agent,
      })
      setState({words, story: stories[0]})
    } catch (error) {
      setState({error: agentErrorText(error)})
    }
    onDone()
  }
  const {words: shownWords, story, error, isAsking} = state
  return (
    <Stack spacing={3}>
      <Flex>
        <PrimaryButton
          isDisabled={!agent.model}
          isLoading={isAsking}
          onClick={write}
        >
          {story ? t('Try again') : t('Write a story')}
        </PrimaryButton>
      </Flex>
      {error && (
        <Text color="red.text">
          {t('It failed: {{detail}}', {detail: error, nsSeparator: '!!'})}
        </Text>
      )}
      {story && (
        <Card>
          <Text fontSize="sm" color="muted">
            {shownWords.map(({name}) => name).join(' / ')}
          </Text>
          <Text fontWeight={500}>{story.title}</Text>
          <Text whiteSpace="pre-line">{story.story}</Text>
          <Flex>
            <Fix
              label={t('Say it otherwise')}
              onClick={() => onFix(INSTRUCTIONS_DOM_ID)}
            />
          </Flex>
        </Card>
      )}
    </Stack>
  )
}

/** Its answers in the validation, on the 15 practice flips. */
function TryValidation({agent, test}) {
  const {t} = useTranslation()
  return (
    <Stack spacing={3}>
      <Flex>
        {test.isRunning ? (
          <SecondaryButton onClick={test.stop}>
            {t('Stop the test')}
          </SecondaryButton>
        ) : (
          <PrimaryButton isDisabled={!agent.model} onClick={test.start}>
            {t('Test on the practice flips')}
          </PrimaryButton>
        )}
      </Flex>
      <Text color="muted">{test.line}</Text>
      <PracticeReports reports={test.reports} />
    </Stack>
  )
}

/** Why a real run cannot start now, or null. */
export function runWaits({enabled, paused, isDirty, socialOk, flipsOk}, t) {
  if (isDirty) return t('Save your changes first.')
  if (!enabled) return t('Turn the agent on first.')
  if (paused)
    return t('Every agent is paused: none acts until you resume them.', {
      nsSeparator: '!!',
    })
  if (!socialOk) return t('Waits for Social to read the chain up to now.')
  if (!flipsOk)
    return t('Waits for the node to give the identity and the epoch.')
  return null
}

/** Run now: the agent as saved, at its levels. */
function RunNow({agent, paused, isDirty, social, isSocialReady, onDone}) {
  const {t} = useTranslation()
  const identity = useIdentityState()
  const epoch = useEpochState()
  const [said, setSaid] = React.useState(null)
  const [isRunning, setIsRunning] = React.useState(false)
  const waits = runWaits(
    {
      enabled: agent.enabled,
      paused,
      isDirty,
      socialOk: !isSocialAgent(agent) || isSocialReady,
      flipsOk: !isFlipsAgent(agent) || flipsReady({identity, epoch}),
    },
    t
  )
  return (
    <Stack spacing={2} pt={4} borderTopWidth={1} borderColor="gray.100">
      <Flex>
        <SecondaryButton
          isDisabled={waits !== null}
          isLoading={isRunning}
          onClick={async () => {
            setIsRunning(true)
            const {result, detail} = await runAgentNow(agent, social, t).catch(
              (error) => ({result: 'failed', detail: agentErrorText(error)})
            )
            setSaid(
              result === 'running'
                ? t('It is running now.')
                : runEndText({decision: result, detail}, t)
            )
            setIsRunning(false)
            onDone()
          }}
        >
          {t('Run now')}
        </SecondaryButton>
      </Flex>
      <Text fontSize="sm" color="muted">
        {waits ||
          t(
            'A real run: what it does alone is sent, what it asks first waits in To approve.',
            {nsSeparator: '!!'}
          )}
      </Text>
      {said && (
        <Text whiteSpace="pre-line" wordBreak="break-word" role="status">
          {said}
        </Text>
      )}
    </Stack>
  )
}

/**
 * `agent` as edited on the page, `test` its practice test (practice-run.js), `onFix(id)` leads to the setting with that
 * id on the page, `onDone` after each question (Activity has new lines); `canRun` offers Run now (not to a new agent).
 */
export function TryPanel({
  agent,
  paused,
  isDirty,
  canRun = false,
  test,
  onFix,
  onDone,
}) {
  const {t} = useTranslation()
  const social = useSocial()
  const identity = useIdentityState()
  const onSocial = isSocialAgent(agent)
  const isSocialReady = socialReady(social)
  const parts = [
    onSocial && [
      t('Social'),
      <TrySocial
        key="social"
        agent={agent}
        isReady={isSocialReady}
        social={social}
        onFix={onFix}
        onDone={onDone}
      />,
    ],
    isOn(agent, 'flipStory') && [
      t('Flips'),
      <TryStory
        key="flips"
        agent={agent}
        identity={identity}
        onFix={onFix}
        onDone={onDone}
      />,
    ],
    (isOn(agent, 'answerFlip') || isOn(agent, 'report')) && [
      t('Validation'),
      <TryValidation key="validation" agent={agent} test={test} />,
    ],
  ].filter(Boolean)
  return (
    <Stack
      as="section"
      aria-label={t('Try it')}
      spacing={4}
      p={5}
      bg="gray.50"
      borderRadius="lg"
    >
      <Box>
        <Heading as="h2" fontSize="lg" fontWeight={500} mb={1}>
          {t('Try it')}
        </Heading>
        <Text fontSize="sm" color="muted">
          {parts.length
            ? t(
                'With the settings as they are here, saved or not. The model is asked; nothing is sent.',
                {nsSeparator: '!!'}
              )
            : t('Give it something to do.')}
        </Text>
      </Box>
      {parts.map(([title, content]) => (
        <Stack key={title} spacing={3}>
          {parts.length > 1 && (
            <Heading as="h3" fontSize="md" fontWeight={500}>
              {title}
            </Heading>
          )}
          {content}
        </Stack>
      ))}
      {canRun && (onSocial || isFlipsAgent(agent)) && (
        <RunNow
          agent={agent}
          paused={paused}
          isDirty={isDirty}
          social={social}
          isSocialReady={isSocialReady}
          onDone={onDone}
        />
      )}
    </Stack>
  )
}
