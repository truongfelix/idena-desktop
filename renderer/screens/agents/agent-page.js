/* eslint-disable react/prop-types */
import * as React from 'react'
import NextLink from 'next/link'
import {useRouter} from 'next/router'
import {
  Box,
  Button,
  Flex,
  Grid,
  Link,
  Stack,
  Switch,
  Text,
  VisuallyHidden,
} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {
  Dialog,
  DialogBody,
  DialogFooter,
  ErrorAlert,
  Input,
} from '../../shared/components/components'
import {PrimaryButton, SecondaryButton} from '../../shared/components/button'
import {
  agentActivity,
  clearAgentActivity,
  clearServiceKey,
  removeAgent,
  setServiceKey,
  updateAgent,
} from '../settings/agent/api'
import {usePracticeTest} from './practice-run'
import {ModelSection} from '../settings/agent/model-section'
import {ReportRulesSection} from '../settings/agent/report-rules-section'
import {ActivitySection} from '../settings/agent/activity-section'
import {ActionsSection} from './actions-section'
import {AppPartSection} from './app-part-section'
import {saveAgentFile} from './agent-file'
import {AgentBadge} from './agents-list'
import {actionCatalog, actionsLine, runsLine} from './catalog'
import {agentNeeds} from './needs'
import {LeaveDialog, toSave, useAgentDraft} from './agent-draft'
import {copyOf} from './rights'
import {useAgents} from './use-agents'
import {InstructionsSection, ScheduleSection, useDraft} from './page-sections'
import {TryPanel} from './try-panel'

export function NameField({value, onSave}) {
  const {t} = useTranslation()
  const [draft, setDraft] = useDraft(value)
  const save = (e) => {
    const next = e.currentTarget.value.trim()
    if (next && next !== value) onSave(next)
    else setDraft(value)
  }
  return (
    <Input
      aria-label={t('Name')}
      value={draft}
      maxLength={60}
      fontSize="xl"
      fontWeight={500}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      // Enter leaves the field: its blur saves, once.
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )
}

/** Delete, in the page's header (B-253), with its confirmation. */
function DeleteAgent({agent, onRemove}) {
  const {t} = useTranslation()
  const [isOpen, setIsOpen] = React.useState(false)
  return (
    <>
      <SecondaryButton color="red.text" onClick={() => setIsOpen(true)}>
        {t('Delete')}
      </SecondaryButton>
      <Dialog
        title={t('Delete {{name}}?', {name: agent.name})}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
      >
        <DialogBody>
          <Text>
            {t(
              'Its instructions, actions and settings are deleted. The key of its service stays for the other agents.'
            )}
          </Text>
        </DialogBody>
        <DialogFooter>
          <SecondaryButton onClick={() => setIsOpen(false)}>
            {t('Cancel')}
          </SecondaryButton>
          <PrimaryButton
            colorScheme="red"
            onClick={() => {
              setIsOpen(false)
              onRemove()
            }}
          >
            {t('Delete the agent')}
          </PrimaryButton>
        </DialogFooter>
      </Dialog>
    </>
  )
}

/** The attributes of the tab panel `name`, hidden while another is open. */
const panelOf = (name, tab) => ({
  role: 'tabpanel',
  id: `agent-panel-${name}`,
  'aria-labelledby': `agent-tab-${name}`,
  hidden: tab !== name,
  ...(tab === name ? {} : {display: 'none'}),
})

/** What the agent still needs, or that it is ready; each line opens the tab that sets it. */
function Readiness({needs, enabled, onOpen}) {
  const {t} = useTranslation()
  if (!needs.length)
    return (
      <Text color="green.text">
        {enabled
          ? t('It is on.')
          : t('Ready: turn it on when you like.', {nsSeparator: '!!'})}
      </Text>
    )
  return (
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
          onClick={() => onOpen(tab)}
        >
          {text}
        </Button>
      ))}
    </Stack>
  )
}

/** Leads to the setting with the DOM id `id`: shown, focused (its first field when it is a block). */
export function goTo(id) {
  const box = document.getElementById(id)
  if (!box) return
  box.scrollIntoView({block: 'center'})
  const field = box.matches('textarea, input')
    ? box
    : box.querySelector('input:not([type=checkbox])')
  ;(field || box).focus({preventScroll: true})
}

/** The connection of the agent as edited, on its page and as it is made. `run` runs a write (use-agents.js). */
export function AgentModel({agent, keychain, run, onChange}) {
  const {t} = useTranslation()
  const {id, provider, address, hasKey} = agent
  // The key is kept at once, for the service as the page shows it; the edited agent then knows it has one.
  const withKey = (call) =>
    run(call).then((done) => {
      if (done) onChange((a) => a)
      return Boolean(done)
    })
  return (
    <ModelSection
      title={t('Connection')}
      status={{settings: agent, keychain, hasKey, keyElsewhere: false}}
      onChange={onChange}
      onSetKey={(key) =>
        withKey(() => setServiceKey(id, key, {provider, address}))
      }
      onClearKey={() => withKey(() => clearServiceKey(id, {provider, address}))}
      info={t(
        "Where the model runs. On this computer, nothing leaves it; a service is sent what the agent reads, and nothing else. One key per service, kept in this computer's keychain and shared by the agents that use that service.",
        {nsSeparator: '!!'}
      )}
    />
  )
}

/**
 * One agent's page: its name, its switch and what it still needs, then its settings in tabs (Job, When, Model) with
 * Try it beside them, and its Activity. Changes are kept on the page until Save (agent-draft.js); the switch, the key
 * and Delete act at once.
 */
export function AgentPage({id}) {
  const {t, i18n} = useTranslation()
  const router = useRouter()
  const {list, error: listError, run} = useAgents()
  const [activity, setActivity] = React.useState([])
  const [tab, setTab] = React.useState('job')
  // A field being typed in, not left yet: Save is there already (its click leaves the field, which keeps its text).
  const [isTyping, setIsTyping] = React.useState(false)
  const [isSaving, setIsSaving] = React.useState(false)
  const catalog = actionCatalog(t)
  const refreshActivity = React.useCallback(
    () => agentActivity(id).then(setActivity, () => {}),
    [id]
  )
  React.useEffect(() => {
    refreshActivity()
  }, [refreshActivity, list])

  const saved = (list && list.agents.find((a) => a.id === id)) || null
  const draft = useAgentDraft(id, saved)
  const {agent, isDirty, change, current, discard, hasChanges} = draft
  const test = usePracticeTest(t, refreshActivity, id, current)
  const error = listError || draft.error

  const save = React.useCallback(async () => {
    const {hasKey, ...edited} = current()
    setIsSaving(true)
    const done = await run(() =>
      updateAgent(id, (now) => toSave(edited, now, Date.now()))
    )
    setIsSaving(false)
    if (done) discard()
    return Boolean(done)
  }, [current, discard, id, run])

  const back = (
    <Link as={NextLink} href="/agents" color="blue.500" fontSize="sm">
      {t('← Agents', {nsSeparator: '!!'})}
    </Link>
  )
  if (!list) return error ? <ErrorAlert>{error}</ErrorAlert> : null
  if (!agent)
    return (
      <Stack spacing={4}>
        {back}
        <Text color="muted">{t('This agent was removed.')}</Text>
      </Stack>
    )

  const needs = agentNeeds(agent, catalog, t)
  const saveFirst = isDirty ? t('Save your changes first.') : undefined
  let switchTitle = saveFirst
  if (!switchTitle && needs.length) switchTitle = needs[0].text
  const tabs = [
    ['job', t('Job')],
    ['when', t('When it runs')],
    ['model', t('Model')],
    ['activity', t('Activity')],
  ]

  return (
    <Stack
      spacing={5}
      w="full"
      maxW="6xl"
      pb={8}
      onInput={(e) =>
        e.target.closest('[data-edits]') &&
        e.target.type !== 'password' &&
        setIsTyping(true)
      }
      onBlur={() => setIsTyping(false)}
    >
      <LeaveDialog hasChanges={hasChanges} save={save} discard={discard} />
      {back}
      <Flex justify="space-between" align="center" gap={4} data-edits>
        <Flex gap={3} align="center" flex={1} minW={0}>
          <AgentBadge name={agent.name} size={12} />
          <Box flex={1} maxW="md">
            <VisuallyHidden as="h1">{agent.name}</VisuallyHidden>
            <NameField
              value={agent.name}
              onSave={(name) => change((a) => ({...a, name}))}
            />
          </Box>
        </Flex>
        <Flex gap={2} align="center" flexShrink={0}>
          <SecondaryButton
            isDisabled={isDirty}
            title={saveFirst}
            onClick={async () => {
              const added = await run(() =>
                updateAgent(null, () =>
                  copyOf(saved, t('{{name}} (copy)', {name: saved.name}))
                )
              )
              if (added?.savedId)
                router.push(`/agents/view?id=${added.savedId}`)
            }}
          >
            {t('Duplicate')}
          </SecondaryButton>
          <SecondaryButton
            isDisabled={isDirty}
            title={saveFirst}
            onClick={() =>
              run(() => saveAgentFile(id)).then(() => refreshActivity())
            }
          >
            {t('Export')}
          </SecondaryButton>
          <DeleteAgent
            agent={agent}
            onRemove={async () => {
              discard()
              if (await run(() => removeAgent(id))) router.push('/agents')
            }}
          />
          <Box title={agent.enabled ? undefined : switchTitle}>
            <Switch
              size="lg"
              aria-label={t('{{name}} on', {name: agent.name})}
              isChecked={agent.enabled}
              // Turned off at any time; turned on as saved, once it has what it needs.
              isDisabled={!agent.enabled && Boolean(switchTitle)}
              onChange={(e) => {
                const enabled = e.target.checked
                run(() => updateAgent(id, (a) => ({...a, enabled})))
              }}
            />
          </Box>
        </Flex>
      </Flex>
      <Text noOfLines={3}>
        {`${runsLine(agent, t, i18n.language)} · ${actionsLine(
          agent,
          catalog.filter(({kind}) => kind !== 'read'),
          t
        )}`}
      </Text>
      <Readiness needs={needs} enabled={agent.enabled} onOpen={setTab} />
      {list.paused && (
        <Text color="muted">
          {t('Every agent is paused: none acts until you resume them.', {
            nsSeparator: '!!',
          })}
        </Text>
      )}
      {error && <ErrorAlert>{error}</ErrorAlert>}
      <Flex
        position="sticky"
        top={-6}
        zIndex="docked"
        bg="surface"
        borderBottomWidth={1}
        borderColor="gray.100"
        justify="space-between"
        align="center"
        gap={4}
        minH={14}
      >
        <Flex role="tablist" aria-label={agent.name} gap={1}>
          {tabs.map(([name, label]) => (
            <Button
              key={name}
              role="tab"
              id={`agent-tab-${name}`}
              aria-selected={tab === name}
              aria-controls={`agent-panel-${name}`}
              variant="ghost"
              size="sm"
              colorScheme={tab === name ? 'blue' : 'gray'}
              borderRadius={0}
              _hover={{bg: 'gray.50'}}
              _active={{bg: 'gray.50'}}
              borderBottomWidth={2}
              borderColor={tab === name ? 'blue.500' : 'transparent'}
              onClick={() => {
                setTab(name)
                if (name === 'activity') refreshActivity()
              }}
            >
              {label}
            </Button>
          ))}
        </Flex>
        {(isDirty || isTyping) && (
          <Flex gap={2} align="center">
            <Text color="muted" fontSize="sm">
              {t('Not saved')}
            </Text>
            <SecondaryButton size="sm" onClick={discard}>
              {t('Discard')}
            </SecondaryButton>
            <PrimaryButton size="sm" isLoading={isSaving} onClick={save}>
              {t('Save')}
            </PrimaryButton>
          </Flex>
        )}
      </Flex>
      {/* Hidden, not unmounted: what is typed in a tab (a key not saved yet) and a running test stay. */}
      <Grid
        hidden={tab === 'activity'}
        display={tab === 'activity' ? 'none' : 'grid'}
        templateColumns="minmax(0, 1.35fr) minmax(0, 1fr)"
        columnGap={8}
        alignItems="start"
      >
        <Box data-edits>
          <Stack spacing={8} {...panelOf('job', tab)}>
            <InstructionsSection agent={agent} onChange={change} />
            <ActionsSection
              // Another agent's page opens on its own actions, its editors closed.
              key={agent.id}
              agent={agent}
              agents={list.agents}
              catalog={catalog}
              onChange={change}
            />
            {(agent.actions.report || agent.actions.flipJudge) && (
              <ReportRulesSection settings={agent} onChange={change} />
            )}
            <AppPartSection
              key={`part-${agent.id}`}
              agent={agent}
              onChange={change}
            />
          </Stack>
          <Box {...panelOf('when', tab)}>
            <ScheduleSection agent={agent} onChange={change} />
          </Box>
          <Box {...panelOf('model', tab)}>
            <AgentModel
              agent={agent}
              keychain={list.keychain}
              run={run}
              onChange={change}
            />
          </Box>
        </Box>
        <TryPanel
          agent={agent}
          paused={list.paused}
          isDirty={isDirty}
          canRun
          test={test}
          onDone={refreshActivity}
          onFix={(target) => {
            setTab('job')
            // Once the tab shows.
            requestAnimationFrame(() => goTo(target))
          }}
        />
      </Grid>
      <Box {...panelOf('activity', tab)}>
        <ActivitySection
          activity={activity}
          onClear={() =>
            run(() => clearAgentActivity(id)).then(refreshActivity)
          }
        />
      </Box>
    </Stack>
  )
}
