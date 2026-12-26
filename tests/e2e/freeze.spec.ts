import { test, expect } from '@playwright/test'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { button, clean, click, launch, profile, read } from './fixture'

const open = (dir: string) => new DatabaseSync(join(dir, 'attune.sqlite'))
function stored(dir: string, collection: string) {
  const db = new DatabaseSync(join(dir, 'attune.sqlite'), { readOnly: true })
  try {
    const row = db.prepare('select body from records where key like ?').get(collection + '/%')
    return JSON.parse(String(row?.body))
  } finally {
    db.close()
  }
}

test('a stale review cannot clear a saved next step, including after restart', async () => {
  const dir = profile()
  let a = await launch(dir)
  try {
    const { p, b } = a
    await click(p, 'Tasks')
    await p.getByLabel('Add task').fill('Writing')
    await p.keyboard.press('Enter')
    await click(p, 'Start Writing')
    await click(p, 'Show Attune Bar')
    await click(p, 'Finish session')
    await click(b, 'Add a note')
    await expect(b.getByLabel('Next step')).toHaveValue('')
    await click(p, 'Tasks')
    await click(p, 'Writing')
    await p.getByLabel('Next step').fill('Must keep')
    await p.keyboard.press('Tab')
    await expect.poll(() => stored(dir, 'tasks').next).toBe('Must keep')
    await click(b, 'Done')
    await expect(button(b, 'Start')).toBeVisible()
    expect(stored(dir, 'tasks').next).toBe('Must keep')
    expect(stored(dir, 'sessions').next).toBe('Must keep')
    await a.app.close()
    a = await launch(dir)
    expect((await read(a.p)).tasks[0].next).toBe('Must keep')
  } finally {
    await a.app.close()
    clean(dir)
  }
})

test('review edits survive navigation and folding, resolve conflicts and allow deliberate clearing', async () => {
  const dir = profile()
  const { app, p, b } = await launch(dir)
  try {
    await click(p, 'Tasks')
    await p.getByLabel('Add task').fill('Draft')
    await p.keyboard.press('Enter')
    await click(p, 'Start Draft')
    await click(p, 'Show Attune Bar')
    await click(p, 'Finish session')
    await click(p, 'Add a note')
    await click(p, 'Partial')
    await p.getByLabel('Progress').pressSequentially('First part')
    await click(b, 'Edit note')
    await expect(b.getByLabel('Progress')).toHaveValue('First part')
    await b.getByLabel('Next step').fill('Draft value')
    await click(b, 'Collapse')
    await click(p, 'Tasks')
    await click(p, 'Draft')
    await p.getByLabel('Next step').fill('Other value')
    await p.keyboard.press('Tab')
    await click(p, 'Focus')
    await expect(p.getByLabel('Progress')).toHaveValue('First part')
    await expect(button(p, 'Partial')).toHaveAttribute('aria-pressed', 'true')
    await click(b, 'Expand')
    await expect(b.getByLabel('Next step')).toHaveValue('Draft value')
    await expect(button(b, 'Done')).toBeDisabled()
    await click(b, 'Use saved')
    await expect(p.getByLabel('Next step')).toHaveValue('Other value')
    await p.getByLabel('Next step').clear()
    await click(p, 'Discard note')
    await click(p, 'Cancel')
    await click(b, 'Done')
    await expect(button(p, 'Start focus')).toBeVisible()
    expect(stored(dir, 'tasks').next).toBe('')
    expect(stored(dir, 'sessions')).toMatchObject({ next: '', progress: 'First part', outcome: 'Partial' })
    await click(p, 'Start focus')
    await click(p, 'Finish session')
    await click(p, 'Add a note')
    await expect(p.getByLabel('Progress')).toHaveValue('')
    await expect(button(p, 'Partial')).toHaveAttribute('aria-pressed', 'false')
    await click(p, 'Session summary')
    await click(p, 'Done')
  } finally {
    await app.close()
    clean(dir)
  }
})

test('failed task field save retains input across navigation and retries just that field', async () => {
  const dir = profile()
  const { app, p } = await launch(dir)
  const db = open(dir)
  try {
    await click(p, 'Tasks')
    await p.getByLabel('Add task').fill('Retry test')
    await p.keyboard.press('Enter')
    await click(p, 'Retry test')
    db.exec(
      "CREATE TRIGGER deny BEFORE INSERT ON records WHEN NEW.key LIKE 'tasks/%' BEGIN SELECT RAISE(ABORT,'Disk');END"
    )
    const field = p.getByLabel('Next step')
    await field.fill('Keep this')
    await field.blur()
    await expect(button(p, 'Retry')).toBeVisible()
    expect(stored(dir, 'tasks').next).toBe('')
    await app.evaluate(({ app, dialog }) => {
      dialog.showMessageBoxSync = () => 0
      app.quit()
    })
    await expect(button(p, 'Retry')).toBeVisible()
    expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(2)
    db.exec('DROP TRIGGER deny')
    await click(p, 'Calendar')
    await click(p, 'Tasks')
    await click(p, 'Retry test')
    await expect(field).toHaveValue('Keep this')
    await p.getByLabel('Priority').selectOption('2')
    await click(p, 'Retry')
    await expect(button(p, 'Retry')).toHaveCount(0)
    expect(stored(dir, 'tasks')).toMatchObject({ next: 'Keep this', priority: 2 })
  } finally {
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBoxSync = () => 1
    })
    db.close()
    await app.close()
    clean(dir)
  }
})

test('play, pause and levels preserve the Coding break and restore without playback', async () => {
  const dir = profile()
  let a = await launch(dir)
  try {
    const { p, b } = a
    await click(p, 'Focus profiles')
    await click(p, 'Coding profile')
    await click(p, 'Soundscape')
    await click(p, 'Play mix')
    expect((await read(b)).clock.profile).toBe('Coding')
    await p.getByRole('slider', { name: 'Brown Noise volume' }).press('ArrowRight')
    await click(p, 'Pause mix')
    expect((await read(b)).clock.profile).toBe('Coding')
    await a.app.close()
    a = await launch(dir)
    expect(await read(a.p)).toMatchObject({
      playing: false,
      mix: { 'Brown Noise': 0.51 },
      clock: { profile: 'Coding' }
    })
    await click(a.p, 'Start focus')
    await click(a.p, 'Finish session')
    await expect(button(a.p, 'Take a break · 10 min')).toBeVisible()
  } finally {
    await a.app.close()
    clean(dir)
  }
})

test('discarding a recovered session requires an explicit decision', async () => {
  const dir = profile()
  let a = await launch(dir)
  try {
    await click(a.p, 'Start focus')
    await click(a.p, 'Pause')
    await a.p.getByLabel('Resume note').fill('Do not lose')
    await a.p.keyboard.press('Enter')
    await expect.poll(async () => (await read(a.p)).clock.entries?.[0]?.text).toBe('Do not lose')
    await a.app.close()
    a = await launch(dir)
    await click(a.p, 'Discard session')
    await expect(a.p.getByRole('dialog')).toContainText('notes')
    await click(a.p, 'Cancel')
    await expect(a.p.getByLabel('Resume note')).toHaveValue('Do not lose')
    await click(a.p, 'Discard session')
    await click(a.p, 'Discard')
    await expect(button(a.p, 'Start focus')).toBeVisible()
  } finally {
    await a.app.close()
    clean(dir)
  }
})

test('backup and JSON restore validate, confirm and replace atomically across restart', async () => {
  const dir = profile()
  let a = await launch(dir)
  const db = open(dir)
  try {
    const { app, p, b } = a
    const pick = (name: string, response = 1) =>
      app.evaluate(
        ({ dialog }, options) => {
          Object.assign(dialog, {
            showSaveDialog: async () => ({ canceled: false, filePath: options.path }),
            showOpenDialog: async () => ({ canceled: false, filePaths: [options.path] }),
            showMessageBox: async () => ({ response: options.response })
          })
        },
        { path: join(dir, name), response }
      )
    const action = (name: 'backup' | 'restore' | 'export') =>
      p.evaluate((action) => window.attune.send({ type: 'window', action }), name)
    await click(p, 'Tasks')
    await p.getByLabel('Add task').fill('Backup task')
    await p.keyboard.press('Enter')
    await click(p, 'Start Backup task')
    await click(p, 'Pause')
    await p.getByLabel('Resume note').fill('Saved note')
    await p.keyboard.press('Enter')
    await click(p, 'Finish session')
    await click(p, 'Add a note')
    await p.getByLabel('Next step').fill('Continue here')
    await click(p, 'Done')
    await click(p, 'Settings')
    await click(p, 'Data')
    const nativeBarPosition = () =>
      a.app.evaluate(({ BrowserWindow }) => {
        const bar = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('#bar'))!
        const { x, y } = bar.getBounds()
        return { x, y }
      })
    const moveBar = async (x: number) => {
      await app.evaluate(({ BrowserWindow }, x) => {
        const bar = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('#bar'))!
        bar.setPosition(x, 100)
        // On Windows setPosition does not end an interactive drag (WM_EXITSIZEMOVE).
        if (process.platform === 'win32') bar.emit('moved')
      }, x)
      await expect.poll(nativeBarPosition).toEqual({ x, y: 100 })
      await expect.poll(async () => (await read(p)).barPosition?.x).toBe(x)
    }
    await click(p, 'Show Attune Bar')
    await moveBar(120)
    const original = await read(p)
    await pick('backup.json')
    await click(p, 'Save backup')
    await expect(p.getByRole('alert')).toHaveText('Backup saved.')
    await pick('export.json')
    await action('export')
    await moveBar(250)
    await p.evaluate(() => window.attune.send({ type: 'capture', text: 'Keep on failure' }))
    await pick('backup.json', 0)
    await action('restore')
    expect(stored(dir, 'thoughts').text).toBe('Keep on failure')
    await pick('backup.json')
    db.exec(
      "CREATE TRIGGER deny BEFORE INSERT ON records WHEN NEW.key LIKE 'sessions/%' BEGIN SELECT RAISE(ABORT,'Disk');END"
    )
    await expect(action('restore')).rejects.toThrow(/unchanged/i)
    expect(stored(dir, 'thoughts').text).toBe('Keep on failure')
    expect((await read(p)).thoughts).toHaveLength(1)
    db.exec('DROP TRIGGER deny')
    await expect(
      b.evaluate(() => window.attune.send({ type: 'window', action: 'restore' }))
    ).rejects.toThrow()
    await click(p, 'Restore')
    await expect.poll(async () => (await read(p)).thoughts).toHaveLength(0)
    expect(stored(dir, 'sessions').entries[0].text).toBe('Saved note')
    expect((await read(b)).barPosition).toEqual(original.barPosition)
    await expect.poll(nativeBarPosition).toEqual({ x: 120, y: 100 })
    await p.evaluate(() => window.attune.send({ type: 'capture', text: 'Remove' }))
    await pick('export.json')
    await action('restore')
    expect((await read(p)).thoughts).toHaveLength(0)
    await app.close()
    a = await launch(dir)
    const after = await read(a.p)
    expect(after.tasks).toEqual(original.tasks)
    expect(after.sessions).toEqual(original.sessions)
    expect(after.prefs).toEqual(original.prefs)
    expect(after.barPosition).toEqual(original.barPosition)
    await expect.poll(nativeBarPosition).toEqual({ x: 120, y: 100 })
    expect(after.detection.on).toBe(false)
    expect(after.playing).toBe(false)
  } finally {
    db.close()
    await a.app.close()
    clean(dir)
  }
})

test('a shortcut warning and a pending review do not intercept timer or task controls', async () => {
  const dir = profile()
  const { app, p } = await launch(dir)
  try {
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.webContents.getURL().endsWith('#main'))!
        .setSize(790, 600)
    )
    const warn = async () => {
      const demo = await read(p)
      demo.errors = ['Ctrl+Shift+Space', 'Ctrl+Alt+Space', 'Ctrl+Shift+B'].map(
        (s) => 'Shortcut unavailable: ' + s
      )
      await app.evaluate(
        ({ BrowserWindow }, snapshot) =>
          BrowserWindow.getAllWindows().forEach((w) => w.webContents.send('changed', snapshot)),
        demo
      )
      await expect(p.locator('.error').first()).toBeVisible()
    }
    await warn()
    await click(p, 'Stopwatch')
    await click(p, 'Start focus')
    await click(p, 'Finish session')
    await click(p, 'Tasks')
    await warn()
    await click(p, 'Parking lot')
    await expect(button(p, 'Parking lot')).toHaveAttribute('aria-pressed', 'true')
    await click(p, 'Session ended · Summary')
    await expect(button(p, 'Done')).toBeVisible()
  } finally {
    await app.close()
    clean(dir)
  }
})

test('suspend and lock pause once and a rejected grant never starts a reader', async () => {
  const dir = profile()
  const { app, p, b } = await launch(dir)
  try {
    await click(p, 'Start focus')
    await expect(p.evaluate(() => window.attune.send({ type: 'monitor', action: 'allow' }))).rejects.toThrow(
      /unavailable/
    )
    for (const signal of ['suspend', 'lock-screen'] as const) {
      await app.evaluate(({ powerMonitor }, s) => {
        powerMonitor.emit(s)
        powerMonitor.emit(s)
      }, signal)
      const { clock, detection } = await read(b)
      expect(detection.on).toBe(false)
      expect(clock.phase).toBe('paused')
      await app.evaluate(({ powerMonitor }) => {
        powerMonitor.emit('resume')
        powerMonitor.emit('unlock-screen')
      })
      expect((await read(p)).clock).toEqual(clock)
      await click(p, 'Resume')
    }
    await click(p, 'Finish session')
    const { sessions } = await read(p)
    expect(sessions).toHaveLength(1)
    expect(sessions[0].spans.reduce((ms, s) => ms + s.duration, 0)).toBe(sessions[0].elapsed)
  } finally {
    await app.close()
    clean(dir)
  }
})

test('a review draft survives quit and clears after explicit discard', async () => {
  const dir = profile()
  let a = await launch(dir)
  try {
    await click(a.p, 'Start focus')
    await click(a.p, 'Finish session')
    await click(a.p, 'Add a note')
    await a.p.getByLabel('Progress').fill('Unfinished review')
    await expect.poll(async () => (await read(a.b)).clock.draft?.progress).toBe('Unfinished review')
    const id = (await read(a.p)).clock.id
    await a.app.close()
    a = await launch(dir)
    expect((await read(a.p)).clock.id).toBe(id)
    await expect(a.p.getByLabel('Progress')).toHaveValue('Unfinished review')
    await click(a.p, 'Discard note')
    await click(a.p, 'Discard review')
    await expect(button(a.p, 'Start focus')).toBeVisible()
    expect((await read(a.b)).clock.draft).toBeUndefined()
    expect(stored(dir, 'sessions').progress).toBeUndefined()
  } finally {
    await a.app.close()
    clean(dir)
  }
})

test('deleting a reviewed task explains the scope and keeps its time and outcome', async () => {
  const dir = profile()
  const { app, p } = await launch(dir)
  try {
    await click(p, 'Tasks')
    await p.getByLabel('Add task').fill('Remove notes')
    await p.keyboard.press('Enter')
    await click(p, 'Start Remove notes')
    await click(p, 'Pause')
    await p.getByLabel('Resume note').fill('Private')
    await p.keyboard.press('Enter')
    await click(p, 'Finish session')
    await click(p, 'Add a note')
    await click(p, 'Partial')
    await p.getByLabel('Progress').fill('First part')
    await p.getByLabel('Next step').fill('Review')
    await click(p, 'Done')
    await click(p, 'Tasks')
    await click(p, 'Remove notes')
    const original = stored(dir, 'sessions')
    expect(original.entries[0].text).toBe('Private')
    await click(p, 'Delete task')
    await expect(p.getByRole('dialog')).toContainText('Linked sessions (1)')
    await expect(p.getByRole('dialog')).toContainText('notes, side trips, progress and next steps')
    await click(p, 'Cancel')
    expect(stored(dir, 'sessions')).toEqual(original)
    await click(p, 'Delete task')
    await click(p, 'Delete')
    await expect.poll(async () => (await read(p)).tasks).toHaveLength(0)
    const saved = stored(dir, 'sessions')
    expect(saved).toMatchObject({
      taskId: null,
      elapsed: original.elapsed,
      outcome: 'Partial',
      next: '',
      title: ''
    })
    expect(saved.entries).toBeUndefined()
    expect(saved.progress).toBeUndefined()
  } finally {
    await app.close()
    clean(dir)
  }
})

test('a failed pause note stays marked and retryable, with one persisted entry', async () => {
  const dir = profile()
  const { app, p, b } = await launch(dir)
  const db = open(dir)
  try {
    await click(p, 'Start focus')
    await click(p, 'Pause')
    db.exec(
      "CREATE TRIGGER deny BEFORE INSERT ON records WHEN NEW.key='state' BEGIN SELECT RAISE(ABORT,'Disk'); END"
    )
    await p.getByLabel('Resume note').fill('Read the summary')
    await expect(button(p, 'Retry')).toBeVisible()
    await click(p, 'Tasks')
    await click(p, 'Focus')
    await expect(p.getByLabel('Resume note')).toHaveValue('Read the summary')
    db.exec('DROP TRIGGER deny')
    await click(p, 'Retry')
    await expect
      .poll(async () => (await read(b)).clock.entries?.map((e) => e.text))
      .toEqual(['Read the summary'])
    const state = db.prepare("SELECT body FROM records WHERE key='state'").get()
    expect(JSON.parse(String(state?.body)).clock.entries).toHaveLength(1)
  } finally {
    db.close()
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBoxSync = () => 1
    })
    await app.close()
    clean(dir)
  }
})

test('a reduced work area keeps primary controls and the expanded bar inside its bounds', async () => {
  const dir = profile()
  const { app, p, b } = await launch(dir)
  try {
    async function fit(area: Electron.Rectangle) {
      await app.evaluate(({ screen }, workArea) => {
        Object.assign(screen, { getDisplayMatching: () => ({ workArea }) })
        screen.emit('display-metrics-changed')
      }, area)
      await expect
        .poll(() =>
          app.evaluate(
            ({ BrowserWindow }, area) =>
              BrowserWindow.getAllWindows()
                .map((w) => w.getBounds())
                .filter(
                  (r) =>
                    r.x < area.x ||
                    r.y < area.y ||
                    r.x + r.width > area.x + area.width ||
                    r.y + r.height > area.y + area.height
                ),
            area
          )
        )
        .toEqual([])
    }
    await fit({ x: 20, y: 30, width: 640, height: 312 })
    await click(p, 'Show Attune Bar')
    await click(b, 'Expand')
    await fit({ x: 21, y: 31, width: 639, height: 313 })
    await fit({ x: 17, y: 15, width: 900, height: 720 })
    await fit({ x: 0, y: 0, width: 640, height: 312 })
    await fit({ x: 20, y: 30, width: 640, height: 312 })
    async function accessible(name: string) {
      const target = button(p, name)
      await expect(target).toBeVisible()
      await expect
        .poll(() =>
          target.evaluate((el) => {
            const rect = el.getBoundingClientRect()
            return [rect.top + 2, rect.bottom - 2].every((y) =>
              el.contains(document.elementFromPoint(rect.x + rect.width / 2, y))
            )
          })
        )
        .toBe(true)
      await target.click()
    }
    await accessible('Start focus')
    await accessible('Pause')
    await accessible('Resume')
    await accessible('Finish session')
    await accessible('Done')
    await click(p, 'Calendar')
    await click(p, 'Block')
    await p.getByLabel('Block name').fill('Test block')
    await accessible('Save')
  } finally {
    await app.close()
    clean(dir)
  }
})
