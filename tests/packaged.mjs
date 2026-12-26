import { expect } from '@playwright/test'
import { _electron } from 'playwright'
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import pkg from '../package.json' with { type: 'json' }

const executablePath = resolve(process.argv[2])
for (const name of ['icon.png', 'foreground.ps1', 'app.asar'])
  assert(existsSync(join(dirname(executablePath), 'resources', name)), name)
const profile = mkdtempSync(join(tmpdir(), 'Attune profile 测试 '))
const isolatedLinux = process.platform === 'linux' && process.env.ATTUNE_CONTAINER_TEST === '1'
const args = [
  '--user-data-dir=' + profile,
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost',
  ...(isolatedLinux ? ['--no-sandbox', '--disable-gpu'] : [])
]
const button = (win, name) => win.getByRole('button', { name, exact: true })
const read = (win) => win.evaluate(() => window.attune.read())
let desktop
async function launch(ready = 'Start focus') {
  desktop = await _electron.launch({ executablePath, args, chromiumSandbox: !isolatedLinux })
  await desktop.context().setOffline(true)
  await expect
    .poll(
      () =>
        desktop
          .windows()
          .map((w) => w.url().split('#').pop())
          .sort(),
      { timeout: 15000 }
    )
    .toEqual(['bar', 'main'])
  const w = desktop.windows().find((win) => win.url().endsWith('#main'))
  w.setDefaultTimeout(10000)
  await button(w, ready).waitFor()
  const native = await desktop.evaluate(({ app, globalShortcut, Notification }) => ({
    packaged: app.isPackaged,
    version: app.getVersion(),
    name: app.name,
    isolated: app.getPath('userData'),
    capture: globalShortcut.isRegistered('Ctrl+Shift+Space'),
    toggle: globalShortcut.isRegistered('Ctrl+Shift+B'),
    pause: globalShortcut.isRegistered('Ctrl+Alt+Space'),
    notifications: Notification.isSupported()
  }))
  assert.equal(resolve(native.isolated), profile)
  console.log(native)
  assert(native.packaged && native.capture && native.toggle && native.pause)
  assert.equal(native.name, pkg.productName)
  assert.equal(native.version, pkg.version)
  assert.equal((await read(w)).detection.on, false)
  assert.equal(await w.evaluate(() => navigator.onLine), false)
  return w
}

async function quit() {
  const child = desktop.process()
  await desktop.close()
  desktop = undefined
  await expect.poll(() => child.exitCode).toBe(0)
}

try {
  const w = await launch()
  assert.equal((await read(w)).sessions.length, 0)
  const second = await desktop.evaluateHandle(({ app }) => {
    const state = { count: 0 }
    app.on('second-instance', () => state.count++)
    return state
  })
  execFileSync(executablePath, args, { timeout: 15000 })
  await expect.poll(async () => (await second.jsonValue()).count).toBe(1)
  assert.equal(desktop.windows().length, 2)
  await button(w, 'Soundscape').click()
  await button(w, 'Play mix').click()
  const b = desktop.windows().find((win) => win !== w)
  await expect.poll(async () => (await read(b)).playing).toBe(true)
  await button(w, 'Pause mix').click()
  await button(w, 'Focus').click()
  await button(w, 'Set duration').click()
  await w.getByLabel('Minutes').fill('1')
  await button(w, 'Set').click()
  const start = performance.now()
  await button(w, 'Start focus').click()
  await button(w, 'Show Attune Bar').click()
  await button(b, 'Pause').click()
  await button(w, 'Resume').click()
  await button(b, 'Expand').click()
  await button(b, 'Collapse').click()
  await button(b, 'Expand').waitFor()
  if (process.env.ATTUNE_REAL_MINUTE === '1') {
    await w.getByText('Session complete', { exact: true }).waitFor({ timeout: 70000 })
    const { sessions, errors } = await read(w)
    assert.equal(sessions.length, 1)
    assert.equal(sessions[0].elapsed, 60000)
    assert(sessions[0].completed)
    const elapsed = performance.now() - start
    assert(elapsed >= 60000)
    console.log('Reached the real one-minute deadline in', Math.round(elapsed), 'ms. App notices:', errors)
  } else await button(b, 'Finish session').click()
  await button(w, 'Add a note').click()
  await button(w, 'Partial').click()
  await button(w, 'Done').click()
  await button(w, 'Start focus').waitFor()
  // SQLite JSON omits unset optional properties. Compare every serializable field.
  const saved = JSON.parse(JSON.stringify((await read(w)).sessions[0]))
  assert.equal(saved.outcome, 'Partial')
  await quit()

  const db = new DatabaseSync(join(profile, 'attune.sqlite'), { readOnly: true })
  try {
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
    const rows = db.prepare("SELECT body FROM records WHERE key LIKE 'sessions/%'").all()
    assert.equal(rows.length, 1)
    assert.deepEqual(JSON.parse(rows[0].body), saved)
  } finally {
    db.close()
  }
  const reopened = await launch()
  assert.deepEqual((await read(reopened)).sessions, [saved])
  const backup = join(profile, 'Beta backup.json')
  await desktop.evaluate(({ dialog }, file) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: file })
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] })
    dialog.showMessageBox = async () => ({ response: 1 })
  }, backup)
  const command = (cmd) => reopened.evaluate((a) => window.attune.send(a), cmd)
  await command({ type: 'window', action: 'backup' })
  await command({ type: 'capture', text: 'Temporary note' })
  assert.equal((await read(reopened)).thoughts.length, 1)
  await command({ type: 'window', action: 'restore' })
  assert.equal((await read(reopened)).thoughts.length, 0)
  await button(reopened, 'Start focus').click()
  await button(reopened, 'Pause').waitFor()
  const id = (await read(reopened)).clock.id
  // On Windows Playwright launches via cmd.exe. Terminate the isolated app, not its shell.
  const target = await desktop.evaluate(({ app }) => ({ pid: process.pid, profile: app.getPath('userData') }))
  assert.equal(resolve(target.profile), profile)
  const closed = desktop.waitForEvent('close', { timeout: 15000 })
  assert(process.kill(target.pid, 'SIGKILL'))
  await closed
  desktop = undefined
  const recovered = await read(await launch('Discard session'))
  assert.equal(recovered.clock.id, id)
  assert.equal(recovered.clock.phase, 'paused')
  assert.equal(recovered.clock.recovered, true)
  assert.deepEqual(recovered.sessions, [saved])
  assert.equal(recovered.thoughts.length, 0)
  await quit()
  console.log('Packaged desktop passed, including offline timer, SQLite, backup, crash recovery and restart.')
} finally {
  await desktop?.close()
  rmSync(profile, { force: true, recursive: true, maxRetries: 5 })
}
