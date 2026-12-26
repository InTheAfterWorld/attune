import { test, expect } from '@playwright/test'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { Store } from '../../src/main/store'
import { finish, formatTime, ready } from '../../src/domain/clock'
import { defaults } from '../../src/shared/model'
import { launch, profile, clean, read, click, button } from './fixture'

test('session complete keeps the dial, counts today and starts a break without a review', async () => {
  const dir = profile()
  const db = new Store(join(dir, 'attune.sqlite'))
  const d = defaults()
  const now = Date.now()
  for (const [end, elapsed] of [
    [now - 86400000, 600000],
    [now - 1800000, 900000],
    [now, 1499000]
  ]) {
    const start = end - elapsed
    Object.assign(d.clock, {
      phase: 'paused',
      start,
      elapsed,
      target: 1500000,
      spans: [{ start, duration: elapsed }]
    })
    if (end !== now) {
      finish(d, end)
      ready(d)
    }
  }
  db.save(d)
  db.close()
  const { app, p, b } = await launch(dir)
  try {
    await click(p, 'Show Attune Bar')
    await click(p, 'Resume')
    await expect(p.getByText('Session complete')).toBeVisible()
    await expect(p.locator('.dial .live')).toHaveCount(120)
    await expect(p.locator('.dial')).toContainText('25 min')
    await expect(b.locator('.active-ring')).toHaveAttribute('stroke-dasharray', '100 100')
    await click(p, 'Insights')
    await click(p, 'Day')
    const today = await p.locator('.metrics strong').first().innerText()
    await click(p, 'Session ended · Summary')
    await expect(p.locator('.dial-detail')).toHaveText(today + ' focused today')
    for (const w of [p, b]) {
      await expect(w.getByLabel('Progress')).toHaveCount(0)
      await expect(button(w, 'Add a note')).toBeInViewport()
      await expect(button(w, 'Done')).toBeInViewport()
      await expect(button(w, 'Take a break · 5 min')).toHaveClass('primary')
    }
    if (process.env.ATTUNE_SHOTS) {
      await p.waitForTimeout(1900)
      await p.screenshot({ path: join(process.env.ATTUNE_SHOTS, 'session-complete.png') })
      await b.screenshot({ path: join(process.env.ATTUNE_SHOTS, 'session-bar.png') })
    }
    await click(p, 'Take a break · 5 min')
    await expect(p.locator('.phase')).toHaveText('Break')
    const data = await read(p)
    expect(data.sessions).toHaveLength(3)
    expect(data.sessions[0].outcome).toBeUndefined()
  } finally {
    await app.close()
    clean(dir)
  }
})

test('compact bar keeps tips inside the window and hides without ending focus', async () => {
  const dir = profile()
  const { app, p, b } = await launch(dir)
  try {
    await click(p, 'Deep Work')
    await click(p, 'Show Attune Bar')
    const checkTip = async (name: string) => {
      await button(b, name).hover()
      const tip = b.getByRole('tooltip', { name, exact: true })
      await expect(tip).toBeInViewport({ ratio: 1 })
      const bounds = (await tip.boundingBox())!
      const timer = (await b.locator('.bar-title small').boundingBox())!
      const controls = (await b.locator('.bar-top .icon').first().boundingBox())!
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(timer.y)
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(controls.x)
    }
    for (const name of ['Capture', 'Expand', 'Start', 'Hide bar']) await checkTip(name)
    await click(b, 'Start')
    await checkTip('Finish session')
    await click(b, 'Pause')
    await checkTip('Capture')
    await checkTip('Resume')
    await click(b, 'Resume')
    await click(b, 'Hide bar')
    await expect.poll(async () => (await read(p)).bar).toBe(false)
    expect((await read(p)).clock.phase).toBe('running')
    await click(p, 'Show Attune Bar')
    await click(b, 'Expand')
    await click(b, 'Hide bar')
    await expect.poll(async () => (await read(p)).bar).toBe(false)
  } finally {
    await app.close()
    clean(dir)
  }
})

test('adjust duration from either timer before a timed session', async () => {
  const dir = profile()
  const { app, p, b } = await launch(dir)
  try {
    await click(p, 'Show Attune Bar')
    await click(b, 'Expand')
    await expect(p.locator('.cycles')).toBeVisible()
    await click(p, 'Adjust duration')
    await click(p, '45')
    await expect(b.locator('.medium-time')).toHaveText('45:00')
    await click(b, 'Adjust duration')
    await b.getByLabel('Minutes', { exact: true }).fill('67')
    await click(b, 'Set')
    await expect(p.locator('.digits')).toHaveText('01:07:00')
    await click(p, 'Start focus')
    for (const action of ['Pause', 'Finish session']) {
      for (const w of [p, b]) await expect(button(w, 'Adjust duration')).toHaveCount(0)
      await click(p, action)
    }
    await expect(p.getByText('Session ended', { exact: true })).toBeVisible()
    await expect(button(p, 'Done')).toHaveClass('primary')
    await click(p, 'Done')
    for (const mode of ['Stopwatch', 'Countdown', 'Deep Work', 'Pomodoro']) {
      await click(p, mode)
      for (const w of [p, b]) {
        await expect(button(w, 'Adjust duration')).toHaveCount(mode === 'Stopwatch' ? 0 : 1)
      }
    }
  } finally {
    await app.close()
    clean(dir)
  }
})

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
    await click(b, 'Add a note')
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
    await click(w, 'Add a note')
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
    await expect(p.getByLabel('Relevance')).toHaveValue('Learning')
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
    await expect(button(b, 'Done')).toBeVisible()
    const elapsed = (await read(p)).sessions[0].elapsed
    await expect(b.locator('.bar-title small')).toHaveText(formatTime(elapsed / 1000))
    await click(b, 'Done')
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

test('a detail blur and a simultaneous completion preserve both edits', async () => {
  const dir = profile()
  const { app, p } = await launch(dir)
  try {
    await click(p, 'Tasks')
    const add = p.getByLabel('Add task')
    await add.fill('Outline')
    await add.press('Enter')
    await click(p, 'Outline')
    const subtask = p.getByLabel('Add subtask')
    await subtask.fill('Paper')
    await subtask.press('Enter')
    const step = p.getByLabel('Subtask', { exact: true })
    await step.fill('Draft')
    await step.evaluate((el) => {
      el.blur()
      document.querySelector<HTMLButtonElement>('[aria-label="Paper"]')!.click()
    })
    await expect.poll(async () => (await read(p)).tasks[0].subtasks[0].done).toBe(true)
    expect((await read(p)).tasks[0].subtasks[0].title).toBe('Draft')
    const next = p.getByLabel('Next step')
    await next.fill('Draw a map')
    await next.evaluate((el) => {
      el.blur()
      document.querySelector<HTMLButtonElement>('[aria-label="Complete Outline"]')!.click()
    })
    await expect.poll(async () => (await read(p)).tasks[0].completed).toBeTruthy()
    expect((await read(p)).tasks[0].next).toBe('Draw a map')
  } finally {
    await app.close()
    clean(dir)
  }
})

test('calendar focus uses the edited duration and never silently drops a completed task', async () => {
  const dir = profile()
  const { app, p } = await launch(dir)
  try {
    await click(p, 'Tasks')
    const add = p.getByLabel('Add task')
    await add.fill('Outline')
    await add.press('Enter')
    await click(p, 'Outline')
    await click(p, 'Schedule')
    await click(p, 'Save')
    await p.locator('.event').first().click()
    await p.getByRole('spinbutton').fill('42')
    await p.getByRole('dialog').getByRole('button', { name: 'Focus' }).click()
    await expect(button(p, 'Pause')).toBeVisible()
    expect((await read(p)).clock.target).toBe(42 * 60000)
    await click(p, 'Finish session')
    await click(p, 'Add a note')
    await click(p, 'Completed')
    await click(p, 'Done')
    await click(p, 'Calendar')
    await p.locator('.event').first().click()
    await expect(p.getByRole('dialog').getByRole('button', { name: 'Focus' })).toBeDisabled()
  } finally {
    await app.close()
    clean(dir)
  }
})

test('retries the session record after a failed deadline transaction', async () => {
  const dir = profile()
  const db = new Store(join(dir, 'attune.sqlite'))
  const d = defaults()
  const start = Date.now() - 59000
  Object.assign(d.clock, {
    phase: 'paused',
    start,
    elapsed: 59000,
    target: 60000,
    spans: [{ start, duration: 59000 }]
  })
  db.save(d)
  db.db.$client.exec(`CREATE TRIGGER failed_write BEFORE INSERT ON records
    WHEN NEW.key LIKE 'sessions/%' BEGIN SELECT RAISE(ABORT, 'Simulated write failure'); END`)
  const { app, p } = await launch(dir)
  try {
    await click(p, 'Resume')
    await expect(button(p, 'Done')).toBeVisible()
    expect((await read(p)).errors).toContain('Unable to save. Check disk space.')
    expect(db.load().sessions).toHaveLength(0)
    db.db.$client.exec('DROP TRIGGER failed_write')
    await click(p, 'Done')
    await expect(button(p, 'Start focus')).toBeVisible()
    expect(db.load().sessions).toMatchObject([{ elapsed: 60000, completed: true }])
    expect((await read(p)).errors).toEqual([])
  } finally {
    db.close()
    await app.close()
    clean(dir)
  }
})

test('exports a JSON copy without overwriting the live database', async () => {
  const dir = profile()
  const { app, p } = await launch(dir)
  try {
    const choose = (filePath: string) =>
      app.evaluate(({ dialog }, path) => {
        Object.assign(dialog, { showSaveDialog: async () => ({ canceled: false, filePath: path }) })
      }, filePath)
    await p.evaluate(() => window.attune.send({ type: 'capture', text: 'Example' }))
    const save = () => p.evaluate(() => window.attune.send({ type: 'window', action: 'export' }))
    const db = join(dir, 'attune.sqlite')
    const previous = readFileSync(db)
    await choose(db)
    await expect(save()).rejects.toThrow(/\.json/)
    expect(readFileSync(db)).toEqual(previous)
    const copy = join(dir, 'copy.json')
    await choose(copy)
    await save()
    const exported = JSON.parse(readFileSync(copy, 'utf8'))
    expect(exported.thoughts[0].text).toBe('Example')
    expect(exported).not.toHaveProperty('detection')
  } finally {
    await app.close()
    clean(dir)
  }
})
