import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it, expect } from 'vitest'
import { defaults } from '../../src/shared/model'
import { Store, update } from '../../src/main/store'
import { encodeBackup, parseBackup } from '../../src/main/backup'

function sample() {
  const d = defaults()
  d.tasks.push({
    id: 'a',
    title: '写作',
    priority: 1,
    due: '',
    completed: null,
    next: 'Read',
    criteria: 'OK',
    estimate: 20,
    subtasks: [{ title: 'sub', done: true }]
  })
  d.blocks.push({ id: 'b', title: 'Write', start: 500, taskId: 'a', duration: 30 })
  d.thoughts.push({ id: 'c', text: 'Idea', at: 200 })
  d.prefs.master = 0.25
  d.profiles.push({ name: 'Custom', mode: 'Countdown', work: 'Digital', minutes: 42, rest: 9, mix: d.mix })
  d.presets.push({ name: 'Rain mix', mix: d.mix })
  d.barPosition = { x: -20, y: 10 }
  return d
}

it('backs up a running timer as a paused checkpoint and round-trips all collections', () => {
  const live = update(sample(), { type: 'timer', action: 'start', id: 'initial', taskId: 'a' }, 1000)
  const copy = parseBackup(encodeBackup(live, 3456))
  expect(live.clock.phase).toBe('running')
  expect(copy.clock).toMatchObject({ phase: 'paused', recovered: true, elapsed: 2456 })
  const db = new Store(':memory:')
  try {
    db.restore(copy)
    expect(db.load()).toEqual(copy)
    expect(parseBackup(encodeBackup(copy, 4999, true))).toEqual(copy)
  } finally {
    db.close()
  }
})

it('supports the original v1 JSON and supplies only the missing 0.1 fields', () => {
  const d = sample()
  const old = JSON.parse(JSON.stringify({ version: 1, ...d }))
  delete old.profiles
  delete old.barPosition
  delete old.prefs.pauseKey
  delete old.prefs.starterRules
  expect(parseBackup(JSON.stringify(old))).toEqual({ ...d, profiles: [], barPosition: undefined })
})

it('rejects malformed, altered, incompatible or inconsistent files before writing', () => {
  const d = sample()
  const v1 = { ...d, version: 1 }
  const data = encodeBackup(d, 5000)
  for (const bad of [
    '{',
    '{}',
    data.replace('Custom', 'Edited'),
    JSON.stringify({ ...v1, version: 99 }),
    JSON.stringify({ ...v1, tasks: [...d.tasks, ...d.tasks] }),
    JSON.stringify({ ...v1, tasks: [] }),
    JSON.stringify({ ...v1, prefs: { ...d.prefs, work: -1 } }),
    JSON.stringify({ ...v1, clock: { ...d.clock, phase: 'finished' } }),
    JSON.stringify({ ...v1, mix: { Rain: 0.1 } }),
    JSON.stringify({ ...v1, unknownFutureField: true })
  ])
    expect(() => parseBackup(bad)).toThrow()
})

it('rolls back deletions and inserts together on a mid-restore SQLite failure', () => {
  const db = new Store(':memory:')
  try {
    const original = defaults()
    original.tasks = [{ ...sample().tasks[0], title: 'Keep original' }]
    db.save(original)
    db.db.$client.exec(
      "CREATE TRIGGER deny BEFORE INSERT ON records WHEN NEW.key='blocks/b' BEGIN SELECT RAISE(ABORT,'Disk'); END"
    )
    expect(() => db.restore(sample())).toThrow()
    expect(db.load()).toEqual(original)
    db.db.$client.exec('DROP TRIGGER deny')
    db.restore(sample())
    expect(db.load()).toEqual(sample())
  } finally {
    db.close()
  }
})

it('marks a legacy database on open and refuses a future version without modifying it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'attune-version-'))
  const path = join(dir, 'test.sqlite')
  try {
    const db = new Store(path)
    const version = db.db.$client.prepare('PRAGMA user_version').get()?.user_version
    db.save(sample())
    db.db.$client.exec('PRAGMA user_version=2')
    db.close()
    expect(version).toBe(1)
    expect(() => new Store(path)).toThrow('Newer Attune database.')
    const reader = new DatabaseSync(path, { readOnly: true })
    try {
      expect(reader.prepare('PRAGMA user_version').get()?.user_version).toBe(2)
      expect(reader.prepare("SELECT body FROM records WHERE key='tasks/a'").get()?.body).toContain('写作')
    } finally {
      reader.close()
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

it('keeps a review draft, matched session and activity totals without resuming a grant', () => {
  let d = sample()
  d = update(d, { type: 'timer', action: 'start', id: d.clock.id, taskId: 'a' }, 100)
  const id = d.clock.id
  d.clock.stats.apps = { Editor: 1000 }
  d = update(d, { type: 'trip', id, goal: 'Check the plan' }, 200)
  d = update(d, { type: 'returnTrip', id: d.clock.trip!.id, result: 'Confirmed' }, 520)
  d = update(d, { type: 'timer', action: 'finish', id }, 1200)
  d = update(d, { type: 'draft', field: 'next', id, before: 'Read', value: 'New edit' }, 1250)
  d = update(d, { type: 'editTask', id: 'a', patch: { next: 'Saved' } }, 1300)
  d.prefs.rules = [{ id: 'rule', match: 'Editor', taskId: 'a', field: 'App', kind: 'Relevant' }]
  const copy = parseBackup(encodeBackup(d, 1500))
  expect(copy).toEqual(d)
  expect(() => update(copy, { type: 'review', id }, 1600)).toThrow()
  expect(copy).not.toHaveProperty('detection')
})
