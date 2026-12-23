/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {
  Box,
  Flex,
  PopoverTrigger,
  Stack,
  Text,
  Popover,
  PopoverContent,
  PopoverArrow,
  PopoverBody,
} from '@chakra-ui/react'
import {useChainState, useSyncStep} from '../../providers/chain-context'
import {SyncPhase} from '../../utils/sync-steps'
import {NodeStatus, nodeStatus, peerCounts} from '../../utils/node-status'
import useRpc from '../../hooks/use-rpc'
import {usePoll} from '../../hooks/use-interval'
import {ExternalLink, Tooltip} from '../components'
import {useTimingState} from '../../providers/timing-context'
import {useNode} from '../../providers/node-context'
import {useSettingsState} from '../../providers/settings-context'
import {ClockIcon} from '../icons'

// The node's peers from net_peers, polled every 5 s: null while unknown (no answer yet, or an error: the node
// serves only bcn_syncing while it opens its database), and how long (ms) the list has been empty.
function useNodePeers() {
  const [{result, error}] = usePoll(useRpc('net_peers'), 5000)
  const peers = error || !Array.isArray(result) ? null : result
  const emptySince = React.useRef(null)
  const empty = Array.isArray(peers) && peers.length === 0
  if (!empty) emptySince.current = null
  else if (emptySince.current === null) emptySince.current = Date.now()
  return {peers, emptyForMs: empty ? Date.now() - emptySince.current : 0}
}

// The status's step from the chain state, the IPFS conversion and the peers (B-245).
function useNodeStatus({peers, emptyForMs}) {
  const {syncing, compacting} = useChainState()
  const {isBehind} = useSyncStep()
  // The node's one-time IPFS conversion (main/ipfs-conversion.js): it does not sync meanwhile. Only the built-in
  // node's, as the sync screen shows it (layout/syncing-app.js).
  const [{ipfsConversion}] = useNode()
  const {runInternalNode, useExternalNode} = useSettingsState()
  const converting =
    Boolean(ipfsConversion) && runInternalNode && !useExternalNode
  return nodeStatus({
    syncing,
    compacting,
    converting,
    isBehind,
    peers,
    emptyForMs,
  })
}

export function Status() {
  const {t} = useTranslation()

  const {loading, syncing, offline} = useChainState()

  const {wrongClientTime} = useTimingState()

  const nodePeers = useNodePeers()
  const {peers} = nodePeers
  const status = useNodeStatus(nodePeers)

  switch (true) {
    case loading:
      return (
        <StatusContent bg="xwhite.010">
          <StatusText color="mutedOnDark">
            {t('Getting node status...')}
          </StatusText>
        </StatusContent>
      )

    case offline:
      return (
        <StatusContent bg="red.020">
          <Tooltip
            label={t('Your node is either offline or unreachable')}
            zIndex="tooltip"
          >
            <StatusText color="red.onDark">{t('Offline')}</StatusText>
          </Tooltip>
        </StatusContent>
      )

    // A wrong clock keeps the node from its peers: its own status says why (below).
    case status === NodeStatus.NoPeers && !wrongClientTime:
      return (
        <StatusContent bg="red.020">
          <ConnectionBandwidth peers={peers} status={status} />
        </StatusContent>
      )

    case syncing || status === NodeStatus.Compacting:
      return (
        <StatusContent bg="orange.020">
          <ConnectionBandwidth peers={peers} status={status} />
        </StatusContent>
      )

    case wrongClientTime:
      return (
        <StatusContent bg="red.020">
          <Popover trigger="hover" usePortal>
            <PopoverTrigger>
              <Stack isInline align="center" spacing={1} color="red.onDark">
                <ClockIcon boxSize="5" />
                <Text fontWeight={500}>{t('Wrong time')}</Text>
              </Stack>
            </PopoverTrigger>
            <PopoverContent
              gutter={10}
              bg="graphite.500"
              border="none"
              boxShadow="none"
              w={205}
              zIndex="popover"
            >
              <PopoverArrow border="none" boxShadow="none" />
              <PopoverBody fontSize="sm" p={2} pb={3}>
                <Stack spacing={1}>
                  <Text color="mutedOnDark">
                    {t(
                      'The time must be synchronized with internet time for the successful validation'
                    )}
                  </Text>
                  <ExternalLink
                    color="white"
                    fontSize="sm"
                    href="https://time.is"
                  >
                    {t('Check immediately')}
                  </ExternalLink>
                </Stack>
              </PopoverBody>
            </PopoverContent>
          </Popover>
        </StatusContent>
      )

    default:
      return (
        <StatusContent bg="green.020">
          <ConnectionBandwidth peers={peers} status={status} />
        </StatusContent>
      )
  }
}

function StatusContent(props) {
  return (
    <Flex align="center" borderRadius="xl" h={6} pl={2} pr={3} {...props} />
  )
}

// eslint-disable-next-line react/display-name
const StatusText = React.forwardRef((props, ref) => (
  <Text ref={ref} fontWeight={500} noOfLines={1} {...props} />
))

// eslint-disable-next-line react/prop-types
function ConnectionBandwidth({peers, status}) {
  const {t} = useTranslation()

  const {syncing, chainBlock, currentBlock, headTime} = useChainState()
  const {step, isBehind} = useSyncStep()

  const counts = peerCounts(peers)
  const peersCount = counts.total

  let blocksLine
  if (!syncing)
    blocksLine = t('Current block: {{currentBlock}}', {
      currentBlock: chainBlock || currentBlock,
      nsSeparator: '!!',
    })
  else if (step.phase === SyncPhase.Headers)
    blocksLine = t('Headers: {{done}} out of {{total}}', {
      done: step.done,
      total: step.total,
      nsSeparator: '!!',
    })
  else if (step.phase === SyncPhase.Snapshot)
    blocksLine = t('Waiting for the snapshot')
  else
    blocksLine = t('Blocks: {{currentBlock}} out of {{highestBlock}}', {
      currentBlock: step.done,
      highestBlock: step.total,
      nsSeparator: '!!',
    })

  return (
    <Tooltip
      label={
        <>
          {status === NodeStatus.Compacting && (
            <Text>
              {t(
                'The node is tidying its database, this can take several minutes; do not close it'
              )}
            </Text>
          )}
          {status !== NodeStatus.Compacting && (
            <Text>
              {counts.directions
                ? t(
                    'Peers: {{peersCount}} (in {{inbound}}, out {{outbound}}, direct {{direct}})',
                    {
                      peersCount,
                      inbound: counts.inbound,
                      outbound: counts.outbound,
                      direct: counts.direct,
                      nsSeparator: '!!',
                    }
                  )
                : t('Peers: {{peersCount}}', {
                    peersCount,
                    nsSeparator: '!!',
                  })}
            </Text>
          )}
          {status === NodeStatus.NoPeers && (
            <Text>
              {t(
                'Your node has no connection: what it sends cannot reach the network',
                {nsSeparator: '|'}
              )}
            </Text>
          )}
          {status !== NodeStatus.Compacting && <Text>{blocksLine}</Text>}
          {isBehind && (
            <Text>
              {t('The newest block is {{minutes}} min old: looking for peers', {
                minutes: Math.floor((Date.now() / 1000 - headTime) / 60),
                nsSeparator: '!!',
              })}
            </Text>
          )}
        </>
      }
      zIndex="tooltip"
    >
      <Stack isInline spacing={1}>
        <Bandwidth
          peersCount={peersCount}
          isSyncing={syncing || isBehind}
          isAlone={status === NodeStatus.NoPeers}
        />
        {status === NodeStatus.Compacting && (
          <StatusText color="orange.onDark">{t('Compacting')}</StatusText>
        )}
        {status === NodeStatus.NoPeers && (
          <StatusText color="red.onDark">{t('No peers')}</StatusText>
        )}
        {status === NodeStatus.Converting && (
          <StatusText color="orange.onDark">{t('Converting')}</StatusText>
        )}
        {status === NodeStatus.Synchronizing && (
          <StatusText color="orange.onDark">{t('Synchronizing')}</StatusText>
        )}
        {status === NodeStatus.Behind && (
          <StatusText color="orange.onDark">{t('Behind')}</StatusText>
        )}
        {status === NodeStatus.Synchronized && (
          <StatusText color="green.onDark">{t('Synchronized')}</StatusText>
        )}
      </Stack>
    </Tooltip>
  )
}

function Bandwidth({peersCount, isSyncing, isAlone, ...props}) {
  return (
    <Box pt="0.5" px="px" pb="3px" h="4" w="4" {...props}>
      <Stack
        isInline
        spacing="0.5"
        justify="space-between"
        alignItems="flex-end"
      >
        {Array.from({length: 4}).map((_, idx) => (
          <BandwidthItem
            key={idx}
            // eslint-disable-next-line no-nested-ternary
            bg={`${isAlone ? 'red' : isSyncing ? 'orange' : 'green'}.${
              idx < peersCount ? '500' : '040'
            }`}
            height={`${(idx + 1) * 3}px`}
          />
        ))}
      </Stack>
    </Box>
  )
}

function BandwidthItem(props) {
  return (
    <Box
      borderRadius="1px"
      w="0.5"
      transition="background 0.3s ease"
      {...props}
    />
  )
}
