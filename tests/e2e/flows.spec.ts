import { test, expect } from '@playwright/test'
import { launch, profile, clean, read, click, button } from './fixture'

test('plan a task, move its block, capture a thought, review and reopen', async () => {
  const dir = profile()
  let instance = await launch(dir)
  try {
    const { p, b, app, errors } = instance
    expect((await read(p)).tasks).toEqual([])
    await p.keyboard.press('Control+n')
    const input = p.getByLabel('Add task')
    await expect(input).toBeFocused()
    await input.fill('Prototype')
    await input.press('Enter')
    await click(p, 'Prototype')
    await p.getByLabel('Priority').selectOption('2')
    const estimate = p.getByLabel('Estimate', { exact: true })
    await estimate.fill('45')
    await estimate.press('Enter')
    await p.getByLabel('Next step').fill('Check the keyboard controls')
    await p.getByLabel('Completion criteria').fill('All shortcuts work')
    await p.getByLabel('Add subtask').fill('Start and stop')
    await p.getByLabel('Add subtask').press('Enter')
    await p.getByRole('checkbox', { name: 'Start and stop' }).click()
    await click(p, 'Schedule')
    await p.getByLabel('Start time').fill('10:00')
    await click(p, 'Save')
    const event = p.locator('.event')
    await expect(event).toBeVisible()
    await expect(event).toContainText('10:45')
    await event.click()
    await p.getByLabel('Block name').fill('Check controls')
    await click(p, 'Save')
    await expect(event).toContainText('Check controls')
    await click(p, 'Day')
    await event.dragTo(p.locator('.cell').nth(12))
    await expect(event).toContainText('12:')
    await event.click()
    await p.getByRole('dialog').getByRole('button', { name: 'Focus' }).click()
    await expect(p.locator('.digits')).toContainText(/45:00|44:5/)
    await click(p, 'Show Attune Bar')
    await click(b, 'Pause')
    await expect(button(p, 'Resume')).toBeVisible()
    await click(p, '+5 min')
    await click(b, 'Resume')
    expect((await read(b)).clock.target).toBe(3000000)
    await click(b, 'Capture')
    await b.getByLabel('Thought').fill('A separate idea')
    await b.getByLabel('Thought').press('Enter')
    await expect(button(b, 'Expand')).toBeVisible()
    await click(b, 'Expand')
    await click(b, 'Off track')
    await expect(b.locator('.recovery-note')).toHaveText('Check the keyboard controls')
    await click(b, 'Return')
    await click(b, 'Finish')
    await click(b, 'Completed')
    await b.getByLabel('Next step').fill('Ship')
    await click(b, 'Done')
    await expect(button(p, 'Start focus')).toBeVisible()
    await click(p, 'Tasks')
    await p.getByRole('button', { name: /Parking lot/ }).click()
    await expect(p.getByText('A separate idea')).toBeVisible()
    await click(p, 'Settings')
    await click(p, 'Appearance')
    await click(p, 'Light')
    await expect(p.locator('html')).toHaveClass(/light/)
    expect(errors).toEqual([])
    await app.close()
    instance = await launch(dir)
    const d = await read(instance.p)
    expect(d.tasks[0]).toMatchObject({
      priority: 2,
      next: 'Ship',
      estimate: 45,
      criteria: 'All shortcuts work',
      subtasks: [{ done: true, title: 'Start and stop' }]
    })
    expect(d.tasks[0].completed).toBeTruthy()
    expect(d.sessions[0]).toMatchObject({ outcome: 'Completed', title: 'Prototype', stats: { detours: 1 } })
    expect(d.sessions[0].elapsed).toBeGreaterThan(0)
    expect(d.blocks[0].title).toBe('Check controls')
    expect(d.thoughts[0].text).toBe('A separate idea')
    expect(d.prefs.dark).toBe(false)
    expect(d.detection.on).toBe(false)
  } finally {
    await instance.app.close()
    clean(dir)
  }
})

test('clock recovery, offline work and sandbox boundaries', async () => {
  const dir = profile()
  let instance = await launch(dir)
  try {
    const { p, b, app } = instance
    expect(await p.evaluate(() => typeof window.require)).toBe('undefined')
    expect(
      await p.evaluate(() =>
        window.attune.send({ type: 'monitor', action: 'allow' }).then(
          () => false,
          () => true
        )
      )
    ).toBeTruthy()
    expect(
      await b.evaluate(() =>
        window.attune.send({ type: 'prefs', patch: { dark: false } }).then(
          () => false,
          () => true
        )
      )
    ).toBeTruthy()
    await click(p, 'Countdown')
    await click(p, 'Set duration')
    await p.getByLabel('Minutes').fill('67')
    await click(p, 'Set')
    await expect(p.locator('.digits')).toHaveText('01:07:00')
    await click(p, 'Deep Work')
    await click(p, 'Stopwatch')
    await click(p, 'Digital')
    await click(p, 'Offline')
    await click(p, 'Start focus')
    await expect(p.locator('.digits')).not.toHaveText('00:00')
    await click(p, 'Off track')
    await click(p, 'Restart 5m')
    await expect(p.locator('.digits')).toHaveText(/05:00|04:5/)
    await app.close()
    instance = await launch(dir)
    const w = instance.p
    await expect(w.locator('.phase')).toHaveText('Recovered')
    await click(w, 'Resume')
    await click(w, 'Finish session')
    await click(w, 'Blocked')
    await click(w, 'Done')
    const d = await read(w)
    expect(d.sessions).toHaveLength(2)
    expect(d.sessions[0]).toMatchObject({ work: 'Offline', outcome: 'Blocked' })
    expect(d.detection.on).toBe(false)
    expect(instance.errors).toEqual([])
  } finally {
    await instance.app.close()
    clean(dir)
  }
})

test('mix and save audio, use cross-window controls and set rules without activating detection', async () => {
  const dir = profile()
  const { app, p, b, errors } = await launch(dir)
  try {
    await click(p, 'Soundscape')
    await click(p, 'Ocean')
    const volume = p.getByLabel('Ocean volume')
    await volume.press('ArrowLeft')
    await click(p, 'Save preset')
    await p.getByLabel('Preset name').fill('Coast')
    await click(p, 'Save')
    await expect(p.locator('.sound-controls h2')).toHaveText('Coast')
    expect((await read(b)).presets[0].mix.Ocean).toBeCloseTo(0.54)
    await click(p, 'Pause mix')
    await click(p, 'Presets')
    await click(p, 'Coast')
    await click(p, 'Show Attune Bar')
    await click(b, 'Start')
    await click(b, 'Expand')
    await click(b, 'Mix')
    await click(b, 'Pause audio')
    await expect(button(p, 'Play mix')).toBeVisible()
    await click(b, 'Hide bar')
    await click(p, 'Settings')
    await click(p, 'Focus Detection')
    await p.getByLabel('Contains').fill('Example')
    await p.getByLabel('Relevance').selectOption('Learning')
    await click(p, 'Add rule')
    await expect(button(p, 'Remove rule')).toBeVisible()
    expect((await read(p)).detection.on).toBe(false)
    await click(p, 'Remove rule')
    await expect(button(p, 'Remove rule')).toHaveCount(0)
    for (const name of [
      'General',
      'Appearance',
      'Timer',
      'Notifications',
      'Privacy',
      'Audio',
      'Shortcuts',
      'Data'
    ]) {
      await click(p, name)
      await expect(p.locator('.settings-panel')).toBeVisible()
    }
    expect(errors).toEqual([])
  } finally {
    await app.close()
    clean(dir)
  }
})

test('inline editing, context menu, ordering, parking lot and delete confirmation', async () => {
  const dir = profile()
  const { app, p, b, errors } = await launch(dir)
  try {
    await click(p, 'Tasks')
    await click(p, 'Inbox')
    const add = p.getByLabel('Add task')
    for (const title of ['First', 'Second']) {
      await add.fill(title)
      await add.press('Enter')
      await expect(button(p, title)).toBeVisible()
    }
    await button(p, 'Second').click({ button: 'right' })
    await p.getByRole('menuitem', { name: 'Move up' }).click()
    await expect(p.locator('.row-title').first()).toHaveText('Second')
    await button(p, 'Second').press('F2')
    await p.getByLabel('Rename').fill('Revised')
    await p.getByLabel('Rename').press('Enter')
    await click(p, 'Revised')
    await click(p, 'Delete task')
    await click(p, 'Cancel')
    await click(p, 'Delete task')
    await click(p, 'Delete')
    await expect(p.locator('.row-title')).toHaveCount(1)
    await click(p, 'Parking lot')
    await p.keyboard.press('Control+k')
    await b.getByLabel('Thought').fill('Later')
    await b.getByLabel('Thought').press('Enter')
    await expect.poll(async () => (await read(p)).bar).toBe(false)
    await click(p, 'Add task')
    await expect(button(p, 'Later')).toBeVisible()
    expect((await read(p)).thoughts).toEqual([])
    expect(errors).toEqual([])
  } finally {
    await app.close()
    clean(dir)
  }
})

test('lock simulation and bar placement keep a session under user control', async () => {
  const dir = profile()
  const { app, p, b } = await launch(dir)
  try {
    await click(p, 'Show Attune Bar')
    await expect
      .poll(() =>
        app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()
            .find((w) => w.webContents.getURL().endsWith('#bar'))!
            .isAlwaysOnTop()
        )
      )
      .toBe(true)
    const edge = await app.evaluate(({ BrowserWindow, screen }) => {
      const bar = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('#bar'))!
      const area = screen.getPrimaryDisplay().workArea
      bar.setPosition(area.x + 2, area.y + 2)
      bar.emit('moved')
      return area.x + 8
    })
    await expect
      .poll(async () =>
        app.evaluate(
          ({ BrowserWindow }) =>
            BrowserWindow.getAllWindows()
              .find((w) => w.webContents.getURL().endsWith('#bar'))!
              .getBounds().x
        )
      )
      .toBe(edge)
    await click(b, 'Start')
    await expect(button(p, 'Pause')).toBeVisible()
    await app.evaluate(({ powerMonitor }) => powerMonitor.emit('lock-screen'))
    await expect(button(p, 'Resume')).toBeVisible()
    await click(b, 'Resume')
    await click(b, 'Finish session')
    await click(b, 'Skip')
    await expect(button(p, 'Start focus')).toBeVisible()
  } finally {
    await app.close()
    clean(dir)
  }
})

test('capture returns focus to a synthetic editor for all bar sizes', async () => {
  const dir = profile()
  const { p, b, app } = await launch(dir)
  try {
    const editor = await app.evaluateHandle(({ BrowserWindow }) => {
      const w = new BrowserWindow({
        width: 320,
        height: 180,
        title: 'Test editor',
        webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
      })
      return w
    })
    const hasFocus = () => editor.evaluate((w) => w.isFocused())
    for (const mode of ['hidden', 'compact', 'expanded']) {
      if (mode === 'compact') await click(p, 'Show Attune Bar')
      if (mode === 'expanded') await click(b, 'Expand')
      await editor.evaluate((w) => {
        w.show()
        w.focus()
      })
      await expect.poll(hasFocus).toBe(true)
      await p.evaluate(() => window.attune.send({ type: 'window', action: 'capture' }))
      await expect.poll(hasFocus).toBe(false)
      await b.getByLabel('Thought').fill('An idea')
      await b.getByLabel('Thought').press('Enter')
      await expect.poll(hasFocus, { message: 'Return focus from ' + mode + ' capture' }).toBe(true)
      expect((await read(p)).bar).toBe(mode !== 'hidden')
      if (mode !== 'hidden')
        await expect(button(b, mode === 'expanded' ? 'Collapse' : 'Expand')).toBeVisible()
    }
    expect((await read(p)).thoughts).toHaveLength(3)
    await editor.evaluate((w) => w.destroy())
  } finally {
    await app.close()
    clean(dir)
  }
})
