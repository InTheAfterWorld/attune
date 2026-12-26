import { test, expect } from '@playwright/test'
import { join } from 'node:path'
import type { Page } from 'playwright'
import { startOfWeek, addDays, format } from 'date-fns'
import { defaults, emptyStats } from '../../src/shared/model'
import { ContextEngine } from '../../src/domain/context'
import { Store } from '../../src/main/store'
import { launch, profile, clean, click, resize, read } from './fixture'

function seed(dir: string) {
  const db = new Store(join(dir, 'attune.sqlite'))
  const d = defaults()
  const start = startOfWeek(new Date(), { weekStartsOn: 1 })
  const day = (i: number, h: number, m = 0) => new Date(addDays(start, i).setHours(h, m, 0, 0)).getTime()
  const names = [
    'Refine the navigation flow',
    'Review type samples',
    'Plan usability sessions',
    'Organize interview notes',
    'Read accessibility guidelines',
    'Export icon set'
  ]
  d.tasks = names.map((title, i) => ({
    id: 'test-' + i,
    title,
    priority: [2, 0, 3, 0, 1, 0][i],
    due: format(new Date(), 'yyyy-MM-dd'),
    estimate: [45, 15, 30, 30, 20, 0][i],
    completed: null,
    next: i === 0 ? 'Test keyboard navigation' : '',
    criteria: i === 0 ? 'All primary actions work without a mouse.' : '',
    subtasks:
      i === 0
        ? [
            { title: 'Map the main views', done: true },
            { title: 'Check tab order', done: false }
          ]
        : []
  }))
  const scheduled = [
    'Design review',
    'Documentation',
    'Research',
    'Weekly planning',
    'Illustrations',
    'Reading',
    'Project notes'
  ]
  for (let i = 0; i < 7; i++) {
    d.blocks.push({
      id: 'block-' + i,
      taskId: null,
      title: scheduled[i],
      start: day(i, i < 5 ? 9 + (i % 3) : 12),
      duration: i % 2 === 0 ? 60 : 90
    })
    if (i < 5)
      d.blocks.push({
        id: 'plan-' + i,
        taskId: d.tasks[i].id,
        title: names[i],
        start: day(i, 13 + (i % 2), 30),
        duration: 60
      })
  }
  for (let i = 0; i < 5; i++) {
    const minutes = [65, 80, 35, 90, 42][i],
      start = day(i, 10 + (i % 3))
    d.sessions.push({
      id: 'session-' + i,
      taskId: d.tasks[i].id,
      title: names[i],
      mode: 'Countdown',
      work: 'Digital',
      minutes,
      start,
      end: start + minutes * 60000,
      elapsed: minutes * 60000,
      spans: [{ start, duration: minutes * 60000 }],
      completed: true,
      outcome: i === 1 ? 'Blocked' : 'Partial',
      next: d.tasks[i].next,
      stats: emptyStats()
    })
  }
  db.save(d)
  db.close()
}

test('desktop layout and independent bar with isolated visual fixtures', async () => {
  const dir = profile()
  seed(dir)
  const { app, p, b, errors } = await launch(dir)
  const out = process.env.ATTUNE_SHOTS
  async function snap(name: string, w: Page = p) {
    await w.mouse.move(1, 1)
    await w.waitForTimeout(300)
    if (out) await w.screenshot({ path: join(out, name + '.png') })
    const overflow = await w.evaluate(() =>
      [
        '.focus-screen',
        '.task-list',
        '.settings-panel',
        '.mixer',
        '.bar-body',
        '.measure',
        '.calendar',
        '.tasks',
        '.dayhead',
        '.tabs',
        '.controls'
      ].filter((s) => {
        const el = document.querySelector(s)
        return el && el.scrollWidth - el.clientWidth > 3
      })
    )
    expect.soft(overflow, name).toEqual([])
  }
  try {
    await snap('focus')
    await click(p, 'Select a task')
    await p.locator('.taskpicker button').first().click()
    await click(p, 'Immersive focus')
    await expect(p.locator('.immersive')).toBeVisible()
    await snap('immersive')
    await p.keyboard.press('Escape')
    await click(p, 'Show Attune Bar')
    await click(b, 'Expand')
    await snap('ready', b)
    await click(b, 'Collapse')
    await expect(b.locator('.expanded')).toHaveCount(0)
    await click(p, 'Start focus')
    await snap('running')
    await snap('compact', b)
    await click(b, 'Expand')
    await snap('bar', b)
    // Feed a synthetic snapshot through the existing display channel only.
    const demo = await read(p)
    const engine = new ContextEngine()
    demo.prefs.rules = [{ id: 'test', field: 'App', kind: 'Unrelated', match: 'Sample' }]
    engine.start(false)
    for (let i = 0; i <= 30; i += 3)
      engine.observe({ app: 'Sample', idle: 0 }, 1000 + i * 1000, demo.clock, demo.prefs)
    demo.detection = engine.view
    await app.evaluate(
      ({ BrowserWindow }, s) =>
        BrowserWindow.getAllWindows().forEach((w) => w.webContents.send('changed', s)),
      demo
    )
    await snap('reminder', b)
    await snap('return')
    await click(b, 'Relevant')
    await click(b, 'Off track')
    await snap('recovery', b)
    await click(b, 'Return')
    await click(b, 'Capture')
    await snap('capture', b)
    await b.keyboard.press('Escape')
    await click(p, 'Pause')
    await snap('paused')
    await click(p, 'Finish session')
    await snap('review', b)
    await snap('checkpoint')
    await resize(app, 800, 600)
    await snap('ended-small')
    await expect(p.getByRole('button', { name: 'Add a note' })).toBeInViewport({ ratio: 1 })
    await resize(app, 1180, 790)
    await click(p, 'Add a note')
    await click(p, 'Partial')
    await click(p, 'Break · 5 min')
    await expect(p.locator('.phase')).toHaveText('Break')
    await snap('break', b)
    await click(p, 'Skip break')
    await click(p, 'Hide Attune Bar')
    await click(p, 'Tasks')
    await click(p, 'Refine the navigation flow')
    await snap('tasks')
    await resize(app, 800, 600)
    await snap('tasks-small')
    for (const [width, height] of [
      [800, 600],
      [1280, 720],
      [1440, 900]
    ]) {
      await resize(app, width, height)
      for (const name of ['Focus', 'Tasks', 'Calendar', 'Soundscape', 'Insights', 'Settings']) {
        await click(p, name)
        if (name === 'Settings') await click(p, 'Focus Detection')
        if (name === 'Calendar') await p.locator('.schedule').evaluate((el) => (el.scrollTop = 8 * 64))
        if (name === 'Soundscape' && width === 1280) await click(p, 'Forest')
        await snap(name.toLowerCase() + '-' + width)
      }
    }
    await resize(app, 1180, 790)
    await click(p, 'Timer')
    await snap('timer-settings')
    await click(p, 'Insights')
    await click(p, 'Day')
    await snap('day')
    await click(p, 'Settings')
    await click(p, 'Appearance')
    await click(p, 'Light')
    for (const name of ['Settings', 'Focus', 'Tasks', 'Calendar', 'Soundscape', 'Insights']) {
      await click(p, name)
      if (name === 'Calendar') await p.locator('.schedule').evaluate((el) => (el.scrollTop = 8 * 64))
      await snap(name.toLowerCase() + '-light')
    }
    await click(p, 'Show Attune Bar')
    await click(b, 'Expand')
    await snap('bar-light', b)
    await click(p, 'Focus')
    await click(p, 'Start focus')
    await click(p, 'Finish session')
    await snap('ended-light')
    await snap('ended-bar-light', b)
    expect(errors).toEqual([])
  } finally {
    await app.close()
    clean(dir)
  }
})

test('daily timeline clips at local midnight and excludes the next day', async () => {
  const dir = profile()
  const db = new Store(join(dir, 'attune.sqlite'))
  const d = defaults()
  const midnight = new Date().setHours(0, 0, 0, 0)
  const tomorrow = +addDays(midnight, 1)
  for (const start of [midnight - 1800000, tomorrow]) {
    d.sessions.push({
      id: String(start),
      title: 'Reading',
      mode: 'Countdown',
      work: 'Digital',
      taskId: null,
      start,
      end: start + 3600000,
      elapsed: 3600000,
      minutes: 60,
      completed: true,
      spans: [{ start, duration: 3600000 }],
      stats: emptyStats()
    })
  }
  db.save(d)
  db.close()
  const { app, p } = await launch(dir)
  try {
    await click(p, 'Insights')
    await click(p, 'Day')
    await expect(p.locator('.metrics')).toContainText('30m')
    expect(
      await p.locator('.line i').evaluateAll((marks) => marks.map((m) => m.getAttribute('title')))
    ).toEqual(['Reading · 00:00 · 30m'])
  } finally {
    await app.close()
    clean(dir)
  }
})
