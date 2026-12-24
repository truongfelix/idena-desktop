/* eslint-disable react/prop-types */
import * as React from 'react'
import {Box, Flex, Heading, Stack, Text} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {HDivider} from '../../shared/components/components'
import {InfoTip} from '../../shared/components/info-tip'
import {partOf, useAppTexts} from './app-texts'
import {SettingsSection} from '../settings/components'
import {
  SINGLE_HOLDER,
  heldBy,
  heldText,
  levelLabel,
  spendsAlone,
} from './catalog'
import {NumberField} from './limit-fields'
import {drawsPictures} from './flip-story'
import {ReadRow} from './read-row'
import {DoRow} from './do-row'
import {nothingToActOn} from './page-sections'
import {AddAction} from './add-action'
import {aloneWithoutLimit} from './needs'
import {isOn, rowOf, withLevels, withRow} from './rights'

/** The longest text a person may set (main/agent/settings.js MAX_TEXT_LIMIT). */
const MAX_TEXT_LIMIT = 10000

/** The block of an action on the page, for Try it to lead there. */
export const rowDomId = (id) => `agent-action-${id}`
export const MAX_TEXT_DOM_ID = 'agent-max-text'

/**
 * "What it may do": only the rights the agent has, what it reads and what it does, each with its own settings; the
 * others wait under Add an action. One set to Off stays in place until the page is left, so a wrong click is undone
 * where it was made.
 */
export function ActionsSection({agent, agents, catalog, onChange}) {
  const {t} = useTranslation()
  const texts = useAppTexts(
    ['post', 'reply', 'like', 'message', 'tip'].filter((id) => isOn(agent, id))
  )
  const shown = React.useRef(new Set())
  const held = catalog.filter(({id}) => isOn(agent, id))
  held.forEach(({id}) => shown.current.add(id))
  // One kept Off by an older file still keeps any other agent from having it: shown, to be taken out.
  const keptOff = (id) =>
    SINGLE_HOLDER.includes(id) && agent.actions[id]?.level === 'off'
  const rows = catalog.filter(({id}) => shown.current.has(id) || keptOff(id))
  const reads = rows.filter(({kind}) => kind === 'read')
  const does = rows.filter(({kind}) => kind !== 'read')
  // What the actions are sent, for those whose reads are not rights of their own.
  const needs = [
    ...new Set(
      does.filter(({id}) => isOn(agent, id)).flatMap((entry) => entry.reads)
    ),
  ]
  const noLimit = aloneWithoutLimit(agent, catalog)

  const setActions = (change) =>
    onChange((a) => ({...a, actions: change(a.actions)}))
  const changeRow = (entry) => (patch) =>
    setActions((actions) => withRow(actions, entry, patch))

  return (
    <SettingsSection
      title={t('What it may do')}
      foldId="agent.actions"
      info={t(
        'The only actions this agent may take, by area of the app. Off: never. Ask me: each one waits in To approve for your click. Alone: it acts by itself, within its limit a day and its budget. Every action shows in Activity.',
        {nsSeparator: '!!'}
      )}
      summary={
        held.length
          ? held
              .map(({id, label, kind}) =>
                // A read is on or off (B-262).
                kind === 'read'
                  ? label
                  : `${label}: ${levelLabel(agent.actions[id].level, t)}`
              )
              .join(', ')
          : t('Nothing', {nsSeparator: '!!'})
      }
    >
      <Stack spacing={6}>
        {nothingToActOn(agent) && (
          <Text color="orange.text">
            {t(
              'Its actions on Social have nothing to act on: give it something to read.',
              {nsSeparator: '!!'}
            )}
          </Text>
        )}
        {(reads.length > 0 || needs.length > 0) && (
          <Box as="section" aria-label={t('It reads')}>
            <Heading as="h3" fontSize="md" fontWeight={500} mb={3}>
              {t('It reads')}
            </Heading>
            {needs.length > 0 && (
              <Text color="muted" mb={3}>
                {needs.join(' · ')}
              </Text>
            )}
            {reads.map((entry) => (
              <Box key={entry.id} id={rowDomId(entry.id)} tabIndex={-1}>
                <HDivider />
                <ReadRow
                  entry={entry}
                  row={rowOf(agent, entry)}
                  change={changeRow(entry)}
                />
              </Box>
            ))}
          </Box>
        )}
        {does.length > 0 && (
          <Box as="section" aria-label={t('It does')}>
            <Heading as="h3" fontSize="md" fontWeight={500} mb={3}>
              {t('It does')}
            </Heading>
            {does.map((entry) => {
              const holder = heldBy(entry.id, agent, agents)
              return (
                <Box key={entry.id} id={rowDomId(entry.id)} tabIndex={-1}>
                  <HDivider />
                  <DoRow
                    entry={entry}
                    row={rowOf(agent, entry)}
                    needsLimit={noLimit.includes(entry.id)}
                    sent={texts && texts.sent[entry.id]}
                    changed={Boolean(
                      agent.appParts &&
                        texts &&
                        texts.areas &&
                        (texts.areas[partOf(entry.id)] || []).some(
                          ({name}) => name in agent.appParts
                        )
                    )}
                    holder={holder ? heldText(entry.id, holder, t) : null}
                    // Make the pictures needs a service that draws (B-258): the row says so.
                    note={
                      entry.id === 'flipPictures' && !drawsPictures(agent)
                        ? t(
                            'Its service draws no pictures: choose an image model in its connection, on a service that has one.',
                            {nsSeparator: '!!'}
                          )
                        : null
                    }
                    change={changeRow(entry)}
                    onFree={
                      keptOff(entry.id)
                        ? () => changeRow(entry)({level: 'off'})
                        : null
                    }
                  />
                </Box>
              )
            })}
          </Box>
        )}
        {['post', 'reply', 'message'].some((id) => isOn(agent, id)) && (
          <Box id={MAX_TEXT_DOM_ID} tabIndex={-1}>
            <NumberField
              label={t('Longest text, in characters')}
              value={agent.maxText ?? null}
              min={1}
              optional
              placeholder="1000"
              onSave={(maxText) =>
                onChange((a) => ({
                  ...a,
                  maxText:
                    maxText === null ? null : Math.min(maxText, MAX_TEXT_LIMIT),
                }))
              }
            />
          </Box>
        )}
        <OverallLimit agent={agent} catalog={catalog} onChange={onChange} />
        <AddAction
          agent={agent}
          agents={agents}
          catalog={catalog}
          rows={rows}
          onAdd={(entry) =>
            changeRow(entry)({level: entry.kind === 'read' ? 'alone' : 'ask'})
          }
          onFlipStart={(levels) =>
            setActions((actions) => withLevels(actions, catalog, levels))
          }
        />
      </Stack>
    </SettingsSection>
  )
}

/**
 * The optional limit of all its actions together (B-269): the most iDNA a day it spends alone, fees included, beside
 * each action's own. Only for an agent with an action that spends iDNA alone.
 */
function OverallLimit({agent, catalog, onChange}) {
  const {t} = useTranslation()
  if (!spendsAlone(agent, catalog).length) return null
  return (
    <Flex align="center" gap={2} wrap="wrap">
      <Text fontWeight={500}>{t('All actions together')}</Text>
      <InfoTip label={t('All actions together')}>
        {t(
          'Optional: the most iDNA a day its actions spend alone together, fees included, beside each action’s own. What it does alone needs a limit, its own or this one. The model’s own service bills apart.',
          {nsSeparator: '!!'}
        )}
      </InfoTip>
      <NumberField
        label={t('iDNA at most a day, fees included')}
        value={agent.budgetPerDay}
        min={0}
        whole={false}
        optional
        placeholder={t('None', {context: 'limit', nsSeparator: '!!'})}
        onSave={(budgetPerDay) => onChange((a) => ({...a, budgetPerDay}))}
      />
    </Flex>
  )
}
