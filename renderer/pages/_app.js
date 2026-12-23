/* eslint-disable react/prop-types */
import React from 'react'
import Head from 'next/head'
import {ChakraProvider, extendTheme} from '@chakra-ui/react'
import {QueryClientProvider} from 'react-query'
import i18n from '../i18n'
import {theme} from '../shared/theme'
import {NodeProvider} from '../shared/providers/node-context'
import {SettingsProvider} from '../shared/providers/settings-context'
import {AutoUpdateProvider} from '../shared/providers/update-context'
import {ChainProvider} from '../shared/providers/chain-context'
import {TimingProvider} from '../shared/providers/timing-context'
import {EpochProvider} from '../shared/providers/epoch-context'
import {IdentityProvider} from '../shared/providers/identity-context'
import {VotingNotificationProvider} from '../shared/providers/voting-notification-context'
import {OnboardingProvider} from '../shared/providers/onboarding-context'
import {DnaLinkProvider} from '../screens/dna/hooks'
import {SocialProvider} from '../screens/social/provider'
import {AgentRunner} from '../screens/agents/runner'
import {ValidationAgentAwake} from '../screens/validation/agent/awake'
import {ConfirmQuit} from '../shared/components/confirm-quit'
import {Reminders} from '../shared/components/reminders'
import {DamagedStoresNotice} from '../shared/components/damaged-stores-notice'
import {queryClient} from '../shared/utils/utils'
import {historyMoveOf} from '../shared/utils/history-keys'
import {numberHistory} from '../shared/utils/page-history'

export default function App({Component, ...pageProps}) {
  const [isMounted, setIsMounted] = React.useState(false)

  // Nothing is shown before the texts of the saved language are there (English at once, also when they cannot load).
  React.useEffect(() => {
    const show = () => setIsMounted(true)
    if (i18n.isInitialized) {
      show()
      return undefined
    }
    i18n.on('initialized', show)
    return () => i18n.off('initialized', show)
  }, [])

  // Numbers the history entries, so that a page closes back where it was opened from (page-history.js).
  React.useEffect(() => {
    numberHistory(window.history, window)
  }, [])

  // The keyboard's way back and forward, as in a browser (Alt+Left, Cmd+[); the mouse's buttons work by themselves.
  React.useEffect(() => {
    const onKeyDown = (event) => {
      const move = historyMoveOf(event, Boolean(global.isMac))
      if (!move) return
      event.preventDefault()
      if (move === 'back') window.history.back()
      else window.history.forward()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  React.useEffect(() => {
    if (!isMounted) return undefined

    document.documentElement.dataset.idenaRendererReady = 'true'
    return () => {
      delete document.documentElement.dataset.idenaRendererReady
    }
  }, [isMounted])

  return (
    <>
      <Head>
        <title>Idena</title>
        <link href="/static/scrollbars.css" rel="stylesheet" />
      </Head>

      {isMounted ? (
        <ChakraProvider theme={extendTheme(theme)}>
          <AppProviders>
            <Component {...pageProps} />
            <AgentRunner />
            <ValidationAgentAwake />
            <ConfirmQuit />
            <Reminders />
            <DamagedStoresNotice />
          </AppProviders>
        </ChakraProvider>
      ) : null}
    </>
  )
}

function AppProviders(props) {
  return (
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
        <AutoUpdateProvider>
          <NodeProvider>
            <ChainProvider>
              <TimingProvider>
                <EpochProvider>
                  <IdentityProvider>
                    <SocialProvider>
                      <OnboardingProvider>
                        <DnaLinkProvider>
                          <VotingNotificationProvider {...props} />
                        </DnaLinkProvider>
                      </OnboardingProvider>
                    </SocialProvider>
                  </IdentityProvider>
                </EpochProvider>
              </TimingProvider>
            </ChainProvider>
          </NodeProvider>
        </AutoUpdateProvider>
      </SettingsProvider>
    </QueryClientProvider>
  )
}
