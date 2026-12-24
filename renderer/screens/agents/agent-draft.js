/* eslint-disable react/prop-types */
import * as React from 'react'
import {useRouter} from 'next/router'
import {Text} from '@chakra-ui/react'
import {useTranslation} from 'react-i18next'
import {
  Dialog,
  DialogBody,
  DialogFooter,
} from '../../shared/components/components'
import {PrimaryButton, SecondaryButton} from '../../shared/components/button'
import {historyIndexOf} from '../../shared/utils/page-history'
import {agentErrorText, checkAgent} from '../settings/agent/api'
import {stamped} from './calendar'

// An agent being edited on its page: its changes are kept here until Save. Each one goes through the main process's
// own check (checkAgent), so the page shows what a save would keep. Leaving with changes asks first.

// The changes not saved of each agent: the app may leave a page by itself (a validation begins), they are there on
// the way back. Gone when the app closes.
const drafts = new Map()

/** The agent's settings, without what is not edited: its switch, and whether its service has a key. */
const settingsOf = ({enabled, hasKey, ...settings}) => settings

/** Whether two versions of an agent hold the same settings. */
export const sameSettings = (a, b) => {
  const ordered = (value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .filter((name) => value[name] !== undefined)
            .sort()
            .map((name) => [name, ordered(value[name])])
        )
      : value
  return (
    JSON.stringify(ordered(settingsOf(a))) ===
    JSON.stringify(ordered(settingsOf(b)))
  )
}

/**
 * The agent to save: the edited settings on the agent as saved now, whose switch stays as it is. A schedule whose
 * change makes a run due is stamped at the save (calendar.js stamped): saving never runs the agent by itself.
 */
export const toSave = (draft, saved, now) => ({
  ...settingsOf(draft),
  enabled: saved.enabled,
  schedule: stamped(saved.schedule, draft.schedule, now),
})

/**
 * The agent `saved` (or null while it loads) as edited: {agent, isDirty, change(fn), discard(), keep(fn)}. `keep`
 * runs a save and drops the edit when it worked; `current()` is the edited agent now, before the page draws it.
 */
export function useAgentDraft(id, saved) {
  const [, redraw] = React.useReducer((n) => n + 1, 0)
  const [error, setError] = React.useState(null)
  const savedRef = React.useRef(saved)
  savedRef.current = saved
  const mounted = React.useRef(true)
  React.useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const set = React.useCallback(
    (draft) => {
      if (draft && savedRef.current && !sameSettings(draft, savedRef.current))
        drafts.set(id, draft)
      else drafts.delete(id)
      if (mounted.current) redraw()
    },
    [id]
  )
  const current = React.useCallback(
    () =>
      drafts.has(id) && savedRef.current
        ? {...drafts.get(id), enabled: savedRef.current.enabled}
        : savedRef.current,
    [id]
  )
  const change = React.useCallback(
    async (update) => {
      const next = update(current())
      set(next)
      const {hasKey, ...edited} = next
      try {
        const checked = await checkAgent(edited)
        // Changed again meanwhile: that change is checked in its turn.
        if (drafts.get(id) === next) set(checked)
        setError(null)
      } catch (e) {
        if (mounted.current) setError(agentErrorText(e))
      }
    },
    [current, id, set]
  )
  const discard = React.useCallback(() => set(null), [set])

  return {
    agent: current(),
    current,
    isDirty: drafts.has(id),
    hasChanges: React.useCallback(() => drafts.has(id), [id]),
    change,
    discard,
    error,
  }
}

/** Whether a move of the app to `url` waits for the person's answer: never one to a validation, which cannot wait. */
export const asksBefore = (url, currentUrl) =>
  url !== currentUrl && !/^\/validation(?:[/?#]|$)/u.test(url)

/**
 * Leaving the page with changes: Save, Don't save, or Stay. `save()` resolves to whether it worked; `title` and `text`
 * ask it otherwise (a new agent).
 */
export function LeaveDialog({hasChanges, save, discard, title, text}) {
  const {t} = useTranslation()
  const router = useRouter()
  const [target, setTarget] = React.useState(null)
  const [isSaving, setIsSaving] = React.useState(false)
  const free = React.useRef(false)

  React.useEffect(() => {
    const hold = (url) => {
      if (free.current || !hasChanges() || !asksBefore(url, router.asPath))
        return
      setTarget({url})
      const stopped = new Error('the page has changes not saved')
      stopped.cancelled = true
      router.events.emit('routeChangeError', stopped, url)
      // Next's router has no other way to stop a move than an error from here.
      throw stopped
    }
    // The move it stopped: no error of the app.
    const quiet = (event) => {
      if (event.reason?.message === 'the page has changes not saved')
        event.preventDefault()
    }
    // Back and forward: the window's history moved already, it returns to this page.
    const here = historyIndexOf(window.history.state)
    router.beforePopState(({as}) => {
      if (free.current || !hasChanges()) return true
      const moved = historyIndexOf(window.history.state) - here
      if (!moved) return false
      if (!asksBefore(as, router.asPath)) return true
      window.history.go(-moved)
      setTarget({moved})
      return false
    })
    router.events.on('routeChangeStart', hold)
    window.addEventListener('unhandledrejection', quiet)
    return () => {
      router.beforePopState(() => true)
      router.events.off('routeChangeStart', hold)
      window.removeEventListener('unhandledrejection', quiet)
    }
  }, [hasChanges, router])

  const leave = () => {
    free.current = true
    setTarget(null)
    if (target.moved) window.history.go(target.moved)
    else router.push(target.url)
  }

  return (
    <Dialog
      title={title || t('Save your changes?')}
      isOpen={target !== null}
      onClose={() => setTarget(null)}
    >
      <DialogBody>
        <Text>{text || t('This agent has changes that are not saved.')}</Text>
      </DialogBody>
      <DialogFooter>
        <SecondaryButton onClick={() => setTarget(null)}>
          {t('Stay')}
        </SecondaryButton>
        <SecondaryButton
          onClick={async () => {
            await discard()
            leave()
          }}
        >
          {t("Don't save")}
        </SecondaryButton>
        <PrimaryButton
          isLoading={isSaving}
          onClick={async () => {
            setIsSaving(true)
            const saved = await save()
            setIsSaving(false)
            if (saved) leave()
            // Refused: the page says why.
            else setTarget(null)
          }}
        >
          {t('Save')}
        </PrimaryButton>
      </DialogFooter>
    </Dialog>
  )
}
