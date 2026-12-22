import React from 'react'
import {useRouter} from 'next/router'
import {useTranslation} from 'react-i18next'
import {useChainState} from '../providers/chain-context'
import {useEpochState} from '../providers/epoch-context'
import {useIdentityState} from '../providers/identity-context'
import {useNodeState} from '../providers/node-context'
import {useSettingsState} from '../providers/settings-context'
import {useInterval} from '../hooks/use-interval'
import {loadPersistentState, persistItem} from '../utils/persist'
import {
  ReminderKind,
  followMining,
  followNode,
  missingFlips,
  validationReminders,
} from '../utils/reminders'
import {formatValidationDate, showWindowNotification} from '../utils/utils'

const LOOK_MS = 20 * 1000
// {shown: {[id]: epoch}, miner, miningStoppedAt (api/dna.js stopMining)}
const STORE = 'validationNotification'

/**
 * Tells of what needs the person while the app runs, its window closed or not (utils/reminders.js says when). A click
 * on the notification opens the window where something can be done.
 */
export function Reminders() {
  const {t, i18n} = useTranslation()
  const router = useRouter()

  const epoch = useEpochState()
  const identity = useIdentityState()
  const {offline, syncing, loading} = useChainState()
  const {nodeFailed} = useNodeState()
  const {remindersOff, useExternalNode, runInternalNode} = useSettingsState()

  const node = React.useRef()
  const miningOffSince = React.useRef(null)

  const show = (title, body, href) =>
    showWindowNotification(title, body, () => {
      global.ipcRenderer.send('showMainWindow')
      // The validation is never left for another page.
      if (href && !window.location.pathname.startsWith('/validation'))
        router.push(href)
    })

  const flipsText = (count) =>
    t('Flips you still have to make: {{number}}.', {
      number: count,
      nsSeparator: '|',
    })

  const remind = {
    soon: () =>
      show(t('Idena validation will start soon'), t('Keep your app opened')),
    hour: () =>
      show(
        t('Idena validation starts in less than an hour'),
        t('Keep the app open and your computer awake.'),
        '/home'
      ),
    day: () =>
      show(
        t('Idena validation is in less than a day'),
        formatValidationDate(epoch.nextValidation, i18n.language),
        '/home'
      ),
    flips: ({count}) =>
      show(
        t('Your flips are missing'),
        `${flipsText(count)} ${t(
          'Without them you cannot take part in the validation.'
        )}`,
        '/flips/list'
      ),
  }
  remind.flipsLast = remind.flips

  const look = () => {
    const now = Date.now()
    const isOn = (kind) => !(remindersOff ?? []).includes(kind)
    const saved = loadPersistentState(STORE) ?? {}
    const isReady = !offline && !syncing && !loading

    const due = validationReminders({now, epoch, identity}).filter(
      ({id, kind}) =>
        isOn(kind) &&
        saved.shown?.[id] !== epoch.epoch &&
        // Old answers of a node that is not up to date say nothing of the flips.
        (kind !== ReminderKind.Flips || isReady)
    )
    if (due.length > 0) {
      persistItem(STORE, 'shown', {
        ...saved.shown,
        ...Object.fromEntries(due.map(({id}) => [id, epoch.epoch])),
      })
      for (const reminder of due) remind[reminder.id](reminder)
    }

    const isBuiltIn = runInternalNode && !useExternalNode
    const nodeNow = followNode(node.current, {
      now,
      isWanted: useExternalNode || runInternalNode,
      isLoading: loading,
      isOffline: offline,
      hasFailed: isBuiltIn && nodeFailed,
    })
    node.current = nodeNow.state
    if (nodeNow.isDue && isOn(ReminderKind.Node))
      show(
        t('Your node does not answer'),
        t('Without it you do not mine, and cannot take part in a validation.'),
        '/settings/node'
      )

    const mining = followMining(
      {
        miner: saved.miner,
        stoppedAt: saved.miningStoppedAt,
        offSince: miningOffSince.current,
      },
      {now, isReady, identity}
    )
    miningOffSince.current = mining.state.offSince
    if (mining.state.miner !== (saved.miner ?? null))
      persistItem(STORE, 'miner', mining.state.miner)
    if (mining.state.stoppedAt !== (saved.miningStoppedAt ?? null))
      persistItem(STORE, 'miningStoppedAt', mining.state.stoppedAt)
    if (mining.isDue && isOn(ReminderKind.Mining))
      show(
        t('Mining is off'),
        t('You did not stop it here. Turn it on again in My Idena.'),
        '/home'
      )
  }

  // At once when something changes (a validation's lottery lasts minutes), and as time passes.
  const lookNow = React.useRef(look)
  lookNow.current = look
  const missing = missingFlips(identity)
  React.useEffect(() => {
    lookNow.current()
  }, [epoch, identity.state, missing, offline, syncing, nodeFailed])
  useInterval(() => lookNow.current(), LOOK_MS)

  return null
}
