import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  powerMonitor,
  screen,
  session,
  shell,
  Tray
} from 'electron'
import { extname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { encodeBackup, parseBackup } from './backup'
import {
  commandSchema,
  defaults,
  type Command,
  type Data,
  type Notice,
  type Snapshot,
  type WindowAction
} from '../shared/model'
import { pause, settle, tripLeft, resumeLink } from '../domain/clock'
import { ContextEngine } from '../domain/context'
import { Store, update } from './store'
import { observeWindow } from './foreground'

const testing = !app.isPackaged && !!process.env.ATTUNE_TEST_DIR
if (testing) app.setPath('userData', process.env.ATTUNE_TEST_DIR!)
const resources = app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources')
const icon = join(resources, 'icon.png')
const base =
  (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) ||
  pathToFileURL(join(__dirname, '../renderer/index.html')).href
const url = (bar: boolean) => new URL(bar ? '#bar' : '#main', base).href
const engine = new ContextEngine()
let store: Store, main: BrowserWindow, bar: BrowserWindow, tray: Tray | undefined
let lastSaved: Data | undefined
let data = defaults(),
  serial = 0,
  playing = false,
  quitting = false
const pendingEdits = new Set<BrowserWindow>()
let errors: string[] = []
let stopReader: (() => void) | undefined
let epoch = Date.now() - performance.now()
const now = () => Math.round(epoch + performance.now())
const available = process.platform === 'win32' && !testing
let focusBeforeCapture: BrowserWindow | null = null
let captureRestore: 'hidden' | 'compact' | 'expanded' | null = null
let expanded = false,
  snapping = false,
  reminderOpenedBar = false

function snapshot(): Snapshot {
  return {
    ...data,
    serial,
    sampled: now(),
    playing,
    bar: bar.isVisible(),
    available,
    detection: engine.view,
    errors
  }
}
function publish() {
  serial++
  for (const w of [main, bar]) if (!w.isDestroyed()) w.webContents.send('changed', snapshot())
}
function problem(message: string) {
  errors = [...new Set([...errors, message])]
  publish()
}
function notice(w: BrowserWindow, n: Notice) {
  w.webContents.send('notice', n)
}
function showMain() {
  if (main.isMinimized()) main.restore()
  main.show()
}
function closeReminder() {
  if (reminderOpenedBar && !captureRestore && bar && !bar.isDestroyed()) sizeBar(false)
  reminderOpenedBar = false
}
function stop() {
  stopReader?.()
  stopReader = undefined
  engine.clear()
  closeReminder()
}
function allowed() {
  return data.clock.phase === 'running' && !data.clock.rest && data.clock.work !== 'Offline'
}
const detectionError = 'Window detection unavailable. Monitoring stopped.'
function startReader(titles: boolean) {
  if (!available || !allowed()) throw Error('Detection unavailable.')
  stop()
  showBar()
  engine.start(titles)
  try {
    stopReader = observeWindow(
      resources,
      titles,
      data.prefs.exclusions,
      (s) => {
        deadline()
        if (!allowed() || !bar.isVisible()) {
          stop()
          menu()
          publish()
          return
        }
        const prev = engine.view.level
        engine.observe(
          s,
          now(),
          data.clock,
          data.prefs,
          data.tasks.find((t) => t.id === data.clock.taskId)
        )
        if (engine.view.level === 'reminder' && prev !== 'reminder' && !expanded) {
          reminderOpenedBar = true
          sizeBar(true)
        } else if (engine.view.level === 'none' || engine.view.level === 'hint') closeReminder()
        publish()
      },
      () => {
        stop()
        menu()
        problem(detectionError)
      }
    )
    errors = errors.filter((e) => e !== detectionError)
  } catch {
    stop()
    menu()
    publish()
    throw Error('Window detection unavailable.')
  }
}
// Windows can round both the position and size of a frameless window at fractional DPI.
const windowInset = 2
function windowLimits(area: Electron.Rectangle) {
  const width = area.width - 2 * windowInset
  const height = area.height - 2 * windowInset
  return { width, height, minWidth: Math.min(790, width), minHeight: Math.min(600, height) }
}
function fitMain() {
  if (!main || main.isDestroyed() || main.isFullScreen() || main.isMinimized()) return
  const b = main.getBounds()
  const area = screen.getDisplayMatching(b).workArea
  const limits = windowLimits(area)
  main.setMinimumSize(limits.minWidth, limits.minHeight)
  if (main.isMaximized()) return
  // Preserve valid edge placements, including bounds rounded by the previous fit.
  if (
    b.width >= limits.minWidth &&
    b.height >= limits.minHeight &&
    b.x >= area.x &&
    b.y >= area.y &&
    b.x + b.width <= area.x + area.width &&
    b.y + b.height <= area.y + area.height
  )
    return
  const width = Math.max(limits.minWidth, Math.min(b.width, limits.width))
  const height = Math.max(limits.minHeight, Math.min(b.height, limits.height))
  const x = Math.max(area.x + windowInset, Math.min(b.x, area.x + area.width - windowInset - width))
  const y = Math.max(area.y + windowInset, Math.min(b.y, area.y + area.height - windowInset - height))
  main.setBounds({ x, y, width, height })
}
function snap() {
  if (snapping || bar.isDestroyed()) return
  const b = bar.getBounds(),
    area = screen.getDisplayMatching(b).workArea
  const fit = (x: number, start: number, size: number, len: number) => {
    const margin = Math.max(0, Math.min(8, Math.floor((size - len) / 2)))
    if (x < start + 20) return start + margin
    if (x + len > start + size - 20) return start + size - len - margin
    return x
  }
  const x = fit(b.x, area.x, area.width, b.width),
    y = fit(b.y, area.y, area.height, b.height)
  data.barPosition = { x, y }
  if (x !== b.x || y !== b.y) {
    snapping = true
    bar.setPosition(x, y)
    snapping = false
  }
}
function positionBar() {
  const area = screen.getPrimaryDisplay().workArea
  const { x, y } = data.barPosition ?? { x: area.x + Math.round((area.width - 384) / 2), y: area.y + 20 }
  bar.setPosition(x, y)
  snap()
}
function sizeBar(open: boolean) {
  expanded = open
  const height = open ? Math.min(300, screen.getDisplayMatching(bar.getBounds()).workArea.height - 2) : 68
  // Frame-free windows can keep the old native minimum after expansion.
  // Unlock both limits for the transition, then pin them to the new size.
  bar.setMinimumSize(384, 68)
  bar.setMaximumSize(384, 300)
  bar.setSize(384, height)
  bar.setMinimumSize(384, height)
  bar.setMaximumSize(384, height)
  snap()
}
function showBar() {
  if (bar.isMinimized()) bar.restore()
  if (!bar.isVisible()) bar.showInactive()
  snap()
  publish()
}
function hideBar() {
  stop()
  menu()
  bar.hide()
  focusBeforeCapture = null
  captureRestore = null
  notice(bar, 'closeCapture')
  sizeBar(false)
  publish()
}
function toggleBar() {
  if (bar.isVisible()) hideBar()
  else showBar()
}
function capture() {
  if (!captureRestore) {
    captureRestore = bar.isVisible() ? (expanded ? 'expanded' : 'compact') : 'hidden'
    // Only remember a window owned by this instance. The OS handles
    // switching back to another application without reading its identity.
    focusBeforeCapture = BrowserWindow.getFocusedWindow()
  }
  sizeBar(true)
  bar.show()
  bar.focus()
  notice(bar, 'capture')
  publish()
}
let returningFocus = false
function restore() {
  const prev = captureRestore
  const target = bar.isFocused() ? focusBeforeCapture : null
  focusBeforeCapture = null
  captureRestore = null
  notice(bar, 'closeCapture')
  if (prev === 'hidden') hideBar()
  else {
    sizeBar(prev === 'expanded')
    if (bar.isFocused()) {
      // Hiding returns focus to the previous native window. A plain blur can
      // leave no window focused. Remap the bar without activating it again.
      returningFocus = true
      try {
        bar.hide()
        bar.showInactive()
      } finally {
        returningFocus = false
        if (!bar.isVisible()) {
          stop()
          menu()
          publish()
        }
      }
    }
  }
  if (target && target !== bar && !target.isDestroyed() && target.isVisible() && !target.isMinimized())
    target.focus()
}
function runTimer(action: 'pause' | 'resume' | 'start' | 'finish') {
  try {
    apply({ type: 'timer', id: data.clock.id, action })
  } catch {
    problem('Could not change timer.')
  }
}
function menu() {
  if (!tray) return
  const phase = data.clock.phase
  const action = phase === 'running' ? 'pause' : phase === 'paused' ? 'resume' : 'start'
  tray.setToolTip('Attune · ' + (engine.view.on ? 'Detection on' : phase))
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open Attune', click: showMain },
      { label: 'Toggle Attune Bar', click: toggleBar },
      { label: 'Capture a thought', click: capture },
      { type: 'separator' },
      {
        enabled: phase !== 'finished',
        label: action.slice(0, 1).toUpperCase() + action.slice(1),
        click: () => runTimer(action)
      },
      {
        label: 'End session',
        enabled: phase === 'running' || phase === 'paused',
        click: () => runTimer('finish')
      },
      {
        label: 'Stop detection',
        enabled: engine.view.on,
        click: () => {
          stop()
          publish()
          menu()
        }
      },
      { type: 'separator' },
      { label: 'Quit Attune', click: () => app.quit() }
    ])
  )
}
function pauseAndNote() {
  const c = data.clock
  if (c.rest || captureRestore || (c.phase !== 'running' && c.phase !== 'paused')) return
  if (c.phase === 'running') runTimer('pause')
  if (data.clock.phase !== 'paused') return
  sizeBar(true)
  bar.show()
  bar.focus()
  publish()
  notice(bar, 'pauseNote')
}
function shortcuts() {
  globalShortcut.unregisterAll()
  errors = errors.filter((e) => !e.startsWith('Shortcut'))
  if (testing) return
  for (const [shortcut, fn] of [
    [data.prefs.captureKey, capture],
    [data.prefs.pauseKey, pauseAndNote],
    [data.prefs.barKey, toggleBar]
  ] as const)
    if (shortcut !== 'Off' && !globalShortcut.register(shortcut, fn))
      errors.push('Shortcut unavailable: ' + shortcut)
}
function afterTimer() {
  if (data.clock.phase !== 'running' || data.clock.rest || (data.clock.work === 'Offline' && engine.view.on))
    stop()
  if (data.prefs.linkAudio) playing = data.clock.phase === 'running' && !data.clock.rest
  if (data.clock.phase === 'finished' && bar.isVisible()) sizeBar(true)
  menu()
  publish()
}
const saveError = 'Unable to save. Check disk space.'
function persist(next: Data) {
  // Retry the full change since the last committed transaction, including expired timers.
  store.save(next, lastSaved, now())
  lastSaved = next
  if (errors.includes(saveError)) errors = errors.filter((e) => e !== saveError)
}
function checkpoint() {
  try {
    const retry = errors.includes(saveError)
    persist(data)
    if (retry) publish()
  } catch {
    if (!errors.includes(saveError)) problem(saveError)
  }
}
function deadline() {
  const c = data.clock
  if (c.phase !== 'running') return
  if (!c.target || now() - c.since + c.elapsed < c.target) {
    if (c.trip && !c.trip.due && tripLeft(c, now()) === 0) {
      c.trip.due = true
      if (bar.isVisible() && !expanded) sizeBar(true)
      if (!bar.isVisible() && !main.isFocused()) notify('Side trip time is up')
      publish()
    }
    return
  }
  const wasBreak = data.clock.rest
  const next = { ...data, clock: structuredClone(data.clock), sessions: [...data.sessions] }
  if (!settle(next, now())) return
  data = next
  checkpoint()
  afterTimer()
  if (data.prefs.sound) notice(main, 'chime')
  notify(wasBreak ? 'Break complete' : 'Session complete')
}
const notificationError = 'System notifications unavailable. Keep the bar visible for timers.'
function notify(body: string) {
  if (!data.prefs.notify || testing) return
  const unavailable = () => {
    if (!quitting && data.prefs.notify && !errors.includes(notificationError)) problem(notificationError)
  }
  try {
    if (!Notification.isSupported()) return unavailable()
    const n = new Notification({
      title: 'Attune',
      body,
      silent: true,
      icon
    })
    n.once('failed', unavailable)
    n.once('show', () => {
      if (errors.includes(notificationError)) {
        errors = errors.filter((e) => e !== notificationError)
        publish()
      }
    })
    n.once('click', () => {
      if (quitting || main.isDestroyed()) return
      showMain()
      notice(main, main.isFullScreen() ? 'immersive' : 'focus')
    })
    n.show()
  } catch {
    unavailable()
  }
}
function apply(a: Command) {
  if (a.type === 'monitor' && a.action === 'stop') {
    stop()
    menu()
    publish()
    return
  }
  deadline()
  if (a.type === 'remember') {
    const { clock, prefs } = data
    const v = engine.view
    if (!allowed() || !v.on || !v.seconds || v.app !== a.app || !clock.taskId || clock.id !== a.id)
      throw Error('Activity changed.')
    const rules = [
      ...prefs.rules,
      { id: crypto.randomUUID(), field: 'App', kind: 'Relevant', match: v.app, taskId: clock.taskId }
    ]
    const change = commandSchema.safeParse({ type: 'prefs', patch: { rules } })
    if (!change.success) throw Error('Could not add this rule.')
    engine.respond('correct', now(), clock)
    a = change.data
  }
  if (a.type === 'monitor') {
    if (a.action === 'allow' || a.action === 'titles') startReader(a.action === 'titles')
    else if (data.clock.phase === 'running' && !data.clock.rest && !data.clock.trip && a.action !== 'stop') {
      engine.respond(a.action, now(), data.clock)
      if (a.action === 'lost' && bar.isVisible() && !expanded) {
        reminderOpenedBar = true
        sizeBar(true)
      }
      if (a.action !== 'lost') closeReminder()
    }
    menu()
    publish()
    return
  }
  if (a.type === 'timer' && a.id !== data.clock.id) return
  const prev = data
  const next = update(prev, a, now())
  // A single session draft is shared by both windows and saved at the next checkpoint.
  if (a.type === 'draft') {
    data = next
    publish()
    return
  }
  if (
    (a.type === 'timer' && ['pause', 'finish', 'discard', 'restart'].includes(a.action)) ||
    (a.type === 'prefs' &&
      (a.patch.exclusions !== undefined || a.patch.rules !== undefined || a.patch.starterRules !== undefined))
  ) {
    stop()
    if (a.type === 'prefs') menu()
  }
  try {
    persist(next)
  } catch {
    menu()
    publish()
    throw Error('Could not save changes. Check disk space.')
  }
  data = next
  if (a.type === 'trip' || a.type === 'returnTrip') {
    engine.changeIntention()
    closeReminder()
  }
  if (a.type === 'prefs' && a.patch.notify === false) errors = errors.filter((e) => e !== notificationError)
  if (a.type === 'audio' && a.playing !== undefined) playing = a.playing
  if (
    a.type === 'prefs' &&
    (prev.prefs.pauseKey !== data.prefs.pauseKey ||
      prev.prefs.barKey !== data.prefs.barKey ||
      prev.prefs.captureKey !== data.prefs.captureKey)
  )
    shortcuts()
  if (a.type === 'timer' || a.type === 'review') afterTimer()
  else publish()
}
async function windowAction(w: BrowserWindow, action: WindowAction) {
  switch (action) {
    case 'close':
      w.close()
      break
    case 'min':
      main.minimize()
      break
    case 'max':
      if (main.isMaximized()) main.unmaximize()
      else main.maximize()
      break
    case 'fullscreen':
      main.setFullScreen(!main.isFullScreen())
      break
    case 'capture':
      capture()
      break
    case 'doneCapture':
      restore()
      break
    case 'main':
      showMain()
      notice(main, main.isFullScreen() ? 'immersive' : 'focus')
      break
    case 'bar':
      toggleBar()
      break
    case 'expand':
    case 'collapse':
      reminderOpenedBar = false
      sizeBar(action === 'expand')
      break
    case 'quit':
      app.quit()
      break
    case 'privacy':
    case 'licenses': {
      if (w !== main) throw Error('Use the main window.')
      const file = action === 'privacy' ? 'PRIVACY.md' : 'THIRD-PARTY-NOTICES.txt'
      const path = join(resources, '..', file)
      if (await shell.openPath(path)) shell.showItemInFolder(path)
      break
    }
    case 'feedback':
      if (w !== main) throw Error('Use the main window.')
      return shell.openExternal('https://github.com/InTheAfterWorld/attune/issues')
    case 'backup':
    case 'export': {
      if (w !== main) return
      const { canceled, filePath } = await dialog.showSaveDialog(main, {
        defaultPath: action === 'backup' ? 'Attune-backup.json' : 'Attune.json',
        filters: [{ name: 'JSON', extensions: ['json'] }]
      })
      if (canceled || !filePath) return
      if (extname(filePath).toLowerCase() !== '.json') throw Error('Choose a .json file.')
      const temp = filePath + '.' + crypto.randomUUID() + '.tmp'
      try {
        const content = encodeBackup(data, now(), action === 'export')
        await writeFile(temp, content, { mode: 0o600, flag: 'wx', flush: true })
        await rename(temp, filePath)
      } catch {
        await unlink(temp).catch(() => {})
        throw Error('Could not write the file. Your local data is unchanged.')
      }
      if (action === 'backup') notice(main, 'backedUp')
      break
    }
    case 'restore': {
      if (w !== main) throw Error('Use the main window.')
      if (data.clock.phase !== 'ready') throw Error('Finish the current session first.')
      const original = data
      const { canceled, filePaths } = await dialog.showOpenDialog(main, {
        title: 'Restore an Attune backup or export',
        properties: ['openFile'],
        filters: [{ name: 'Attune JSON', extensions: ['json'] }]
      })
      if (canceled || !filePaths[0]) return
      const contents = await readFile(filePaths[0], 'utf8').catch(() => {
        throw Error('Could not read the file. Your data is unchanged.')
      })
      const copy = parseBackup(contents)
      const choice = await dialog.showMessageBox(main, {
        type: 'warning',
        buttons: ['Cancel', 'Replace data'],
        defaultId: 0,
        cancelId: 0,
        message: 'Replace all local Attune data?',
        detail: `Restore ${copy.tasks.length} tasks and ${copy.sessions.length} sessions, including settings and shortcuts. Back up your current data first. This cannot be undone.`
      })
      if (choice.response !== 1) return
      if (data !== original || data.clock.phase !== 'ready' || pendingEdits.size || quitting)
        throw Error('Data changed. Start the restore again.')
      try {
        store.restore(copy)
      } catch {
        throw Error('Restore failed. Your data is unchanged.')
      }
      playing = false
      // Collapsing snapshots the outgoing bar position. Do it before installing the backup.
      hideBar()
      lastSaved = data = copy
      errors = errors.filter((e) => e.startsWith('Tray'))
      positionBar()
      shortcuts()
      menu()
      notice(main, 'restored')
      publish()
      break
    }
    case 'erase':
      if (w !== main) return
      if (
        (
          await dialog.showMessageBox(w, {
            type: 'warning',
            buttons: ['Cancel', 'Delete all data'],
            defaultId: 0,
            cancelId: 0,
            message: 'Permanently delete all Attune data?',
            detail: 'This also ends the current session.'
          })
        ).response !== 1
      )
        return
      stop()
      playing = false
      store.erase()
      lastSaved = data = defaults()
      errors = errors.filter((e) => e !== saveError)
      hideBar()
      positionBar()
      shortcuts()
      menu()
      main.reload()
      bar.reload()
  }
}
function create(isBar: boolean) {
  const area = screen.getPrimaryDisplay().workArea
  const limits = windowLimits(area)
  const win = new BrowserWindow({
    title: isBar ? 'Attune Bar' : 'Attune',
    icon,
    frame: false,
    show: false,
    ...(isBar
      ? {
          width: 384,
          height: 68,
          alwaysOnTop: true,
          resizable: true,
          maximizable: false,
          fullscreenable: false,
          minWidth: 384,
          maxWidth: 384,
          minHeight: 68,
          maxHeight: 68,
          skipTaskbar: true,
          transparent: true,
          hasShadow: false
        }
      : {
          ...limits,
          width: Math.min(1180, limits.width),
          height: Math.min(790, limits.height),
          backgroundColor: '#151818'
        }),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: true,
      webSecurity: true
    }
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.on('close', (e) => {
    if (quitting) return
    e.preventDefault()
    if (isBar) hideBar()
    else if (data.prefs.closeToTray && tray) {
      main.hide()
      if (data.clock.phase === 'running') showBar()
    } else app.quit()
  })
  win.webContents.on('render-process-gone', () => {
    stop()
    menu()
    if (!quitting) win.reload()
  })
  win.on('enter-full-screen', () => notice(win, 'immersive'))
  win.on('leave-full-screen', () => notice(win, 'focus'))
  return win
}
function trusted(e: Electron.IpcMainInvokeEvent) {
  const w = BrowserWindow.fromWebContents(e.sender)
  if (
    (w !== main && w !== bar) ||
    e.senderFrame !== e.sender.mainFrame ||
    e.senderFrame.url !== url(w === bar)
  )
    throw Error('Untrusted frame.')
  return w
}
function suspended() {
  deadline()
  stop()
  pause(data.clock, now())
  checkpoint()
  afterTimer()
}
async function boot() {
  if (process.platform === 'win32') app.setAppUserModelId('app.attune.desktop')
  Menu.setApplicationMenu(null)
  session.defaultSession.setPermissionRequestHandler((_wc, _p, cb) => cb(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
  store = new Store(join(app.getPath('userData'), 'attune.sqlite'))
  lastSaved = data = store.load()
  main = create(false)
  bar = create(true)
  bar.on('moved', snap)
  if (process.platform === 'linux') {
    let snapTimer: NodeJS.Timeout
    bar.on('move', () => {
      clearTimeout(snapTimer)
      snapTimer = setTimeout(snap, 180)
    })
  }
  bar.on('minimize', () => {
    stop()
    menu()
    publish()
  })
  bar.webContents.on('did-start-loading', () => {
    if (engine.view.on) {
      stop()
      menu()
      publish()
    }
  })
  bar.on('hide', () => {
    if (!returningFocus && engine.view.on) {
      stop()
      menu()
      publish()
    }
  })
  const refit = () => {
    fitMain()
    sizeBar(expanded)
  }
  main.on('moved', fitMain).on('restore', fitMain).on('unmaximize', fitMain)
  screen.on('display-removed', refit).on('display-metrics-changed', refit)
  fitMain()
  positionBar()
  ipcMain.handle('snapshot', (e) => {
    trusted(e)
    return snapshot()
  })
  ipcMain.handle('command', (e, value: unknown) => {
    const w = trusted(e)
    const parsed = commandSchema.safeParse(value)
    if (!parsed.success) throw Error('Check your input.')
    const a = parsed.data
    if (a.type === 'unsaved') {
      if (a.pending) pendingEdits.add(w)
      else pendingEdits.delete(w)
      return
    }
    if (w === bar && (a.type === 'prefs' || (a.type === 'monitor' && ['allow', 'titles'].includes(a.action))))
      throw Error('Use the main window.')
    if (a.type === 'window') return windowAction(w, a.action)
    if (a.type === 'openBookmark') {
      const c = data.clock
      const entry = c.entries?.find((e) => e.kind === 'Pause' && e.at === a.at)
      const link = entry && resumeLink(entry.text)
      if (!link || c.id !== a.id || c.phase !== 'paused') throw Error('Link unavailable.')
      return shell.openExternal(link)
    }
    apply(a)
  })
  if (!testing) {
    try {
      tray = new Tray(nativeImage.createFromPath(icon).resize({ width: 20 }))
      tray.on('click', showMain)
    } catch {
      errors.push('Tray unavailable. Closing Attune will quit.')
    }
  }
  shortcuts()
  menu()
  await main.loadURL(url(false))
  main.show()
  await bar.loadURL(url(true))
  powerMonitor.on('suspend', suspended).on('lock-screen', suspended)
  powerMonitor.on('resume', () => {
    epoch = Date.now() - performance.now()
  })
  setInterval(() => {
    if (data.clock.phase === 'running') deadline()
  }, 250)
  setInterval(() => {
    if (
      data.clock.phase === 'running' ||
      data.clock.draft !== lastSaved?.clock.draft ||
      errors.includes(saveError)
    )
      checkpoint()
  }, 12000)
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => main && showMain())
  app.on('before-quit', (event) => {
    if (lastSaved) checkpoint()
    // Ask before Electron destroys either window, so Cancel preserves the bar too.
    if (pendingEdits.size || errors.includes(saveError)) {
      showMain()
      const discard = dialog.showMessageBoxSync(main, {
        type: 'warning',
        buttons: ['Cancel', 'Discard and quit'],
        defaultId: 0,
        cancelId: 0,
        message: 'Quit without saving your latest changes?'
      })
      if (discard !== 1) return event.preventDefault()
    }
    quitting = true
    stop()
    globalShortcut.unregisterAll()
  })
  app.on('will-quit', () => store?.close())
  app
    .whenReady()
    .then(boot)
    .catch((e) => {
      dialog.showErrorBox(
        'Attune',
        e.message === 'Newer Attune database.'
          ? 'This database needs a newer version of Attune. Open it with the version that created it.'
          : 'Could not open Attune. Check local storage.'
      )
      app.quit()
    })
}
