/* eslint-disable react/prop-types */
import * as React from 'react'
import {Box, Flex, Stack, Text} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {ErrorAlert, Textarea} from '../../shared/components/components'
import {PrimaryButton, SecondaryButton} from '../../shared/components/button'
import {agentErrorText} from '../settings/agent/api'
import {actionWants} from './catalog'
import {approveAction, declineItem, executors} from './pending-api'
import {FlipPreview} from './flips/preview'
import {Original, isGone, useOriginal} from './original'

/** The texts being edited, by item: kept while the person looks at another page (the original's thread, the agents). */
const edits = new Map()

function formatTime(ms) {
  return new Date(ms).toLocaleString([], {
    dateStyle: 'short',
    timeStyle: 'short',
  })
}

/**
 * One action waiting: who, what, the original it acts on, the text it will send (editable when the agent offers it), the
 * buttons.
 */
function PendingItem({item}) {
  const {t} = useTranslation()
  const [isEditing, setIsEditing] = React.useState(() => edits.has(item.id))
  const [body, setBody] = React.useState(() => edits.get(item.id) ?? item.body)
  const [isBusy, setIsBusy] = React.useState(false)
  const [error, setError] = React.useState(null)
  React.useEffect(() => {
    if (!isEditing) setBody(item.body)
  }, [item.body, isEditing])

  const original = useOriginal(item)
  const gone = isGone(original)
  const edit = (next) => {
    edits.set(item.id, next)
    setBody(next)
  }
  const stopEditing = () => {
    edits.delete(item.id)
    setIsEditing(false)
  }

  const canRun = Boolean(executors[item.action])
  const isRunning = item.state === 'running'
  const act = async (call) => {
    setIsBusy(true)
    setError(null)
    try {
      await call()
    } catch (e) {
      setError(agentErrorText(e))
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <Flex
      as="article"
      borderWidth={1}
      borderColor="blue.050"
      bg="blue.010"
      borderRadius="lg"
      p={5}
      gap={5}
      wrap="wrap"
    >
      <Stack flex="1 1 360px" minW={0} spacing={3}>
        <Flex gap={2} align="baseline" wrap="wrap">
          <Text
            fontSize="sm"
            fontWeight={600}
            color="blue.500"
            textTransform="uppercase"
          >
            {item.agentName}
          </Text>
          <Text fontSize="sm" color="muted">
            {`${actionWants(item.action, t)} · ${formatTime(item.at)}`}
          </Text>
        </Flex>
        <Original original={original} />
        {original && (isEditing || item.body) && (
          <Text fontSize="sm" color="muted">
            {t('What it will send')}
          </Text>
        )}
        {isEditing ? (
          <Textarea
            aria-label={t('The text')}
            rows={8}
            value={body}
            onChange={(e) => edit(e.target.value)}
          />
        ) : (
          item.body && (
            <Box
              borderWidth={1}
              borderColor="gray.100"
              borderRadius="md"
              bg="surface"
              px={4}
              py={3}
              whiteSpace="pre-line"
              wordBreak="break-word"
            >
              {item.body}
            </Box>
          )
        )}
        <FlipPreview item={item} />
        {item.detail && (
          <Text fontSize="sm" color="muted">
            {item.detail}
          </Text>
        )}
        {item.error && (
          <Text fontSize="sm" color="red.text">
            {t('Last try failed: {{error}}', {
              error: item.error,
              nsSeparator: '!!',
            })}
          </Text>
        )}
        {!canRun && (
          <Text fontSize="sm" color="muted">
            {t('This version of the app cannot do this action yet.')}
          </Text>
        )}
        {error && <ErrorAlert>{error}</ErrorAlert>}
      </Stack>
      <Stack flex="0 1 180px" justify="flex-end" spacing={2}>
        <PrimaryButton
          isDisabled={!canRun || isRunning || gone}
          isLoading={isBusy || isRunning}
          onClick={() =>
            act(async () => {
              await approveAction(item, isEditing ? body : undefined)
              stopEditing()
            })
          }
        >
          {t('Approve')}
        </PrimaryButton>
        {item.editable && !isEditing && !gone && (
          <SecondaryButton
            isDisabled={isBusy || isRunning}
            onClick={() => setIsEditing(true)}
          >
            {t('Edit the text')}
          </SecondaryButton>
        )}
        {isEditing && (
          <SecondaryButton
            isDisabled={isBusy || isRunning}
            onClick={stopEditing}
          >
            {t('Cancel editing')}
          </SecondaryButton>
        )}
        <SecondaryButton
          isDisabled={isBusy || isRunning}
          onClick={() =>
            act(async () => {
              await declineItem(item)
              edits.delete(item.id)
            })
          }
        >
          {t('Decline')}
        </SecondaryButton>
      </Stack>
    </Flex>
  )
}

/** The To approve tab: every action an agent prepared with Ask me, across the agents, the oldest first. */
export function ToApprove({items}) {
  const {t} = useTranslation()
  if (!items) return null
  return (
    <Stack spacing={3} as="section" aria-label={t('To approve')}>
      {items.length === 0 ? (
        <Box
          borderWidth={1}
          borderStyle="dashed"
          borderColor="gray.100"
          borderRadius="lg"
          px={5}
          py={4}
          color="muted"
        >
          {t(
            'Nothing to approve. An action an agent may do with Ask me waits here for your click.',
            {nsSeparator: '!!'}
          )}
        </Box>
      ) : (
        items.map((item) => <PendingItem key={item.id} item={item} />)
      )}
    </Stack>
  )
}
