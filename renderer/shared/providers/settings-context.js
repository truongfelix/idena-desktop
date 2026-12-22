import React, {useCallback, useEffect, useMemo} from 'react'
import semver from 'semver'
import {usePersistence} from '../hooks/use-persistent-state'
import {loadPersistentState} from '../utils/persist'
import {BASE_API_URL, BASE_INTERNAL_API_PORT} from '../api/api-client'
import useLogger from '../hooks/use-logger'
import {randomApiKey} from '../utils/random-api-key'
import {AVAILABLE_LANGS} from '../../i18n'
import {WINDOW_COMMAND} from '../../../main/channels'
import {themeSource} from '../../../main/theme'

const SETTINGS_INITIALIZE = 'SETTINGS_INITIALIZE'
const TOGGLE_USE_EXTERNAL_NODE = 'TOGGLE_USE_EXTERNAL_NODE'
const TOGGLE_RUN_INTERNAL_NODE = 'TOGGLE_RUN_INTERNL_NODE'
const UPDATE_UI_VERSION = 'UPDATE_UI_VERSION'
const SET_INTERNAL_KEY = 'SET_INTERNAL_KEY'
const SET_CONNECTION_DETAILS = 'SET_CONNECTION_DETAILS'
const TOGGLE_AUTO_ACTIVATE_MINING = 'TOGGLE_AUTO_ACTIVATE_MINING'
const SET_NODE_OPTIONS = 'SET_NODE_OPTIONS'
const SET_IMAGE_SEARCH = 'SET_IMAGE_SEARCH'
const SET_RELEASE_CHECK = 'SET_RELEASE_CHECK'
const SET_THEME = 'SET_THEME'
const SET_REMINDER = 'SET_REMINDER'
const SET_KEY_BACKUP = 'SET_KEY_BACKUP'
const SET_KEY_BACKUP_LATER = 'SET_KEY_BACKUP_LATER'
const SET_FLIP_KEEP_PROPORTIONS = 'SET_FLIP_KEEP_PROPORTIONS'
const SET_FLIP_ADVERSARIAL_SOURCE = 'SET_FLIP_ADVERSARIAL_SOURCE'

const CHANGE_LANGUAGE = 'CHANGE_LANGUAGE'

// The built-in node's Advanced settings: the write buffers of its chain database and IPFS datastore in MiB
// (main/node-write-buffer.js), its peer level and IPFS connection limit (main/node-peers.js), its direct peers
// ({id, name} each) and the name in its own peer code (main/direct-peers.js). The defaults are the official
// Idena node's, as in the phone app. Settings saved before one of them existed get its default at load.
const NODE_OPTION_DEFAULTS = {
  dbWriteBufferMiB: 4,
  ipfsWriteBufferMiB: 4,
  peerLevel: 'normal',
  ipfsConnections: 50,
  directPeers: [],
  ownPeerName: '',
}

const initialState = {
  url: BASE_API_URL,
  internalPort: BASE_INTERNAL_API_PORT,
  tcpPort: 50505,
  ipfsPort: 50506,
  uiVersion: global.appVersion,
  useExternalNode: false,
  runInternalNode: true,
  internalApiKey: randomApiKey(),
  externalApiKey: '',
  lng: AVAILABLE_LANGS[0],
  autoActivateMining: true,
  ...NODE_OPTION_DEFAULTS,
}

if (global.env && global.env.NODE_ENV === 'e2e') {
  initialState.url = global.env.NODE_MOCK
  initialState.runInternalNode = false
  initialState.useExternalNode = true
}

function settingsReducer(state, action) {
  switch (action.type) {
    case TOGGLE_USE_EXTERNAL_NODE: {
      return {...state, useExternalNode: action.data}
    }
    case TOGGLE_RUN_INTERNAL_NODE: {
      const newState = {...state, runInternalNode: action.data}
      if (newState.runInternalNode) {
        newState.useExternalNode = false
      }
      return newState
    }
    case SETTINGS_INITIALIZE:
      return {
        ...initialState,
        ...state,
        initialized: true,
      }
    case UPDATE_UI_VERSION: {
      return {
        ...state,
        uiVersion: action.data,
      }
    }
    case SET_INTERNAL_KEY: {
      return {
        ...state,
        internalApiKey: action.data,
      }
    }
    case SET_CONNECTION_DETAILS: {
      const {url, apiKey} = action
      return {
        ...state,
        url,
        externalApiKey: apiKey,
      }
    }
    case CHANGE_LANGUAGE: {
      return {
        ...state,
        lng: action.lng,
      }
    }
    case TOGGLE_AUTO_ACTIVATE_MINING: {
      return {
        ...state,
        autoActivateMining: !state.autoActivateMining,
      }
    }
    case SET_NODE_OPTIONS: {
      return {
        ...state,
        ...action.data,
      }
    }
    // imageSearch: the user's answer about the web picture search (flips); absent until asked.
    case SET_IMAGE_SEARCH: {
      return {
        ...state,
        imageSearch: action.allowed,
      }
    }
    // releaseCheck: the user's answer about the check for new releases (ruling Q-50); absent until asked.
    case SET_RELEASE_CHECK: {
      return {
        ...state,
        releaseCheck: action.enabled,
      }
    }
    // theme: 'system', 'light' or 'dark' (main/theme.js); absent until chosen, which follows the system.
    case SET_THEME: {
      return {
        ...state,
        theme: themeSource(action.theme),
      }
    }
    // remindersOff: the kinds of reminders turned off (utils/reminders.js); absent while all are on.
    case SET_REMINDER: {
      const others = (state.remindersOff ?? []).filter(
        (kind) => kind !== action.kind
      )
      return {
        ...state,
        remindersOff: action.on ? others : [...others, action.kind],
      }
    }
    // keyBackups: when a backup of an address's private key was last opened here ({address: ms}).
    case SET_KEY_BACKUP: {
      return {
        ...state,
        keyBackups: {
          ...state.keyBackups,
          [action.address.toLowerCase()]: action.at,
        },
      }
    }
    // keyBackupLaterAt: when "Later" was last answered to the reminder of the backup.
    case SET_KEY_BACKUP_LATER: {
      return {
        ...state,
        keyBackupLaterAt: action.at,
      }
    }
    // flipKeepProportions: the flip editor's "Keep proportions" box; absent until changed, which keeps them.
    case SET_FLIP_KEEP_PROPORTIONS: {
      return {
        ...state,
        flipKeepProportions: action.keep,
      }
    }
    // flipAdversarialSource: what the nonsense picture is made from (protect step, B-199): 'story', 'search'
    // or 'both'; absent until changed, which reads as 'both' (adversarialSourceChoice).
    case SET_FLIP_ADVERSARIAL_SOURCE: {
      return {
        ...state,
        flipAdversarialSource: action.source,
      }
    }
    default:
      return state
  }
}

// Written by the View menu and the page's Ctrl+wheel zoom (main/utils.js, components/layout.js): the settings
// state leaves it out, and its writes keep the saved value.
const SAVED_ELSEWHERE = ['zoomLevel']

function withoutSavedElsewhere(settings) {
  const result = {...settings}
  for (const key of SAVED_ELSEWHERE) delete result[key]
  return result
}

const SettingsStateContext = React.createContext()
const SettingsDispatchContext = React.createContext()

// eslint-disable-next-line react/prop-types
export function SettingsProvider({children}) {
  const [state, dispatch] = usePersistence(
    useLogger(
      React.useReducer(settingsReducer, {
        autoActivateMining: initialState.autoActivateMining,
        ...NODE_OPTION_DEFAULTS,
        ...withoutSavedElsewhere(
          loadPersistentState('settings') || initialState
        ),
      })
    ),
    'settings',
    undefined,
    SAVED_ELSEWHERE
  )

  useEffect(() => {
    if (!state.initialized) {
      dispatch({
        type: SETTINGS_INITIALIZE,
      })
    }
  }, [dispatch, state.initialized])

  // The main process applies the theme (nativeTheme): sent at the start and on each change.
  const theme = themeSource(state.theme)
  useEffect(() => {
    global.ipcRenderer?.send(WINDOW_COMMAND, 'theme', {source: theme})
  }, [theme])

  useEffect(() => {
    if (!state.internalApiKey) {
      dispatch({type: SET_INTERNAL_KEY, data: randomApiKey()})
    }
  })

  useEffect(() => {
    if (
      state.uiVersion &&
      global.appVersion &&
      semver.lt(state.uiVersion, global.appVersion)
    ) {
      dispatch({type: UPDATE_UI_VERSION, data: global.appVersion})
    }
  })

  const toggleUseExternalNode = useCallback(
    (enable) => {
      dispatch({type: TOGGLE_USE_EXTERNAL_NODE, data: enable})
    },
    [dispatch]
  )

  const toggleRunInternalNode = useCallback(
    (run) => {
      dispatch({type: TOGGLE_RUN_INTERNAL_NODE, data: run})
    },
    [dispatch]
  )

  const changeLanguage = useCallback(
    (lng) => dispatch({type: CHANGE_LANGUAGE, lng}),
    [dispatch]
  )

  const toggleAutoActivateMining = useCallback(() => {
    dispatch({type: TOGGLE_AUTO_ACTIVATE_MINING})
  }, [dispatch])

  // `options`: some of dbWriteBufferMiB, ipfsWriteBufferMiB, peerLevel, ipfsConnections, directPeers,
  // ownPeerName.
  const setNodeOptions = useCallback(
    (options) => dispatch({type: SET_NODE_OPTIONS, data: options}),
    [dispatch]
  )

  const setImageSearch = useCallback(
    (allowed) => dispatch({type: SET_IMAGE_SEARCH, allowed}),
    [dispatch]
  )

  const setReleaseCheck = useCallback(
    (enabled) => dispatch({type: SET_RELEASE_CHECK, enabled}),
    [dispatch]
  )

  const setTheme = useCallback(
    (choice) => dispatch({type: SET_THEME, theme: choice}),
    [dispatch]
  )

  const setReminder = useCallback(
    (kind, on) => dispatch({type: SET_REMINDER, kind, on}),
    [dispatch]
  )

  const setKeyBackup = useCallback(
    (address) => dispatch({type: SET_KEY_BACKUP, address, at: Date.now()}),
    [dispatch]
  )

  const setKeyBackupLater = useCallback(
    () => dispatch({type: SET_KEY_BACKUP_LATER, at: Date.now()}),
    [dispatch]
  )

  const setFlipKeepProportions = useCallback(
    (keep) => dispatch({type: SET_FLIP_KEEP_PROPORTIONS, keep: Boolean(keep)}),
    [dispatch]
  )

  const setFlipAdversarialSource = useCallback(
    (source) => dispatch({type: SET_FLIP_ADVERSARIAL_SOURCE, source}),
    [dispatch]
  )

  const setConnectionDetails = useCallback(
    ({url, apiKey}) => {
      dispatch({type: SET_CONNECTION_DETAILS, url, apiKey})
    },
    [dispatch]
  )

  return (
    <SettingsStateContext.Provider value={state}>
      <SettingsDispatchContext.Provider
        value={useMemo(
          () => ({
            toggleUseExternalNode,
            toggleRunInternalNode,
            changeLanguage,
            setConnectionDetails,
            toggleAutoActivateMining,
            setNodeOptions,
            setImageSearch,
            setReleaseCheck,
            setTheme,
            setReminder,
            setKeyBackup,
            setKeyBackupLater,
            setFlipKeepProportions,
            setFlipAdversarialSource,
          }),
          [
            changeLanguage,
            setConnectionDetails,
            setImageSearch,
            setKeyBackup,
            setKeyBackupLater,
            setNodeOptions,
            setReleaseCheck,
            setReminder,
            setTheme,
            setFlipKeepProportions,
            setFlipAdversarialSource,
            toggleAutoActivateMining,
            toggleRunInternalNode,
            toggleUseExternalNode,
          ]
        )}
      >
        {children}
      </SettingsDispatchContext.Provider>
    </SettingsStateContext.Provider>
  )
}

export function useSettingsState() {
  const context = React.useContext(SettingsStateContext)
  if (context === undefined) {
    throw new Error(
      'useSettingsState must be used within a SettingsStateProvider'
    )
  }
  return context
}

export function useSettingsDispatch() {
  const context = React.useContext(SettingsDispatchContext)
  if (context === undefined) {
    throw new Error(
      'useSettingsDispatch must be used within a SettingsDispatchContext'
    )
  }
  return context
}

export function useSettings() {
  return [useSettingsState(), useSettingsDispatch()]
}
