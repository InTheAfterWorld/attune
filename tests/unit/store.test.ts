import { expect, it, afterEach, beforeEach } from 'vitest'
import { Store, update } from '../../src/main/store'
import { commandSchema, defaults, type Task } from '../../src/shared/model'

const task: Task = {
  id: 'a',
  title: 'Draft',
  due: '',
  completed: null,
  estimate: 15,
  next: '',
  criteria: '',
  priority: 1,
  subtasks: []
}
let db: Store
beforeEach(() => {
  db = new Store(':memory:')
})
afterEach(() => db.close())

it('stores a paused checkpoint without mutating the live timer', () => {
  const d = defaults()
  const live = update(d, { type: 'timer', id: d.clock.id, action: 'start' }, 1000)
  db.save(live, d, 7800)
  expect(live.clock.phase).toBe('running')
  expect(db.load().clock).toMatchObject({
    phase: 'paused',
    elapsed: 6800,
    recovered: true,
    spans: [{ start: 1000, duration: 6800 }]
  })
})
it('keeps task order, removes planned blocks and keeps anonymized time after deletion', () => {
  const d = defaults()
  d.tasks = [task, { ...task, id: 'b' }]
  d.blocks = [{ id: 'test', title: task.title, taskId: 'a', duration: 60, start: 12345678 }]
  db.save(d)
  const moved = update(d, { type: 'move', id: 'b', before: 'a' }, 100)
  db.save(moved, d)
  expect(db.load().tasks.map((t) => t.id)).toEqual(['b', 'a'])
  const live = update(moved, { type: 'timer', action: 'start', id: moved.clock.id, taskId: 'a' }, 1000)
  const del = { type: 'delete', kind: 'task', id: 'a' } as const
  expect(() => update(live, del, 2000)).toThrow()
  const end = update(live, { type: 'timer', action: 'finish', id: live.clock.id }, 6000)
  db.save(end, moved)
  const reviewed = update(
    end,
    { type: 'review', id: end.clock.id, next: 'Proofread', outcome: 'Completed' },
    7000
  )
  db.save(reviewed, end)
  expect(db.load().tasks[1]).toMatchObject({ completed: 7000, next: 'Proofread' })
  expect(db.load().clock.taskId).toBeNull()
  db.save(update(reviewed, del, 9000), reviewed)
  expect(db.load().blocks).toEqual([])
  expect(db.load().sessions[0]).toMatchObject({ taskId: null, title: '', elapsed: 5000, next: '' })
  db.erase()
  expect(db.load()).toEqual(defaults())
})
it.each([
  { type: 'task', task: { ...task, due: '2030-02-30' } },
  { type: 'capture', text: ' ' },
  { type: 'window', action: 'shell' },
  { type: 'timer', id: 'x', action: 'start', minutes: -1 },
  { type: 'prefs', patch: { dark: true, unknown: 1 } },
  { type: 'audio', mix: { Rain: 2 } }
])('blocks malformed IPC request %j', (cmd) => {
  expect(commandSchema.safeParse(cmd).success).toBe(false)
})

it('applies a changed work preference to the next interval only', () => {
  const d = defaults()
  const live = update(d, { type: 'timer', id: d.clock.id, action: 'start' }, 1000)
  const changed = update(live, { type: 'prefs', patch: { work: 41 } }, 1500)
  expect(changed.clock.target).toBe(25 * 60000)
  const end = update(changed, { type: 'timer', id: live.clock.id, action: 'finish' }, 2000)
  const ready = update(end, { type: 'timer', id: live.clock.id, action: 'reset' }, 2100)
  expect(ready.sessions[0].minutes).toBe(25)
  expect(ready.clock.target).toBe(41 * 60000)
})

it('accepts only the first review from either window and starts the due break atomically', () => {
  const d = defaults()
  d.tasks = [task]
  d.clock.cycle = d.prefs.cycles - 1
  const live = update(d, { type: 'timer', id: d.clock.id, action: 'start', taskId: task.id }, 1000)
  const id = live.clock.id
  const end = update(live, { type: 'timer', id, action: 'finish' }, 1600000)
  const review = { type: 'review', id, outcome: 'Completed', next: '', takeBreak: true } as const
  const saved = update(end, review, 1601000)
  expect(() => update(saved, { ...review, outcome: 'Partial', next: 'Stale' }, 1601100)).toThrow()
  expect(saved.clock).toMatchObject({ rest: true, phase: 'running', target: d.prefs.longRest * 60000 })
  expect(saved.sessions[0].outcome).toBe('Completed')
  expect(saved.tasks[0].next).toBe('')
})

it('holds both concurrent draft edits and blocks stale next-step writes in either direction', () => {
  let d = defaults()
  d.tasks = [task]
  d = update(d, { type: 'timer', action: 'start', taskId: 'a', id: d.clock.id }, 1000)
  const { id } = d.clock
  d = update(d, { type: 'timer', action: 'finish', id }, 2000)
  const edit = { type: 'draft', id, field: 'next', before: '', value: 'First' } as const
  d = update(d, edit, 2100)
  d = update(d, { ...edit, value: 'Second' }, 2200)
  expect(d.clock.draft).toMatchObject({ next: 'First', conflict: { other: 'Second' } })
  const done = { type: 'review', id } as const
  expect(() => update(d, done, 2300)).toThrow()
  expect(() => update(d, { ...edit, resolve: 'Stale', before: 'First' }, 2350)).toThrow()
  d = update(d, { ...edit, resolve: 'Second', before: 'First', value: 'Second' }, 2400)
  d = update(d, { type: 'editTask', id: 'a', patch: { next: 'Saved' } }, 2500)
  expect(() => update(d, done, 2600)).toThrow()
  d = update(d, { ...edit, resolve: 'Saved', before: 'Second', value: 'Second' }, 2700)
  d = update(d, done, 2800)
  expect(() =>
    update(d, { type: 'editTask', id: 'a', expectedNext: 'Saved', patch: { next: 'Old' } }, 2900)
  ).toThrow()
  expect(d.tasks[0].next).toBe('Second')
  expect(d.clock.draft).toBeUndefined()
})
