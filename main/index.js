const {join, resolve} = require('path')
const {
  BrowserWindow,
  app,
  dialog,
  ipcMain,
  Tray,
  Menu,
  nativeImage,
  nativeTheme,
  net,
  protocol,
  safeStorage,
  session,
  shell,
  // eslint-disable-next-line import/no-extraneous-dependencies
} = require('electron')
const fs = require('fs-extra')
const i18next = require('i18next')
const macosVersion = require('macos-version')
const axios = require('axios')
const kill = require('tree-kill')
const {zoomIn, zoomOut, resetZoom} = require('./utils')
const {savedTheme} = require('./stores/settings')
const {damagedStores} = require('./stores/setup')
const {themeSource} = require('./theme')
const loadRoute = require('./utils/routes')
const {getI18nConfig} = require('./language')
const {searchImageSource, searchImages} = require('./image-search')
const {createAgent} = require('./agent/agent')
const {
  createAgentProfiles,
  validationAgentSettings,
} = require('./agent/profiles')
const {createAgentKey} = require('./agent/key')
const {openExternalUrl} = require('./safe-external-url')
const {RELEASES_API, createReleaseCheck} = require('./app-update-check')
const {isTrustedIpcSender} = require('./ipc-sender')
const {refuseBrotli} = require('./refuse-brotli')
const {
  installRendererProtocol,
  registerRendererScheme,
} = require('./renderer-protocol')
const {applyPrivateFileCreationMask} = require('./private-files')
const {
  SOURCE_PARTITION,
  migrateRendererStorage,
} = require('./renderer-storage-migration')
const {createDnaLinkInbox} = require('./dna-link-inbox')

applyPrivateFileCreationMask()
registerRendererScheme(protocol)

const isWin = process.platform === 'win32'
const isMac = process.platform === 'darwin'
const isLinux = process.platform === 'linux'
const isE2ESmoke = process.env.IDENA_E2E_SMOKE === '1'
// The end-to-end tests (scripts/e2e-social.js, -money, -validation) drive the built interface themselves.
const isE2E = isE2ESmoke || process.env.IDENA_E2E === '1'
const isDev = !app.isPackaged && !isE2E

app.allowRendererProcessReuse = true

if (process.env.NODE_ENV === 'e2e') {
  app.setPath('userData', join(app.getPath('userData'), 'tests'))
  fs.removeSync(app.getPath('userData'))
}

if (isWin) {
  app.setAppLogsPath(join(app.getPath('userData'), 'logs'))
}

const appVersion = global.appVersion || app.getVersion()

const logger = require('./logger')

logger.info('idena started', appVersion)

const {
  AUTO_UPDATE_EVENT,
  AUTO_UPDATE_COMMAND,
  NODE_COMMAND,
  NODE_EVENT,
  APP_INFO_COMMAND,
  APP_PATH_COMMAND,
  WINDOW_COMMAND,
  LOGGER_COMMAND,
  E2E_SMOKE_EVENT,
} = require('./channels')
const {
  startNode,
  downloadNode,
  updateNode,
  getCurrentVersion,
  cleanNodeState,
  getLastLogs,
  readNodeLogTail,
  getNodeLogsFile,
  getNodeChainDbFolder,
  getNodeFile,
  getNodeIpfsDir,
  installBundledNodeOverOther,
} = require('./idena-node')

const NodeUpdater = require('./node-updater')
const {createNodeProcess} = require('./node-process')
const {createAppBadge} = require('./app-badge')
const {createAgentAwake} = require('./agent-awake')
const {createQuitRequest} = require('./quit-request')
const {createNodeReports} = require('./node-reports')
const {READ_INTERVAL_MS} = require('./node-watch')
const {createNodeWatchdog} = require('./node-watchdog')
const {readIpfsConversion} = require('./ipfs-conversion')
const {createNodeOutputTail, nodeStopReason} = require('./node-stop-reason')
const {createRouterNet} = require('./router-net')
const {
  UPKEEP_INTERVAL_MS,
  createRouterPortService,
} = require('./router-port-service')

// Every request of the main process (node updates, release check, picture search, the node's RPC) refuses Brotli
// until the app's Node has the fix of CVE-2026-111497 (main/refuse-brotli.js).
refuseBrotli(axios)

let mainWindow
// The validation agent's request to keep the window's timers awake (main/agent-awake.js), made with the window.
let agentAwake = null
let didCreateMainWindow = false
let nodeDownloadPromise = null
let tray
let e2eSmokeFinished = false

const nodeUpdater = new NodeUpdater(logger)

// The built-in node's last output lines, for the troubleshooting screen's reason (main/node-stop-reason.js).
const nodeOutput = createNodeOutputTail()

// The built-in node's process (main/node-process.js): one at a time, stops that wait for the exit.
const nodeProcess = createNodeProcess({
  signal: (child, signal) =>
    new Promise((resolve) => {
      if (process.platform === 'win32') {
        try {
          child.kill(signal === 'SIGKILL' ? 'SIGKILL' : undefined)
        } catch (e) {
          logger.warn('error while signalling node', e.toString())
        }
        resolve()
        return
      }
      kill(child.pid, signal, (err) => {
        if (err) logger.warn('error while signalling node', err.toString())
        resolve()
      })
    }),
  onFailed(message, exit) {
    logger.error(message)
    sendMainWindowMsg(
      NODE_EVENT,
      'node-failed',
      nodeStopReason(nodeOutput.lines, exit)
    )
  },
  logger,
})

// The built-in node's RPC port, API key and IPFS port from its last start: the router port asks the node.
let nodeConnection = null

/** The built-in node's answer to `method` with `params`. */
async function nodeRpc(method, params = []) {
  if (!nodeConnection) throw new Error('the node has not started')
  const {data} = await axios.post(
    `http://localhost:${nodeConnection.rpcPort}`,
    {method, params, id: 1, key: nodeConnection.apiKey},
    {timeout: 5000}
  )
  if (data?.error) throw new Error(data.error.message)
  return data?.result
}

/** When the router port's upkeep first runs after a node start: the node answers its net_ calls by then. */
const ROUTER_UPKEEP_AFTER_START_MS = 60 * 1000

// The node's port on the router, opened by the user in the Advanced settings (main/router-port-service.js).
const routerPort = createRouterPortService({
  file: () => join(app.getPath('userData'), 'router-port.json'),
  net: createRouterNet(),
  nodeRpc,
  configuredPort: () => Number(nodeConnection?.ipfsPort) || null,
  nodeLogTail: () => readNodeLogTail(),
  logger,
})

// The agents (main/agent/agent.js, profiles.js): the file of agents and the services' encrypted keys in the user
// data folder's agent/ folder. settings.json and key.enc are the single agent's (before B-243): read while the new
// files do not exist, left for an older build.
const agentFile = (name) => join(app.getPath('userData'), 'agent', name)
const agentProfiles = createAgentProfiles({
  file: () => agentFile('agents.json'),
  singleFile: () => agentFile('settings.json'),
  partsFile: () => agentFile('agent-parts.json'),
  logger,
})
const agent = createAgent({
  settings: validationAgentSettings(agentProfiles),
  profiles: agentProfiles,
  pendingFile: () => agentFile('pending.json'),
  readPointsFile: () => agentFile('agent-read.json'),
  notify: (event) => sendMainWindowMsg('agent-event', event),
  key: createAgentKey({
    file: () => agentFile('keys.enc'),
    singleFile: () => agentFile('key.enc'),
    safeStorage,
  }),
  logger,
})

// Node reports and the restart of a built-in node that stopped answering (main/node-watchdog.js), as in the
// phone app's Advanced settings.
const nodeReports = createNodeReports({
  dir: () => join(app.getPath('userData'), 'node', 'reports'),
  logFile: () => getNodeLogsFile(),
  app: appVersion,
})
const nodeWatchdog = createNodeWatchdog({
  nodeProcess,
  async nodeAnswers() {
    if (!nodeConnection) throw new Error('the node has not started')
    // Any HTTP answer: a starting node answers its RPC with errors.
    await axios.post(
      `http://localhost:${nodeConnection.rpcPort}`,
      {method: 'bcn_syncing', params: [], id: 1, key: nodeConnection.apiKey},
      {timeout: 5000, validateStatus: () => true}
    )
  },
  reports: nodeReports,
  onRestart() {
    // As the 'restart-node' command: the renderer starts the node again with its settings.
    sendMainWindowMsg(NODE_EVENT, 'node-stopped')
    setTimeout(() => sendMainWindowMsg(NODE_EVENT, 'restart-node'), 1000)
  },
  logger,
})
setInterval(() => nodeWatchdog.read(), READ_INTERVAL_MS)

function finishE2ESmoke(ok, detail) {
  if (!isE2ESmoke || e2eSmokeFinished) return
  e2eSmokeFinished = true

  const message = String(detail || (ok ? 'renderer ready' : 'unknown failure'))
  if (ok) {
    console.log(`[e2e-smoke] ready: ${message}`)
  } else {
    console.error(`[e2e-smoke] failed: ${message}`)
  }

  setTimeout(() => app.exit(ok ? 0 : 1), 100)
}

const dnaLinks = createDnaLinkInbox()

// Windows shows an installed app's notifications under the id of its shortcut (build.appId in package.json).
if (isWin) app.setAppUserModelId('io.idena')

const isFirstInstance = app.requestSingleInstanceLock()

const extractDnaUrl = (argv) => argv.find((item) => item.startsWith('dna://'))

// Protocol handler for win32 and linux: a link that starts the app is in its arguments
if (isFirstInstance && (isWin || isLinux)) {
  dnaLinks.receive(extractDnaUrl(process.argv))
}

function isAppNavigationUrl(url) {
  try {
    const parsedUrl = new URL(String(url || ''))

    if (isDev) {
      return parsedUrl.origin === loadRoute.DEV_SERVER_ORIGIN
    }

    return loadRoute.isPackagedRendererUrl(parsedUrl)
  } catch {
    return false
  }
}

function installNavigationGuards(window) {
  window.webContents.setWindowOpenHandler(({url}) => {
    openExternalUrl(shell, url, logger)
    return {action: 'deny'}
  })

  window.webContents.on('will-navigate', (event, url) => {
    if (isAppNavigationUrl(url)) {
      return
    }

    event.preventDefault()
    openExternalUrl(shell, url, logger)
  })
}

function acceptIpcSender(event) {
  const trusted = isTrustedIpcSender(event, mainWindow, isAppNavigationUrl)
  if (!trusted) logger.warn('blocked IPC from an untrusted sender')
  return trusted
}

function requireIpcSender(event) {
  if (!acceptIpcSender(event)) {
    throw new Error('Blocked IPC from an untrusted sender')
  }
}

ipcMain.on(APP_INFO_COMMAND, (event) => {
  if (!acceptIpcSender(event)) {
    event.returnValue = null
    return
  }
  event.returnValue = {
    version: appVersion,
    locale: app.getLocale(),
    // The stores this process put aside (main/stores/setup.js), for the window's notice.
    damagedStores: damagedStores(),
  }
})

ipcMain.on(APP_PATH_COMMAND, (event, folder) => {
  if (!acceptIpcSender(event) || folder !== 'userData') {
    event.returnValue = null
    return
  }
  event.returnValue = app.getPath(folder)
})

const rendererLogLevels = new Set(['debug', 'info', 'warn', 'error'])
ipcMain.on(LOGGER_COMMAND, (event, level, message) => {
  if (!acceptIpcSender(event)) return
  if (
    rendererLogLevels.has(level) &&
    typeof message === 'string' &&
    message.length <= 16 * 1024
  ) {
    logger[level]({source: 'renderer'}, message)
  }
})

if (isE2ESmoke) {
  ipcMain.once(E2E_SMOKE_EVENT, (event, status, detail) => {
    if (!acceptIpcSender(event)) return
    finishE2ESmoke(status === 'ready', detail || status)
  })
}

if (isFirstInstance) {
  app.on('second-instance', (e, argv) => {
    // Protocol handler for win32 and linux
    // argv: An array of the second instance’s (command line / deep linked) arguments
    if (isWin || isLinux) {
      // Keep only command line / deep linked arguments
      handleDnaLink(extractDnaUrl(argv))
    }

    restoreWindow(mainWindow)
  })
} else {
  app.quit()
}

const createMainWindow = () => {
  didCreateMainWindow = true
  // The saved theme before the window opens: a forced light or dark theme does not flash the other one.
  try {
    nativeTheme.themeSource = themeSource(savedTheme())
  } catch (error) {
    logger.error('cannot read the saved theme', error.toString())
  }
  // The main process reads settings.json first: a damaged one is put aside here, and the window tells the user
  // (APP_INFO_COMMAND damagedStores).
  for (const store of damagedStores()) {
    logger.warn('A damaged saved file was put aside', store)
  }
  mainWindow = new BrowserWindow({
    title: app.name,
    width: 1080,
    height: 740,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
      webSecurity: true,
      preload: join(__dirname, 'preload.js'),
    },
    icon: resolve(__dirname, 'static', 'icon-128@2x.png'),
    show: false,
  })

  installNavigationGuards(mainWindow)
  // A reload or a crash ends what the page was doing: an approved agent action waits again (B-243).
  mainWindow.webContents.on('did-finish-load', () => agent.windowLoaded())
  // A validation agent's timers kept awake end with the page that asked for it (B-302): reset when a load starts, so
  // a request the new page sends early is kept.
  agentAwake = createAgentAwake((throttled) =>
    mainWindow.webContents.setBackgroundThrottling(throttled)
  )
  mainWindow.webContents.on('did-start-loading', () => agentAwake.reset())

  if (isE2ESmoke) {
    mainWindow.webContents.once('preload-error', (_event, preloadPath, error) =>
      finishE2ESmoke(false, `preload error: ${preloadPath}: ${error.message}`)
    )
    mainWindow.webContents.once(
      'did-fail-load',
      (_event, errorCode, errorDescription) =>
        finishE2ESmoke(
          false,
          `renderer load failed (${errorCode}): ${errorDescription}`
        )
    )
    mainWindow.webContents.once('render-process-gone', (_event, details) =>
      finishE2ESmoke(false, `renderer exited: ${details.reason}`)
    )
  }

  loadRoute(mainWindow, 'home')

  mainWindow.once('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.on('close', (e) => {
    if (mainWindow.forceClose) {
      return
    }
    e.preventDefault()
    mainWindow.hide()
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // On Windows the mouse's back and forward buttons come as app commands, which Electron does not act on (on Linux
  // the page itself goes back: acting here too would go back twice).
  mainWindow.on('app-command', (_event, command) => {
    if (!isWin) return
    const history = mainWindow?.webContents.navigationHistory
    if (command === 'browser-backward' && history?.canGoBack()) history.goBack()
    if (command === 'browser-forward' && history?.canGoForward())
      history.goForward()
  })
}

const showMainWindow = () => {
  if (mainWindow) {
    mainWindow.show()
    mainWindow.focus()
  }
}

function restoreWindow(window = mainWindow) {
  if (window) {
    if (window.isMinimized()) window.restore()
    window.show()
    window.focus()
  }
}

function handleDnaLink(url) {
  const link = dnaLinks.receive(url)
  if (link) sendMainWindowMsg('DNA_LINK', link)
}

const createMenu = () => {
  const application = {
    label: 'Idena',
    submenu: [
      {
        label: i18next.t('About Idena'),
        role: 'about',
      },
      {
        type: 'separator',
      },
      {
        label: i18next.t('Toggle Developer Tools'),
        role: 'toggleDevTools',
        visible: false,
      },
      {
        label: i18next.t('Quit'),
        accelerator: 'Cmd+Q',
        role: 'quit',
      },
    ],
  }

  const edit = {
    label: i18next.t('Edit'),
    submenu: [
      {
        label: i18next.t('Undo'),
        accelerator: 'CmdOrCtrl+Z',
        role: 'undo',
      },
      {
        label: i18next.t('Redo'),
        accelerator: 'Shift+CmdOrCtrl+Z',
        role: 'redo',
      },
      {
        type: 'separator',
      },
      {
        label: i18next.t('Cut'),
        accelerator: 'CmdOrCtrl+X',
        role: 'cut',
      },
      {
        label: i18next.t('Copy'),
        accelerator: 'CmdOrCtrl+C',
        role: 'copy',
      },
      {
        label: i18next.t('Paste'),
        accelerator: 'CmdOrCtrl+V',
        role: 'paste',
      },
      {
        label: i18next.t('Select All'),
        accelerator: 'CmdOrCtrl+A',
        role: 'selectAll',
      },
    ],
  }

  const view = {
    label: i18next.t('View_menu'),
    submenu: [
      {
        label: i18next.t('Toggle Full Screen'),
        role: 'togglefullscreen',
        accelerator: isWin ? 'F11' : 'Ctrl+Command+F',
      },
      {
        type: 'separator',
      },
      {
        label: i18next.t('Zoom In'),
        accelerator: 'CmdOrCtrl+=',
        click: (_, window) => {
          zoomIn(window)
        },
      },
      {
        label: i18next.t('Zoom Out'),
        accelerator: 'CmdOrCtrl+-',
        click: (_, window) => {
          zoomOut(window)
        },
      },
      {
        label: i18next.t('Actual Size'),
        accelerator: 'CmdOrCtrl+0',
        click: (_, window) => {
          resetZoom(window)
        },
      },
    ],
  }

  const help = {
    label: i18next.t('Help'),
    submenu: [
      {
        label: i18next.t('Website'),
        click: () => {
          openExternalUrl(shell, 'https://idena.io/', logger)
        },
      },
      {
        label: i18next.t('Report a problem'),
        click: () => {
          openExternalUrl(
            shell,
            'https://github.com/truongfelix/idena-desktop/issues',
            logger
          )
        },
      },
      {
        type: 'separator',
      },
      {
        label: i18next.t('Toggle Developer Tools'),
        role: 'toggleDevTools',
      },
    ],
  }

  const template = [application, edit, view, help]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function trayIcon() {
  const icon = 'icon-16-white@2x.png'
  return isMac
    ? `icon-16${nativeTheme.shouldUseDarkColors ? '-white' : ''}@2x.png`
    : icon
}

// The Social news on the dock, taskbar and tray icons (main/app-badge.js), counted by the renderer.
const appBadge = createAppBadge({
  app,
  nativeImage,
  tray: () => tray,
  window: () => mainWindow,
  trayImagePath: () => resolve(__dirname, 'static', 'tray', trayIcon()),
  t: (text, options) => i18next.t(text, options),
})

ipcMain.on('app-badge', (event, count) => {
  if (!acceptIpcSender(event)) return
  appBadge.set(count)
})

if (isMac) {
  nativeTheme.on('updated', () => {
    appBadge.refresh()
  })
}

const createTray = () => {
  tray = new Tray(resolve(__dirname, 'static', 'tray', trayIcon()))

  if (isWin) {
    tray.on('click', showMainWindow)
  }

  const contextMenu = Menu.buildFromTemplate([
    {
      label: i18next.t('Open Idena'),
      click: showMainWindow,
    },
    {
      type: 'separator',
    },
    {
      label: i18next.t('Quit'),
      accelerator: 'Cmd+Q',
      role: 'quit',
    },
  ])
  tray.setContextMenu(contextMenu)
}

function createStorageMigrationWindow(windowSession) {
  const window = new BrowserWindow({
    show: false,
    paintWhenInitiallyHidden: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      ...(windowSession ? {session: windowSession} : {}),
    },
  })
  window.webContents.setWindowOpenHandler(() => ({action: 'deny'}))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  return window
}

// Prepare the renderer once the app is ready
app.on('ready', async () => {
  if (!isDev) {
    try {
      installRendererProtocol({
        appPath: app.getAppPath(),
        net,
        protocol,
      })
    } catch (error) {
      logger.error('cannot install packaged renderer protocol', error)
      app.quit()
      return
    }

    // Before the first page opens: the official app's ad drafts move to this app's origin.
    await migrateRendererStorage({
      appPath: app.getAppPath(),
      userDataPath: app.getPath('userData'),
      createWindow: createStorageMigrationWindow,
      getSourceSession: () => session.fromPartition(SOURCE_PARTITION),
      fs,
      logger,
    })
  }

  const i18nConfig = getI18nConfig()

  i18next.init(i18nConfig, (err) => {
    if (err) {
      logger.error(err)
    }

    createMainWindow()

    if (!isDev) {
      createMenu()
    }

    createTray()
  })
})

ipcMain.on(WINDOW_COMMAND, (event, command, data) => {
  if (!acceptIpcSender(event)) return
  switch (command) {
    case 'toggle-full-screen': {
      if (!mainWindow) return
      mainWindow.setFullScreen(!mainWindow.isFullScreen())
      break
    }
    // The user's theme choice (main/theme.js): the window sends it at its start and on each change.
    case 'theme': {
      nativeTheme.themeSource = themeSource(data?.source)
      break
    }
    // An agent acts in the validation (B-302): the window's timers keep their time while it is hidden or minimized,
    // so Autopilot answers and submits on time; back to the default when it stops.
    case 'agent-awake': {
      agentAwake?.set(data?.source, Boolean(data?.on))
      break
    }
    default:
  }
})

if (!app.isDefaultProtocolClient('dna')) {
  // Define custom protocol handler. Deep linking works on packaged versions of the application!
  app.setAsDefaultProtocolClient('dna')
}

app.on('will-finish-launching', () => {
  // Protocol handler for osx
  app.on('open-url', (event, url) => {
    event.preventDefault()
    handleDnaLink(url)
    restoreWindow(mainWindow)
  })
})

let didConfirmQuit = false

const quitRequest = createQuitRequest({
  ask: () => sendMainWindowMsg('confirm-quit'),
  quit: (reason) => {
    logger.info('quit:', reason)
    didConfirmQuit = true
    app.quit()
  },
})

// A window that can answer the quit confirmation (asked only when the node mines: renderer ConfirmQuit).
const canConfirmQuit = () =>
  Boolean(mainWindow) &&
  !mainWindow.isDestroyed() &&
  !mainWindow.webContents.isCrashed()

app.on('before-quit', (e) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show()
    mainWindow.focus()
  }

  if (didConfirmQuit || isDev || !canConfirmQuit()) {
    didConfirmQuit = true
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.forceClose = true
  } else {
    e.preventDefault()
    quitRequest.request()
  }
})

// The node is a child process: quitting would leave it running (on Linux and macOS until its next log line
// kills it with SIGPIPE, without a clean shutdown) and a quick restart of the app would find its ports and
// database taken. Stop it first, then quit.
let nodeStoppedForQuit = false
app.on('will-quit', (e) => {
  if (nodeStoppedForQuit || !nodeProcess.current) return
  e.preventDefault()
  nodeStoppedForQuit = true
  nodeProcess
    .stop()
    .then((log) => logger.info(log))
    .catch((err) => logger.error('error while stopping node', err.toString()))
    .finally(() => app.quit())
})

ipcMain.on('confirm-quit', (event) => {
  if (!acceptIpcSender(event)) return
  quitRequest.confirmed()
})

// The page shows "Are you sure you want to exit?": the person decides, no timeout.
ipcMain.on('confirm-quit-asked', (event) => {
  if (!acceptIpcSender(event)) return
  quitRequest.asked()
})

app.on('activate', showMainWindow)

app.on('window-all-closed', () => {
  // The storage migration's hidden window closes before the main window exists.
  if (!isMac && didCreateMainWindow) {
    app.quit()
  }
})

ipcMain.handle('CHECK_DNA_LINK', (event) => {
  requireIpcSender(event)
  return dnaLinks.pending()
})

ipcMain.on('DNA_LINK_HANDLED', (event, id) => {
  if (!acceptIpcSender(event)) return
  dnaLinks.markHandled(id)
})

ipcMain.on(NODE_COMMAND, async (event, command, data) => {
  if (!acceptIpcSender(event)) return
  logger.info(`new node command`, command, data)
  switch (command) {
    case 'init-local-node': {
      if (macosVersion.isMacOS && macosVersion.is('<10.15')) {
        return sendMainWindowMsg(NODE_EVENT, 'unsupported-macos-version')
      }

      // Our bundled node replaces another one first (the official app's: same userData folder).
      const installBundled = nodeProcess.current
        ? Promise.resolve(false)
        : installBundledNodeOverOther().catch((e) => {
            logger.error(
              'error while installing the bundled node',
              e.toString()
            )
            return false
          })
      installBundled
        .then(() => getCurrentVersion())
        .then((version) => {
          sendMainWindowMsg(NODE_EVENT, 'node-ready', version)
        })
        .catch((e) => {
          logger.error('error while getting current node version', e.toString())
          if (nodeDownloadPromise) {
            return
          }
          nodeDownloadPromise = downloadNode((info) => {
            sendMainWindowMsg(AUTO_UPDATE_EVENT, 'node-download-progress', info)
          })
            .then(() =>
              nodeProcess.stop().then(async (log) => {
                logger.info(log)
                sendMainWindowMsg(NODE_EVENT, 'node-stopped')
                await updateNode()
                sendMainWindowMsg(NODE_EVENT, 'node-ready')
              })
            )
            .catch((err) => {
              sendMainWindowMsg(NODE_EVENT, 'node-failed')
              logger.error('error while downloading node', err.toString())
            })
            .finally(() => {
              nodeDownloadPromise = null
            })
        })
      break
    }
    case 'start-local-node': {
      nodeConnection = {
        rpcPort: data.rpcPort,
        apiKey: data.apiKey,
        ipfsPort: data.ipfsPort,
      }
      nodeProcess
        .start(() => {
          nodeOutput.clear()
          // The node's one-time IPFS conversion (main/ipfs-conversion.js), shown on the sync screen.
          let ipfsConversion = null
          sendMainWindowMsg(NODE_EVENT, 'ipfs-conversion', ipfsConversion)
          return startNode(
            data.rpcPort,
            data.tcpPort,
            data.ipfsPort,
            data.apiKey,
            data.autoActivateMining,
            data.nodeOptions,
            isDev,
            (log) => {
              nodeWatchdog.logged(log)
              nodeOutput.add(log)
              sendMainWindowMsg(NODE_EVENT, 'node-log', log)
              const conversion = readIpfsConversion(ipfsConversion, log)
              if (conversion !== ipfsConversion) {
                ipfsConversion = conversion
                sendMainWindowMsg(NODE_EVENT, 'ipfs-conversion', conversion)
              }
            }
          )
        })
        .then(({child, started}) => {
          if (started) nodeWatchdog.started()
          // A node started anew announces nothing: the router port's upkeep gives it the opening once it answers,
          // rather than at the next 5-minute run.
          setTimeout(() => {
            routerPort
              .upkeep()
              .catch((e) =>
                logger.warn('router port upkeep failed', e.toString())
              )
          }, ROUTER_UPKEEP_AFTER_START_MS)
          logger.info(
            started
              ? `node started, PID: ${child.pid}`
              : `node already running, PID: ${child.pid}`
          )
          sendMainWindowMsg(NODE_EVENT, 'node-started', {
            nodeOptions: child.nodeOptions,
            nodeOptionsSupported: child.nodeOptionsSupported,
          })
        })
        .catch((e) => {
          // The node did not start at all (a binary missing or refused): its error is the reason.
          sendMainWindowMsg(NODE_EVENT, 'node-failed', {
            cause: null,
            line: e.toString(),
          })
          logger.error('error while starting node', e.toString())
        })
      break
    }
    case 'stop-local-node': {
      nodeProcess
        .stop()
        .then((log) => {
          logger.info(log)
          sendMainWindowMsg(NODE_EVENT, 'node-stopped')
        })
        .catch((e) => {
          sendMainWindowMsg(NODE_EVENT, 'node-failed')
          logger.error('error while stopping node', e.toString())
        })
      break
    }
    case 'clean-state': {
      // The stop waits for the node to exit: the chain DB is deleted only once it is closed.
      nodeProcess
        .stop()
        .then((log) => {
          logger.info(log)
          sendMainWindowMsg(NODE_EVENT, 'node-stopped')
          cleanNodeState()
          sendMainWindowMsg(NODE_EVENT, 'state-cleaned')
        })
        .catch((e) => {
          sendMainWindowMsg(NODE_EVENT, 'node-failed')
          logger.error('error while stopping node', e.toString())
        })
      break
    }
    case 'restart-node': {
      nodeProcess
        .stop()
        .then((log) => {
          logger.info(log)
          sendMainWindowMsg(NODE_EVENT, 'node-stopped')
        })
        .then(
          () =>
            new Promise((resolve) => {
              setTimeout(resolve, 1000)
            })
        )
        .then(() => {
          sendMainWindowMsg(NODE_EVENT, 'restart-node')
        })
        .catch((e) => {
          sendMainWindowMsg(NODE_EVENT, 'node-failed')
          logger.error('error while stopping node', e.toString())
        })

      break
    }
    case 'get-last-logs': {
      getLastLogs()
        .then((logs) => {
          sendMainWindowMsg(NODE_EVENT, 'last-node-logs', logs)
        })
        .catch((e) => {
          logger.error('error while reading logs', e.toString())
        })
      break
    }

    case 'troubleshooting-restart-node': {
      await nodeProcess
        .stop()
        .then((log) => logger.info(log))
        .catch((e) => logger.error('error while stopping node', e.toString()))

      return sendMainWindowMsg(NODE_EVENT, 'troubleshooting-restart-node')
    }

    case 'troubleshooting-update-node': {
      if (nodeDownloadPromise) return

      await nodeProcess
        .stop()
        .then((log) => logger.info(log))
        .catch((e) => logger.error('error while stopping node', e.toString()))

      sendMainWindowMsg(NODE_EVENT, 'troubleshooting-update-node')

      nodeDownloadPromise = downloadNode((info) => {
        sendMainWindowMsg(AUTO_UPDATE_EVENT, 'node-download-progress', info)
      })
        .then(async () => {
          await updateNode()
          sendMainWindowMsg(NODE_EVENT, 'node-ready')
        })
        .catch((err) => {
          sendMainWindowMsg(NODE_EVENT, 'node-failed')
          logger.error('error while downloading node', err.toString())
        })
        .finally(() => {
          nodeDownloadPromise = null
        })

      break
    }

    case 'troubleshooting-reset-node': {
      await nodeProcess
        .stop()
        .then((log) => logger.info(log))
        .catch((e) => logger.error('error while stopping node', e.toString()))

      try {
        await fs.remove(getNodeFile())
        await fs.remove(getNodeChainDbFolder())
        await fs.remove(getNodeIpfsDir())

        sendMainWindowMsg(NODE_EVENT, 'troubleshooting-reset-node')
      } catch (e) {
        logger.error('error deleting idenachain.db', e.toString())
        sendMainWindowMsg(NODE_EVENT, 'node-failed')
      }

      break
    }
    default:
  }
})

// The app's release check (main/app-update-check.js): nothing goes to GitHub until the user turns it on.
const releaseCheck = createReleaseCheck({
  async fetchReleases() {
    const {data} = await axios.get(RELEASES_API, {timeout: 30000})
    return data
  },
  appVersion,
  onRelease(release) {
    sendMainWindowMsg(AUTO_UPDATE_EVENT, 'ui-update-ready', release)
  },
  logger,
})

nodeUpdater.on('update-available', (info) => {
  sendMainWindowMsg(AUTO_UPDATE_EVENT, 'node-update-available', info)
})

nodeUpdater.on('download-progress', (info) => {
  sendMainWindowMsg(AUTO_UPDATE_EVENT, 'node-download-progress', info)
})

nodeUpdater.on('update-downloaded', (info) => {
  sendMainWindowMsg(AUTO_UPDATE_EVENT, 'node-update-ready', info)
})

ipcMain.on(AUTO_UPDATE_COMMAND, async (event, command, data) => {
  if (!acceptIpcSender(event)) return
  logger.info(`new autoupdate command`, command, data)
  switch (command) {
    case 'start-checking': {
      nodeUpdater.checkForUpdates(data.nodeCurrentVersion, data.isInternalNode)
      break
    }
    case 'update-ui': {
      openExternalUrl(shell, releaseCheck.pageUrl, logger)
      break
    }
    // The user's setting (ruling Q-50): the window sends it at its start and on each change.
    case 'release-check': {
      if (!isDev) releaseCheck.setEnabled(data?.enabled === true)
      break
    }
    case 'update-node': {
      nodeProcess
        .stop()
        .then(async () => {
          sendMainWindowMsg(NODE_EVENT, 'node-stopped')
          await updateNode()
          sendMainWindowMsg(NODE_EVENT, 'node-ready')
          sendMainWindowMsg(AUTO_UPDATE_EVENT, 'node-updated')
        })
        .catch((e) => {
          sendMainWindowMsg(NODE_EVENT, 'node-failed')
          sendMainWindowMsg(AUTO_UPDATE_EVENT, 'node-update-failed')
          logger.error('error while updating node', e.toString())
        })
      break
    }
    default:
  }
})

ipcMain.on('reload', (event) => {
  if (!acceptIpcSender(event)) return
  loadRoute(mainWindow, 'home')
})

ipcMain.on('showMainWindow', (event) => {
  if (!acceptIpcSender(event)) return
  showMainWindow()
})

function sendMainWindowMsg(channel, message, data) {
  if (!mainWindow || !mainWindow.webContents || mainWindow.forceClose) {
    return
  }
  try {
    mainWindow.webContents.send(channel, message, data)
  } catch (e) {
    logger.error('cannot send msg to main window', e.toString())
  }
}

// With a source's name, that source alone (the renderer shows each one's pictures as it answers, B-33).
ipcMain.handle('search-image', async (event, query, source) => {
  requireIpcSender(event)
  if (source !== undefined) return searchImageSource(query, source, {logger})
  return searchImages(query, {logger})
})

ipcMain.handle('agent', async (event, command, data) => {
  requireIpcSender(event)
  return agent.handle(command, data)
})

ipcMain.handle('router-port', async (event, command, data) => {
  requireIpcSender(event)
  switch (command) {
    case 'status':
      return routerPort.status({retry: data?.retry === true})
    case 'search-again':
      return routerPort.searchAgain()
    case 'open':
      return routerPort.open({endMs: Number(data?.endMs)})
    case 'close':
      return routerPort.close()
    default:
      throw new Error('unknown router port command')
  }
})

/** What the Node reports row of the Advanced settings shows. */
function nodeReportsStatus() {
  const latest = nodeReports.latest()
  return {
    restarts: nodeReports.restarts(),
    latest: latest && {name: latest.name, madeAt: latest.madeAt},
    nodeRuns: Boolean(nodeProcess.current),
  }
}

ipcMain.handle('node-reports', async (event, command) => {
  requireIpcSender(event)
  switch (command) {
    case 'status':
      return nodeReportsStatus()
    case 'make':
      nodeWatchdog.makeReport()
      return nodeReportsStatus()
    case 'save': {
      const latest = nodeReports.latest()
      if (!latest) throw new Error('there is no report')
      const {canceled, filePath} = await dialog.showSaveDialog(mainWindow, {
        defaultPath: join(app.getPath('downloads'), latest.name),
        filters: [{name: 'Text', extensions: ['txt']}],
      })
      if (canceled || !filePath) return {saved: false}
      await fs.copy(latest.file, filePath)
      return {saved: true}
    }
    default:
      throw new Error('unknown node reports command')
  }
})

setInterval(() => {
  routerPort
    .upkeep()
    .catch((e) => logger.warn('router port upkeep failed', e.toString()))
}, UPKEEP_INTERVAL_MS)
