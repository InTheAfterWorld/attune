import { test, expect } from '@playwright/test'
import { join } from 'node:path'
import { Store, update } from '../../src/main/store'
import { defaults } from '../../src/shared/model'
import { launch, profile, click, read, button, clean, resize } from './fixture'

test('pause a side trip, restore both windows and continue from the daily recap', async () => {
  const dir = profile()
  let instance = await launch(dir)
  try {
    const { p, b } = instance
    await click(p, 'Select a task')
    await p.getByLabel('Find or add task').fill('Review the keyboard map')
    await p.getByLabel('Find or add task').press('Enter')
    await expect(button(p, 'Review the keyboard map')).toBeVisible()
    await click(p, 'Focus profiles')
    await click(p, 'Coding profile')
    await click(p, 'Show Attune Bar')
    await click(b, 'Start')
    await click(b, 'Expand')
    await click(b, 'Side trip')
    const goal = 'Check the Windows menu shortcut'
    await b.getByLabel('Side trip goal').fill(goal)
    await click(b, 'Start 5 min')
    await expect(p.locator('.phase')).toHaveText('Side trip')
    await click(p, 'Pause')
    const note = 'Try Alt+F in https://example.org/menu'
    await b.getByLabel('Resume note').fill(note)
    await b.keyboard.press('Enter')
    await expect(p.getByLabel('Resume note')).toHaveValue(note)
    await expect(button(p, 'Open example.org')).toBeVisible()
    const before = await read(p)
    expect(before.detection.on).toBe(false)
    expect(instance.errors).toEqual([])
    await instance.app.close()
    instance = await launch(dir)
    const { p: main, b: bar } = instance
    await resize(instance.app, 790, 600)
    await expect(main.locator('.phase')).toHaveText('Recovered')
    await expect(main.getByLabel('Resume note')).toHaveValue(note)
    expect((await read(main)).clock.elapsed).toBe(before.clock.elapsed)
    await click(main, 'Show Attune Bar')
    await click(bar, 'Resume')
    await expect(main.locator('.task-name')).toHaveText(goal)
    await click(main, '+5 min')
    const { clock } = await read(main)
    expect(clock.target).toBe(3000000)
    expect(clock.trip!.until - clock.trip!.at).toBe(600000)
    await main.getByLabel('Side trip result').fill('Alt+F opens the menu')
    await click(main, 'Back to task')
    await expect(main.locator('.task-name')).toHaveText('Review the keyboard map')
    await click(bar, 'Finish session')
    await click(bar, 'Add a note')
    await click(bar, 'Blocked')
    await bar.getByLabel('Progress').fill('Need a test machine')
    await bar.getByLabel('Next step').fill('Ask the lab')
    await click(bar, 'Done')
    const result = await read(main)
    expect(result.sessions).toHaveLength(1)
    expect(result.sessions[0]).toMatchObject({
      outcome: 'Blocked',
      progress: 'Need a test machine',
      next: 'Ask the lab',
      entries: [
        { kind: 'Pause', text: note },
        { kind: 'Side trip', text: goal, result: 'Alt+F opens the menu' }
      ]
    })
    await click(main, 'Tasks')
    await click(main, 'Review the keyboard map')
    await main.locator('.task-history summary').click()
    await expect(main.locator('.task-history')).toContainText('Alt+F opens the menu')
    await click(main, 'Insights')
    await click(main, 'Day')
    await expect(main.locator('.recap')).toContainText('Ask the lab')
    await click(main, 'Continue')
    await expect(main.locator('.task-name')).toHaveText('Review the keyboard map')
    expect((await read(main)).detection.on).toBe(false)
    expect(instance.errors).toEqual([])
  } finally {
    await instance.app.close()
    clean(dir)
  }
})

test('a stopwatch trip expires without stealing focus and extends from zero', async () => {
  const dir = profile()
  const db = new Store(join(dir, 'attune.sqlite'))
  let d = update(defaults(), { type: 'select', mode: 'Stopwatch' }, 1000)
  d = update(d, { type: 'timer', id: d.clock.id, action: 'start' }, 1000)
  d = update(d, { type: 'trip', id: d.clock.id, goal: 'Find the reference' }, 1000)
  db.save(d, undefined, 299000)
  db.close()
  const { app, p, b, errors } = await launch(dir)
  try {
    await click(p, 'Show Attune Bar')
    await click(p, 'Resume')
    await expect(b.getByText('Time’s up')).toBeVisible({ timeout: 9000 })
    expect(
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getFocusedWindow()?.webContents.getURL().endsWith('#main')
      )
    ).toBe(true)
    await click(b, '+5 min')
    await expect(p.locator('.phase')).toHaveText('Side trip')
    await expect(p.locator('.digits')).toHaveText(/05:00|04:5/)
    await click(b, 'Back to task')
    await expect(p.locator('.phase')).toHaveText('Focusing')
    const current = await read(p)
    expect(current.clock.target).toBe(0)
    expect(current.clock.entries).toHaveLength(1)
    expect(current.sessions).toHaveLength(0)
    expect(errors).toEqual([])
  } finally {
    await app.close()
    clean(dir)
  }
})

test('custom profiles and privacy preferences survive a restart without enabling detection', async () => {
  const dir = profile()
  let instance = await launch(dir)
  try {
    const { p, b } = instance
    await click(p, 'Focus profiles')
    await click(p, 'Reading profile')
    await click(p, 'Set duration')
    await p.getByLabel('Minutes', { exact: true }).fill('38')
    await click(p, 'Set')
    await click(p, 'Focus profiles')
    await click(p, 'Save current setup')
    await p.getByLabel('Profile name').fill('Paper review')
    await p.getByLabel('Break minutes').fill('8')
    await click(p, 'Save')
    await click(p, 'Show Attune Bar')
    await click(b, 'Expand')
    await click(b, 'Focus profiles')
    await click(b, 'Writing profile')
    await click(p, 'Settings')
    await click(p, 'Focus Detection')
    await p.getByLabel('Starter rules').click()
    await click(p, 'Shortcuts')
    await p.getByLabel('Pause and take a note').selectOption('Off')
    expect(instance.errors).toEqual([])
    await instance.app.close()
    instance = await launch(dir)
    const { p: main } = instance
    await click(main, 'Focus profiles')
    await click(main, 'Paper review profile')
    const data = await read(main)
    expect(data).toMatchObject({
      clock: { mode: 'Countdown', work: 'Reading', minutes: 38 },
      mix: { Forest: 0.5 },
      playing: false,
      prefs: { pauseKey: 'Off', starterRules: false },
      detection: { on: false }
    })
    await click(main, 'Start focus')
    await click(main, 'Finish session')
    await click(main, 'Take a break · 8 min')
    expect((await read(main)).clock.target).toBe(480000)
    await click(main, 'Skip break')
    await click(main, 'Focus profiles')
    await click(main, 'Delete Paper review')
    expect((await read(main)).profiles).toEqual([])
    expect(instance.errors).toEqual([])
  } finally {
    await instance.app.close()
    clean(dir)
  }
})
