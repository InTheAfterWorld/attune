import { expect } from '@playwright/test'
import { _electron } from 'playwright'
import { strict as assert } from 'node:assert'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'

const executablePath = resolve(process.argv[2])
for (const name of ['icon.png', 'foreground.ps1', 'app.asar'])
  assert(existsSync(join(dirname(executablePath), 'resources', name)), name)
const profile = mkdtempSync(join(tmpdir(), 'attune-smoke-'))
const isolatedLinux = process.platform === 'linux' && process.env.ATTUNE_CONTAINER_TEST === '1'
const desktop = await _electron.launch({
  executablePath,
  args: ['--user-data-dir=' + profile, ...(isolatedLinux ? ['--no-sandbox', '--disable-gpu'] : [])],
  chromiumSandbox: !isolatedLinux
})
try {
  await expect
    .poll(
      () =>
        desktop
          .windows()
          .map((w) => w.url().split('#').pop())
          .sort(),
      { timeout: 12000 }
    )
    .toEqual(['bar', 'main'])
  console.log(
    'Loaded windows',
    desktop.windows().map((win) => win.url().split('#').pop())
  )
  const w = desktop.windows().find((win) => win.url().endsWith('#main'))
  w.setDefaultTimeout(10000)
  const button = (win, name) => win.getByRole('button', { name, exact: true })
  await button(w, 'Start focus').waitFor()
  const native = await desktop.evaluate(({ app, globalShortcut }) => ({
    packaged: app.isPackaged,
    capture: globalShortcut.isRegistered('Ctrl+Shift+Space'),
    toggle: globalShortcut.isRegistered('Ctrl+Shift+B')
  }))
  console.log(native)
  assert(native.packaged)
  assert.equal(await w.evaluate(() => window.attune.read().then((s) => s.detection.on)), false)
  await button(w, 'Set duration').click()
  await w.getByLabel('Minutes').fill('1')
  await button(w, 'Set').click()
  await button(w, 'Start focus').click()
  await button(w, 'Show Attune Bar').click()
  const b = desktop.windows().find((win) => win !== w)
  await button(b, 'Pause').click()
  await button(w, 'Resume').click()
  await button(b, 'Expand').click()
  await button(b, 'Collapse').click()
  await button(b, 'Expand').waitFor()
  if (process.env.ATTUNE_REAL_MINUTE) {
    await button(w, 'Partial').waitFor({ timeout: 70000 })
    const session = await w.evaluate(() => window.attune.read().then((s) => s.sessions[0]))
    assert.equal(session.elapsed, 60000)
    assert(session.completed)
    console.log('Reached the real one-minute deadline.')
  } else await button(b, 'Finish session').click()
  await button(w, 'Partial').click()
  await button(w, 'Done').click()
  await button(w, 'Start focus').waitFor()
  assert.equal(await w.evaluate(() => window.attune.read().then((s) => s.sessions[0].outcome)), 'Partial')
  console.log('Packaged desktop passed.')
} finally {
  await desktop.close()
  rmSync(profile, { force: true, recursive: true, maxRetries: 5 })
}
