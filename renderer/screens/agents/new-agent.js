/* eslint-disable react/prop-types */
import * as React from 'react'
import NextLink from 'next/link'
import {useRouter} from 'next/router'
import {
  Box,
  Button,
  Flex,
  Heading,
  Link,
  SimpleGrid,
  Stack,
  Text,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {
  ErrorAlert,
  FormControlWithLabel,
  PageTitle,
} from '../../shared/components/components'
import {PrimaryButton, SecondaryButton} from '../../shared/components/button'
import {useSocial} from '../social/provider'
import {agentAppTexts, removeAgent, updateAgent} from '../settings/agent/api'
import {ActionsSection} from './actions-section'
import {AgentModel, NameField, goTo} from './agent-page'
import {LeaveDialog, toSave, useAgentDraft} from './agent-draft'
import {actionCatalog, actionsLine, heldText, runsLine} from './catalog'
import {drawsPictures} from './flip-story'
import {
  connectionOf,
  connectionsOf,
  jobHolder,
  jobSettings,
  jobsList,
  withJob,
} from './jobs'
import {agentNeeds} from './needs'
import {InstructionsSection, ScheduleSection} from './page-sections'
import {usePracticeTest} from './practice-run'
import {isOn} from './rights'
import {socialReady, socialState} from './runner'
import {tagName} from './social/tags'
import {TryPanel} from './try-panel'
import {useAgents} from './use-agents'

/** Where a missing need of the agent is set: the step of each tab of its page. */
const STEP_OF = {model: 1, job: 2, when: 2}

function Steps({step}) {
  const {t} = useTranslation()
  const names = [t('Job'), t('Model'), t('Settings'), t('Try it')]
  return (
    <SimpleGrid
      as="ol"
      columns={4}
      spacing={2}
      listStyleType="none"
      m={0}
      p={0}
    >
      {names.map((name, i) => (
        <Box
          as="li"
          key={name}
          aria-current={i === step ? 'step' : undefined}
          borderTopWidth={3}
          borderColor={i <= step ? 'blue.500' : 'gray.100'}
          pt={2}
          color={i === step ? undefined : 'muted'}
          fontWeight={i === step ? 500 : 400}
        >
          {`${i + 1}. ${name}`}
        </Box>
      ))}
    </SimpleGrid>
  )
}

/** A choice as a card: its title, and a line on it. */
function Choice({title, info, isPicked, isDisabled, onClick}) {
  return (
    <Button
      variant="outline"
      h="auto"
      p={4}
      justifyContent="flex-start"
      alignItems="flex-start"
      textAlign="left"
      whiteSpace="normal"
      borderWidth={isPicked ? 2 : 1}
      borderColor={isPicked ? 'blue.500' : 'gray.100'}
      aria-pressed={isPicked}
      isDisabled={isDisabled}
      onClick={onClick}
    >
      <Box>
        <Text fontWeight={500}>{title}</Text>
        <Text fontSize="sm" color="muted" fontWeight={400}>
          {info}
        </Text>
      </Box>
    </Button>
  )
}

function StepTitle({children}) {
  return (
    <Heading as="h2" fontSize="lg" fontWeight={500}>
      {children}
    </Heading>
  )
}

/** What the job may miss outside the agent: said, never a reason to stop. */
function Notes({agent}) {
  const {t} = useTranslation()
  const social = useSocial()
  // Its claimed name, once Social has read the chain (a private name given here is no tag).
  const noName =
    socialReady(social) && !tagName(socialState(social).names[social.me])
  const notes = [
    isOn(agent, 'readTags') &&
      noName &&
      t(
        'You have no profile name yet, so nobody can tag you: choose one in your Social profile.',
        {nsSeparator: '!!'}
      ),
    isOn(agent, 'flipPictures') &&
      !drawsPictures(agent) &&
      t(
        'Its service draws no pictures: choose an image model in its connection, on a service that has one.',
        {nsSeparator: '!!'}
      ),
  ].filter(Boolean)
  return notes.map((note) => (
    <Text key={note} color="orange.text">
      {note}
    </Text>
  ))
}

/**
 * New agent, in four steps: its job (jobs.js), its model, its settings, a try. The agent is added off as its job is
 * picked, for its key and its tries; leaving before the end asks whether to keep it.
 */
export function NewAgent() {
  const {t, i18n} = useTranslation()
  const router = useRouter()
  const {list, error: listError, run} = useAgents()
  const [id, setId] = React.useState(null)
  const [step, setStep] = React.useState(0)
  // The job picked, and its settings as it set them.
  const [picked, setPicked] = React.useState(null)
  const [isBusy, setIsBusy] = React.useState(false)
  const isDone = React.useRef(false)
  const top = React.useRef(null)
  const catalog = actionCatalog(t)

  const agents = list ? list.agents : []
  const others = agents.filter((one) => one.id !== id)
  const saved = agents.find((one) => one.id === id) || null
  const draft = useAgentDraft(id, saved)
  const {agent, change, current, discard} = draft
  const test = usePracticeTest(t, () => {}, id, current)
  const error = listError || draft.error

  const go = (next) => {
    setStep(next)
    top.current?.scrollIntoView({block: 'start'})
    top.current?.focus({preventScroll: true})
  }

  const pick = async (job) => {
    if (id && picked.job === job) {
      go(1)
      return
    }
    setIsBusy(true)
    const {suggestions} = await agentAppTexts().catch(() => ({}))
    const settings = jobSettings(job, {
      t,
      catalog,
      agents: others,
      suggestions,
      now: Date.now(),
    })
    if (id) await change((a) => withJob(a, settings, picked.settings))
    else {
      const [last] = connectionsOf(others)
      const added = await run(() =>
        updateAgent(null, () => ({
          ...settings,
          ...(last ? connectionOf(last) : {}),
        }))
      )
      if (!added?.savedId) {
        setIsBusy(false)
        return
      }
      setId(added.savedId)
    }
    setPicked({job, settings})
    setIsBusy(false)
    go(1)
  }

  const hasChanges = React.useCallback(
    () => id !== null && !isDone.current,
    [id]
  )
  /** Keeps the agent, on or off; true when it is. */
  const save = async (enabled) => {
    const {hasKey, ...edited} = current()
    const kept = await run(() =>
      updateAgent(id, (now) => ({...toSave(edited, now, Date.now()), enabled}))
    )
    if (kept) discard()
    return Boolean(kept)
  }
  const finish = async (enabled) => {
    setIsBusy(true)
    if (await save(enabled)) {
      isDone.current = true
      router.push(`/agents/view?id=${id}`)
    } else setIsBusy(false)
  }

  if (!list) return error ? <ErrorAlert>{error}</ErrorAlert> : null

  const needs = agent ? agentNeeds(agent, catalog, t) : []
  const sources = connectionsOf(others)
  return (
    <Stack
      spacing={6}
      w="full"
      maxW="3xl"
      pb={8}
      ref={top}
      tabIndex={-1}
      outline="none"
    >
      <LeaveDialog
        title={t('Keep this new agent?')}
        text={t('It is kept turned off, and you can finish it later.')}
        hasChanges={hasChanges}
        save={() => save(false)}
        discard={() => {
          discard()
          return run(() => removeAgent(id))
        }}
      />
      <Link as={NextLink} href="/agents" color="blue.500" fontSize="sm">
        {t('← Agents', {nsSeparator: '!!'})}
      </Link>
      <PageTitle mb={0}>{t('New agent')}</PageTitle>
      <Steps step={step} />
      {error && <ErrorAlert>{error}</ErrorAlert>}

      {step === 0 && (
        <Stack spacing={4}>
          <StepTitle>{t('What should it do for you?')}</StepTitle>
          <SimpleGrid columns={2} spacing={3}>
            {jobsList(t).map((job) => {
              const holder = jobHolder(job.id, others)
              return (
                <Choice
                  key={job.id}
                  title={job.title}
                  info={holder ? heldText('answerFlip', holder, t) : job.info}
                  isPicked={picked?.job === job.id}
                  isDisabled={isBusy || Boolean(holder)}
                  onClick={() => pick(job.id)}
                />
              )
            })}
          </SimpleGrid>
          <Text color="muted">
            {t(
              'Each job asks you before it publishes anything. You can change all of it.'
            )}
          </Text>
        </Stack>
      )}

      {agent && step === 1 && (
        <Stack spacing={5}>
          <StepTitle>{t('Which model does the work?')}</StepTitle>
          {sources.length > 0 && (
            <SimpleGrid columns={2} spacing={3}>
              {sources.map((one) => (
                <Choice
                  key={one.id}
                  title={one.model}
                  info={t('Used by {{name}}', {name: one.name})}
                  isPicked={
                    JSON.stringify(connectionOf(one)) ===
                    JSON.stringify(connectionOf(agent))
                  }
                  onClick={() =>
                    change((a) => ({
                      ...a,
                      ...connectionOf(one),
                      // Both follow the service (model-section.js).
                      effort: '',
                      postPictures:
                        one.provider === 'anthropic' ? 'send' : 'say',
                    }))
                  }
                />
              ))}
            </SimpleGrid>
          )}
          <AgentModel
            agent={agent}
            keychain={list.keychain}
            run={run}
            onChange={change}
          />
          <Notes agent={agent} />
        </Stack>
      )}

      {agent && step === 2 && (
        <Stack spacing={8}>
          <FormControlWithLabel label={t('Name')}>
            <NameField
              value={agent.name}
              onSave={(name) => change((a) => ({...a, name}))}
            />
          </FormControlWithLabel>
          <InstructionsSection agent={agent} onChange={change} />
          <ActionsSection
            agent={agent}
            agents={agents}
            catalog={catalog}
            onChange={change}
          />
          <ScheduleSection agent={agent} onChange={change} />
        </Stack>
      )}

      {agent && step === 3 && (
        <Stack spacing={5}>
          <Text>
            {`${runsLine(agent, t, i18n.language)} · ${actionsLine(
              agent,
              catalog.filter(({kind}) => kind !== 'read'),
              t
            )}`}
          </Text>
          <Notes agent={agent} />
          <TryPanel
            agent={agent}
            test={test}
            onDone={() => {}}
            onFix={(target) => {
              go(2)
              // Once the step shows.
              requestAnimationFrame(() => goTo(target))
            }}
          />
          {needs.length > 0 && (
            <Stack spacing={1} p={4} bg="orange.010" borderRadius="md">
              <Text fontWeight={500}>{t('Before it can work')}</Text>
              {needs.map(({tab, text}) => (
                <Button
                  key={text}
                  variant="link"
                  color="orange.text"
                  fontWeight={400}
                  whiteSpace="normal"
                  textAlign="left"
                  alignSelf="flex-start"
                  onClick={() => go(STEP_OF[tab])}
                >
                  {text}
                </Button>
              ))}
            </Stack>
          )}
          {list.paused && (
            <Text color="muted">
              {t('Every agent is paused: none acts until you resume them.', {
                nsSeparator: '!!',
              })}
            </Text>
          )}
        </Stack>
      )}

      {agent && step > 0 && (
        <Flex justify="space-between" gap={2}>
          <SecondaryButton onClick={() => go(step - 1)}>
            {t('Back')}
          </SecondaryButton>
          {step < 3 ? (
            <PrimaryButton onClick={() => go(step + 1)}>
              {t('Next')}
            </PrimaryButton>
          ) : (
            <Flex gap={2}>
              <SecondaryButton
                isDisabled={isBusy}
                onClick={() => finish(false)}
              >
                {t('Save, turned off')}
              </SecondaryButton>
              <PrimaryButton
                isDisabled={isBusy || needs.length > 0}
                onClick={() => finish(true)}
              >
                {t('Save and turn on')}
              </PrimaryButton>
            </Flex>
          )}
        </Flex>
      )}
    </Stack>
  )
}
