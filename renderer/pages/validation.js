/* eslint-disable react/prop-types */
import React, {useMemo, useEffect, useState} from 'react'
import {useMachine} from '@xstate/react'
import {useRouter} from 'next/router'
import {useTranslation} from 'react-i18next'
import {useDisclosure} from '@chakra-ui/react'
import {createValidationMachine} from '../screens/validation/machine'
import {
  loadValidationState,
  availableReportsNumber,
  hasBestFlip,
} from '../screens/validation/utils'
import {ValidationScreen} from '../screens/validation/screen'
import {useAgentValidation} from '../screens/validation/agent/use-agent-validation'
import {useEpochState} from '../shared/providers/epoch-context'
import {useTimingState} from '../shared/providers/timing-context'
import {useChainState} from '../shared/providers/chain-context'
import {useAutoCloseValidationToast} from '../screens/validation/hooks/use-validation-toast'
import {useValidationSave} from '../screens/validation/hooks/use-validation-save'
import {
  timeLeftText,
  useAnswersTx,
  useNodeConnection,
  validationAlert,
} from '../screens/validation/connection'
import {resumeValidation} from '../screens/validation/resume'
import {
  agentPhase,
  autopilotStep,
  sessionFlips,
} from '../screens/validation/session-state'
import {
  SynchronizingValidationAlert,
  OfflineValidationAlert,
} from '../screens/validation/components/alerts'
import {ValidationFailedDialog} from '../screens/validation/components/dialogs'

export default function ValidationPage() {
  const epoch = useEpochState()
  const timing = useTimingState()

  useAutoCloseValidationToast()

  if (epoch && timing && timing.shortSession)
    return (
      <ValidationSession
        epoch={epoch.epoch}
        validationStart={new Date(epoch.nextValidation).getTime()}
        shortSessionDuration={timing.shortSession}
        longSessionDuration={timing.longSession}
      />
    )

  return null
}

function ValidationSession({
  epoch,
  validationStart,
  shortSessionDuration,
  longSessionDuration,
}) {
  const router = useRouter()

  const {t, i18n} = useTranslation()

  const {
    isOpen: isExceededTooltipOpen,
    onOpen: onOpenExceededTooltip,
    onClose: onCloseExceededTooltip,
  } = useDisclosure()

  const validationMachine = useMemo(
    () =>
      createValidationMachine({
        epoch,
        validationStart,
        shortSessionDuration,
        longSessionDuration,
        locale: i18n.language || 'en',
      }),
    [
      epoch,
      i18n.language,
      longSessionDuration,
      shortSessionDuration,
      validationStart,
    ]
  )

  // Read once, when the screen opens.
  const [savedState] = useState(() =>
    resumeValidation(validationMachine, loadValidationState())
  )

  const [state, send] = useMachine(validationMachine, {
    actions: {
      onExceededReports: () => {
        onOpenExceededTooltip()
        setTimeout(onCloseExceededTooltip, 3000)
      },
      onValidationSucceeded: () => {
        router.push('/validation/after')
      },
    },
    state: savedState,
    logger: global.isDev
      ? console.log
      : (...args) => global.logger.debug(...args),
  })

  // Saved at once when the validation moves on (a session, a submit), else at most once a second (B-303).
  useValidationSave(state)

  // A submit stopped at the end of the validation (machine.js submitStopped): My Idena shows the results.
  const isSubmitStopped = state.matches('submitStopped')
  useEffect(() => {
    if (isSubmitStopped) router.push('/home')
  }, [isSubmitStopped, router])

  const {syncing, offline} = useChainState()

  // The agent, when it is on (the validation agent, in Agents): Suggest or Autopilot, as the practice showed it.
  const agent = useAgentValidation({
    flips: sessionFlips(state),
    phase: agentPhase(state),
    reportsUsed: state.context.reports.size,
    // The machine's own limit: every long flip counts, ready or not.
    reportsAllowed: availableReportsNumber(state.context.longFlips),
    hasBest: hasBestFlip(state.context),
    step: autopilotStep(state),
    send,
    validationStart,
    shortSessionDuration,
    longSessionDuration,
  })

  // The answers go out through the node: with no peer, or a head that does not move, they reach no one (B-244).
  const {lost: connectionLost} = useNodeConnection()
  const shortAnswersTx = useAnswersTx(
    state.context.submitShortAnswersHash,
    state.context.submitShortAnswersAt
  )
  const validationEnd =
    validationStart + (shortSessionDuration + longSessionDuration) * 1000
  const alert = validationAlert({
    offline,
    syncing,
    connectionLost,
    shortAnswersTx,
    inLongSession: state.matches('longSession'),
  })

  return (
    <ValidationScreen
      state={state}
      send={send}
      validationStart={validationStart}
      shortSessionDuration={shortSessionDuration}
      longSessionDuration={longSessionDuration}
      isExceededTooltipOpen={isExceededTooltipOpen}
      onCloseExceededTooltip={onCloseExceededTooltip}
      agent={agent}
    >
      {alert === 'syncing' && (
        <SynchronizingValidationAlert>
          {t('Synchronizing...')}
        </SynchronizingValidationAlert>
      )}

      {alert === 'offline' && (
        <OfflineValidationAlert>{t('Offline')}</OfflineValidationAlert>
      )}

      {alert === 'noConnection' && (
        <OfflineValidationAlert>
          {t(
            'Your node has no connection: your answers cannot reach the network',
            {nsSeparator: '|'}
          )}
        </OfflineValidationAlert>
      )}

      {alert === 'shortLate' && (
        <SynchronizingValidationAlert>
          {`${t(
            'Your short answers are not in a block yet: keep the app open and connected',
            {nsSeparator: '|'}
          )} (${timeLeftText(t, validationEnd, Date.now())})`}
        </SynchronizingValidationAlert>
      )}

      {!alert &&
        state.matches('longSession') &&
        state.context.shortAnswersAlreadySent && (
          <SynchronizingValidationAlert>
            {t(
              'Answers for this identity were already sent, by this app earlier or by another app with the same key. Validating one identity in two apps at once can make the validation fail.'
            )}
          </SynchronizingValidationAlert>
        )}

      {state.matches('validationFailed') && (
        <ValidationFailedDialog isOpen onSubmit={() => router.push('/home')} />
      )}
    </ValidationScreen>
  )
}
