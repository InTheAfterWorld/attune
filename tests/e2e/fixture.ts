import { _electron, type Page, type ElectronApplication } from 'playwright'
import { expect } from '@playwright/test'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, rmSync } from 'node:fs'

export function profile() {
  return mkdtempSync(join(tmpdir(), 'attune-test-'))
}
export function clean(dir: string) {
  rmSync(dir, { force: true, recursive: true, maxRetries: 4 })
}
export const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
export const click = (p: Page, name: string) => button(p, name).click()
export const read = (p: Page) => p.evaluate(() => window.attune.read())
export async function launch(dir: string) {
  const errors: string[] = []
  const app = await _electron.launch({
    args: ['.', ...(process.env.ATTUNE_CONTAINER_TEST ? ['--no-sandbox', '--disable-gpu'] : [])],
    env: { ...process.env, ATTUNE_TEST_DIR: dir },
    chromiumSandbox: !process.env.ATTUNE_CONTAINER_TEST
  })
  app.on('window', (p) => p.on('pageerror', (e) => errors.push(e.message)))
  await expect
    .poll(
      () =>
        app
          .windows()
          .map((w) => w.url().split('#').pop())
          .sort(),
      { timeout: 12000 }
    )
    .toEqual(['bar', 'main'])
  const p = app.windows().find((w) => w.url().endsWith('#main'))!
  p.setDefaultTimeout(5000)
  await expect(p.locator('aside')).toBeVisible()
  const b = app.windows().find((w) => w !== p)!
  if (process.env.CI) {
    b.on('console', (msg) => {
      if (msg.text().startsWith('Bar size')) console.log(msg.text())
    })
    await b.evaluate(() =>
      window.addEventListener('resize', () => console.log('Bar size', window.innerWidth, window.innerHeight))
    )
  }
  b.setDefaultTimeout(5000)
  await expect(b.locator('.bar-body')).toBeAttached()
  return { app, p, b, errors }
}
export async function resize(app: ElectronApplication, width: number, height: number) {
  await app.evaluate(
    ({ BrowserWindow }, [w, h]) =>
      BrowserWindow.getAllWindows()
        .find((b) => b.webContents.getURL().endsWith('#main'))
        ?.setSize(w, h),
    [width, height]
  )
}
