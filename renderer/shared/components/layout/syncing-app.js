/* eslint-disable react/prop-types */
import {Trans, useTranslation} from 'react-i18next'
import {Flex, Text, Stack, Box, Heading, Alert} from '@chakra-ui/react'
import {useMachine} from '@xstate/react'
import {Avatar, Progress, TextLink} from '../components'
import {callRpc} from '../../utils/utils'
import {useChainState, useSyncStep} from '../../providers/chain-context'
import {
  SyncPhase,
  durationParts,
  stepPercent,
  stepRemaining,
} from '../../utils/sync-steps'
import {useNode} from '../../providers/node-context'
import {useSettingsState} from '../../providers/settings-context'
import {useIdentityState} from '../../providers/identity-context'
import {createPeersMachine} from './peers'
import {FillCenter} from '../fill'

const syncingPeersMachine = createPeersMachine(() => callRpc('net_peers'))

export function SyncingApp() {
  const {t} = useTranslation()

  const {highestBlock, wrongTime, message, compacting} = useChainState()
  const {step, speed} = useSyncStep()

  const {address} = useIdentityState()

  const [current] = useMachine(syncingPeersMachine)
  const {peers} = current.context

  const {runInternalNode, useExternalNode} = useSettingsState()

  // The node converts, once, the IPFS data the official app left (main/ipfs-conversion.js): it does not sync
  // meanwhile, and only says it is at block 0.
  const [{ipfsConversion}] = useNode()
  const converting =
    Boolean(ipfsConversion) && runInternalNode && !useExternalNode

  return (
    <FillCenter px={6} bg="graphite.500" color="white" position="relative">
      <Flex
        align="center"
        justify="center"
        bg="orange.solid"
        py={3}
        fontWeight={500}
        position="absolute"
        top={0}
        left={0}
        w="full"
      >
        {/* eslint-disable-next-line no-nested-ternary */}
        {compacting
          ? t('Compacting the database...')
          : converting
          ? t('Converting the IPFS data...')
          : t('Synchronizing...')}
      </Flex>
      <Stack spacing={10} w="full" maxW="md">
        {Boolean(address) && (
          <Stack isInline spacing={6} align="center" py={2}>
            <Avatar address={address} boxSize={20} />
            <Heading fontSize="lg" fontWeight={500} wordBreak="break-all">
              {address}
            </Heading>
          </Stack>
        )}
        {/* eslint-disable-next-line no-nested-ternary */}
        {converting ? (
          <IpfsConversionStep conversion={ipfsConversion} />
        ) : compacting ? null : (
          <Stack spacing={3}>
            <Flex justify="space-between">
              <Box>
                <Heading fontSize="lg" fontWeight={500}>
                  <SyncStepTitle step={step} />
                </Heading>
                <Box
                  fontSize="mdx"
                  fontWeight={500}
                  color="mutedOnDark"
                  style={{fontVariantNumeric: 'tabular-nums'}}
                >
                  <SyncStepCount step={step} hasTop={Boolean(highestBlock)} />
                </Box>
                {speed && (
                  <Box fontSize="mdx" color="mutedOnDark">
                    <TimeLeft seconds={stepRemaining(step) / speed} />
                  </Box>
                )}
              </Box>
              <Box>
                <Text as="span" color="mutedOnDark">
                  {t('Peers connected')}:{' '}
                </Text>
                {peers.length}
              </Box>
            </Flex>
            <Progress
              value={step.phase === SyncPhase.Snapshot ? undefined : step.done}
              isIndeterminate={step.phase === SyncPhase.Snapshot}
              min={0}
              max={step.total || Number.MAX_SAFE_INTEGER}
            />
          </Stack>
        )}

        {runInternalNode && !useExternalNode && (
          <Text color="xwhite.040">
            <Trans i18nKey="autoActivateMining" t={t}>
              If your identity status is validated the mining will be activated
              automatically once the node is synchronized. Please change{' '}
              <TextLink href="/settings/node" color="blue.onDark">
                settings
              </TextLink>
            </Trans>
          </Text>
        )}

        {/* The node compacts its chain database at start (B-245): minutes on a hard disk, nothing wrong. */}
        {compacting && (
          <Alert status="warning" bg="orange.solid" borderRadius="lg">
            {t(
              'The node is tidying its database, this can take several minutes; do not close it'
            )}
          </Alert>
        )}
        {message && !compacting && (
          <Alert status="error" bg="red.solid" borderRadius="lg">
            {message}
          </Alert>
        )}

        {wrongTime && (
          <Alert status="error" bg="red.solid" borderRadius="lg">
            {t(
              'Please check your local clock. The time must be synchronized with internet time in order to have connections with other peers.'
            )}
          </Alert>
        )}
      </Stack>
    </FillCenter>
  )
}

// The node's one-time conversion of the IPFS data the official app left, with what it means for the user.
function IpfsConversionStep({conversion: {percent, minutesLeft}}) {
  const {t} = useTranslation()
  return (
    <Stack spacing={3}>
      <Box>
        <Heading fontSize="lg" fontWeight={500}>
          {percent === null
            ? t('Converting the IPFS data')
            : t('Converting the IPFS data {{percent}}%', {percent})}
        </Heading>
        {minutesLeft !== null && (
          <Box fontSize="mdx" color="mutedOnDark">
            <TimeLeft seconds={minutesLeft * 60} />
          </Box>
        )}
      </Box>
      <Progress
        value={percent ?? undefined}
        isIndeterminate={percent === null}
        min={0}
        max={100}
      />
      <Text color="xwhite.040">
        {t(
          'This happens once: the node moves the data the official Idena app left into a format that uses less memory. It takes up to an hour on a hard disk, and the node does not synchronize meanwhile.',
          {nsSeparator: '|'}
        )}
      </Text>
      <Text color="xwhite.040">
        {t(
          'You can close the app: at the next start, the conversion goes on from where it stopped.',
          {nsSeparator: '|'}
        )}
      </Text>
    </Stack>
  )
}

// The sync's step as the phone's status bar names it: headers, the snapshot, then the blocks.
function SyncStepTitle({step}) {
  const {t} = useTranslation()
  const percent = stepPercent(step)
  switch (step.phase) {
    case SyncPhase.Headers:
      return t('Downloading headers {{percent}}%', {percent})
    case SyncPhase.Snapshot:
      return t('Waiting for the snapshot')
    default:
      return t('Synchronizing blocks {{percent}}%', {percent})
  }
}

function SyncStepCount({step, hasTop}) {
  const {t} = useTranslation()
  const done = step.done ? step.done.toLocaleString() : '...'
  const total = hasTop && step.total ? step.total.toLocaleString() : '...'
  if (step.phase === SyncPhase.Snapshot)
    return t(
      'Headers downloaded up to block {{total}}; the chain is at {{done}}',
      {
        done,
        total,
      }
    )
  const outOf = t('{{currentBlock}} out of {{highestBlock}}', {
    currentBlock: done,
    highestBlock: total,
  })
  if (!hasTop) return outOf
  const left = stepRemaining(step).toLocaleString()
  return step.phase === SyncPhase.Headers
    ? `${t('{{numHeaders}} headers left', {numHeaders: left})} (${outOf})`
    : `${t('{{numBlocks}} blocks left', {numBlocks: left})} (${outOf})`
}

function TimeLeft({seconds}) {
  const {t} = useTranslation()
  const {hours, minutes} = durationParts(seconds)
  if (hours === 0 && minutes < 1) return t('Under a minute left')
  if (hours === 0) return t('About {{minutes}} min left', {minutes})
  return t('About {{hours}} h {{minutes}} min left', {
    hours,
    minutes: String(minutes).padStart(2, '0'),
  })
}
