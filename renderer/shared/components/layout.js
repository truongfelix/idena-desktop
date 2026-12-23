/* eslint-disable react/prop-types */
import React from 'react'
import {useTranslation} from 'react-i18next'
import {Flex, useDisclosure} from '@chakra-ui/react'
import Sidebar from './sidebar'
import {useDebounce} from '../hooks/use-debounce'
import {loadPersistentStateValue, persistItem} from '../utils/persist'
import {
  useAutoUpdateState,
  useAutoUpdateDispatch,
} from '../providers/update-context'
import {useFailToast} from '../hooks/use-toast'
import {DnaLinkMethod, useDnaLinkMethod} from '../../screens/dna/hooks'
import {useHardFork} from '../../screens/hardfork/hooks'
import {ReleaseCheckQuestion} from './release-check'
import {FillCenter} from './fill'
import {NormalApp} from './layout/normal-app'
import {SyncingApp} from './layout/syncing-app'
import {OfflineApp} from './layout/offline-app'
import {HardForkScreen} from './layout/hard-fork-screen'
import {UpdateExternalNodeDialog} from './layout/update-external-node-dialog'
import {DnaSignInDialog} from '../../screens/dna/containers/sign-in-dialog'
import {DnaSignDialog} from '../../screens/dna/containers/sign-dialog'

const AVAILABLE_TIMEOUT = global.isDev || global.isTest ? 0 : 1000 * 5
// The page's zoom range, also the View menu's (main/utils.js).
const MIN_ZOOM_LEVEL = -5
const MAX_ZOOM_LEVEL = 5

export default function Layout({
  loading,
  syncing,
  offline,
  skipHardForkScreen = false,
  ...props
}) {
  const debouncedSyncing = useDebounce(syncing, AVAILABLE_TIMEOUT)
  const debouncedOffline = useDebounce(offline, AVAILABLE_TIMEOUT)

  // The saved zoom level when a page opens; then a Ctrl+wheel step starts from the page's current level,
  // which the View menu (main/utils.js) changes too. Both save the level they set.
  React.useEffect(() => {
    if (global.isDev) return

    const savedLevel = loadPersistentStateValue('settings', 'zoomLevel') || 0
    if (Number.isFinite(savedLevel)) global.setZoomLevel(savedLevel)

    const handleMouseWheel = (e) => {
      if (e.ctrlKey) {
        e.preventDefault()
        const level = Math.min(
          Math.max(MIN_ZOOM_LEVEL, global.getZoomLevel() + e.deltaY * -0.01),
          MAX_ZOOM_LEVEL
        )
        if (Number.isFinite(level)) {
          global.setZoomLevel(level)
          persistItem('settings', 'zoomLevel', level)
        }
      }
    }

    document.addEventListener('wheel', handleMouseWheel)

    return () => {
      document.removeEventListener('wheel', handleMouseWheel)
    }
  }, [])

  const failToast = useFailToast()

  const {nodeRemoteVersion, canUpdateNode} = useAutoUpdateState()
  const {updateNode} = useAutoUpdateDispatch()

  const [
    {
      details: forkDetails,
      isAvailable: isForkAvailable,
      didActivate: didActivateFork,
      didReject: didRejectFork,
    },
    {reject: rejectFork, reset: resetForkVoting},
  ] = useHardFork()

  const isFork =
    !loading &&
    !skipHardForkScreen &&
    canUpdateNode &&
    isForkAvailable &&
    !didRejectFork

  const isSyncing = !loading && debouncedSyncing && !debouncedOffline
  const isOffline = !loading && debouncedOffline && !debouncedSyncing
  const isReady = !loading && !debouncedOffline && !debouncedSyncing

  const isNotOffline = !debouncedOffline && !loading

  const {onOpen: onOpenSignInDialog, ...dnaSignInDisclosure} = useDisclosure()

  const {
    params: {
      nonce_endpoint: nonceEndpoint,
      authentication_endpoint: authenticationEndpoint,
      disconnect_endpoint: disconnectEndpoint,
      favicon_url: faviconUrl,
      ...dnaSignInParams
    },
  } = useDnaLinkMethod(DnaLinkMethod.SignIn, {
    enabled: isNotOffline,
    onReceive: onOpenSignInDialog,
  })

  const {onOpen: onOpenSignDialog, ...dnaSignDisclosure} = useDisclosure()

  const {
    params: {message: dnaSignMessage, ...dnaSignParams},
  } = useDnaLinkMethod(DnaLinkMethod.Sign, {
    enabled: isNotOffline,
    onReceive: onOpenSignDialog,
  })

  return (
    <LayoutContainer>
      <Sidebar
        isForkAvailable={isForkAvailable}
        didActivateFork={didActivateFork}
        didRejectFork={didRejectFork}
        onResetForkVoting={resetForkVoting}
      />

      <ReleaseCheckQuestion />

      {loading && <LoadingApp />}

      {((isFork && !isSyncing && !isOffline) ||
        (isFork && isSyncing && didActivateFork)) && (
        <HardForkScreen
          {...forkDetails}
          version={nodeRemoteVersion}
          didActivateFork={didActivateFork}
          onUpdate={updateNode}
          onReject={rejectFork}
        />
      )}

      {isSyncing && (!isFork || (isFork && !didActivateFork)) && <SyncingApp />}
      {isOffline && <OfflineApp />}
      {isReady && !isFork && <NormalApp {...props} />}

      {Boolean(authenticationEndpoint) && (
        <DnaSignInDialog
          authenticationEndpoint={authenticationEndpoint}
          nonceEndpoint={nonceEndpoint}
          disconnectEndpoint={disconnectEndpoint}
          faviconUrl={faviconUrl}
          {...dnaSignInParams}
          {...dnaSignInDisclosure}
          onSignInError={failToast}
        />
      )}

      {Boolean(dnaSignMessage) && (
        <DnaSignDialog
          message={dnaSignMessage}
          {...dnaSignParams}
          {...dnaSignDisclosure}
          onSignError={failToast}
        />
      )}

      <UpdateExternalNodeDialog />
    </LayoutContainer>
  )
}

// The row of the sidebar and the page. It never wraps: a wrapping row put the sync and offline screens below the
// sidebar in a window under ~650 px wide (#128, B-178; layout.test.js).
export function LayoutContainer(props) {
  return (
    <Flex
      align="stretch"
      color="brand.gray"
      fontSize="md"
      minH="100vh"
      {...props}
    />
  )
}

function LoadingApp() {
  const {t} = useTranslation()

  return (
    <FillCenter px={6} bg="graphite.500" color="white" fontWeight={500}>
      {t('Please wait...')}
    </FillCenter>
  )
}
