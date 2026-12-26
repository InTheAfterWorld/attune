import { expect, test } from '@playwright/test'
import { join } from 'node:path'
import { button, clean, click, launch, profile } from './fixture'

test('About shows the app version and opens only fixed destinations on request', async () => {
  const dir = profile()
  const { app, p, b } = await launch(dir)
  try {
    const [root, version] = await app.evaluate(({ app }) => [app.getAppPath(), app.getVersion()])
    const opened = await app.evaluateHandle(({ shell }) => {
      const calls: string[] = []
      shell.openPath = async (path) => {
        calls.push(path)
        return path.endsWith('.md') ? 'No associated app' : ''
      }
      shell.showItemInFolder = (path) => calls.push('show ' + path)
      shell.openExternal = async (url) => {
        calls.push(url)
      }
      return calls
    })
    await click(p, 'Settings')
    await expect(p.getByText(version, { exact: true })).toBeVisible()
    await expect(
      b.evaluate(() => window.attune.send({ type: 'window', action: 'feedback' }))
    ).rejects.toThrow('Use the main window.')
    expect(await opened.jsonValue()).toEqual([])
    await click(p, 'Privacy policy')
    await click(p, 'Third-party licenses')
    await button(p, 'GitHub issues').press('Enter')
    const privacy = join(root, 'PRIVACY.md')
    await expect
      .poll(() => opened.jsonValue())
      .toEqual([
        privacy,
        'show ' + privacy,
        join(root, 'THIRD-PARTY-NOTICES.txt'),
        'https://github.com/InTheAfterWorld/attune/issues'
      ])
  } finally {
    await app.close()
    clean(dir)
  }
})
