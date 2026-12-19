import { DatabaseSync } from 'node:sqlite'
import { drizzle } from 'drizzle-orm/node-sqlite'
import { sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { eq, sql } from 'drizzle-orm'
import {
  defaults,
  type Data,
  type Command,
  duration,
  starterProfiles,
  outcomes,
  type Outcome
} from '../shared/model'
import { pause, ready, control } from '../domain/clock'

const records = sqliteTable('records', { key: text().primaryKey(), body: text({ mode: 'json' }).notNull() })
function connect(path: string) {
  const client = new DatabaseSync(path)
  const version = client.prepare('PRAGMA user_version').get()?.user_version
  if (Number(version) > 1) {
    client.close()
    throw Error('Newer Attune database.')
  }
  client.exec(
    'PRAGMA secure_delete=ON; PRAGMA journal_mode=DELETE; CREATE TABLE IF NOT EXISTS records (key TEXT PRIMARY KEY, body TEXT NOT NULL)'
  )
  if (version === 0) client.exec('PRAGMA user_version = 1')
  return drizzle({ client })
}
const collections = ['sessions', 'tasks', 'thoughts', 'blocks'] as const
export class Store {
  db: ReturnType<typeof connect>
  constructor(path: string) {
    this.db = connect(path)
  }
  load() {
    const d = defaults()
    const standard = d.prefs
    const rows = this.db
      .select()
      .from(records)
      .orderBy(sql`rowid`)
      .all()
    for (const row of rows) {
      const key = row.key.split('/')[0]
      if (key === 'state') Object.assign(d, row.body)
      else for (const list of collections) if (list === key) (d[list] as unknown[]).push(row.body)
    }
    d.prefs = { ...standard, ...d.prefs }
    d.sessions.sort((a, b) => b.start - a.start)
    d.thoughts.sort((a, b) => b.at - a.at)
    if (d.clock.phase === 'paused') d.clock.recovered = true
    return d
  }
  restore(d: Data) {
    this.write(d, undefined, Date.now(), true)
  }
  save(d: Data, prev?: Data, now = Date.now()) {
    this.write(d, prev, now, false)
  }
  private write(d: Data, prev: Data | undefined, now: number, replaceAll: boolean) {
    const { clock, prefs, mix, presets, profiles } = d
    const saved = structuredClone(clock)
    pause(saved, now)
    this.db.transaction((tx) => {
      if (replaceAll) tx.delete(records).run()
      function put(key: string, body: unknown) {
        tx.insert(records)
          .values({ key, body })
          .onConflictDoUpdate({ target: records.key, set: { body } })
          .run()
      }
      put('state', { clock: saved, prefs, mix, presets, profiles, barPosition: d.barPosition })
      for (const name of collections) {
        if (d[name] === prev?.[name]) continue
        const old = new Map(prev?.[name].map((item) => [item.id, item] as const))
        const ids = new Set(d[name].map((item) => item.id))
        if (name === 'tasks' && prev?.tasks.some((t, i) => d.tasks[i]?.id !== t.id)) {
          for (const key of old.keys())
            tx.delete(records)
              .where(eq(records.key, 'tasks/' + key))
              .run()
          old.clear()
        }
        for (const item of d[name]) if (old.get(item.id) !== item) put(name + '/' + item.id, item)
        for (const id of old.keys())
          if (!ids.has(id))
            tx.delete(records)
              .where(eq(records.key, name + '/' + id))
              .run()
      }
    })
  }
  erase() {
    this.db.delete(records).run()
    this.db.$client.exec('VACUUM')
  }
  close() {
    this.db.$client.close()
  }
}

function replace<T extends { id: string }>(items: T[], item: T) {
  return items.some((t) => t.id === item.id)
    ? items.map((t) => (t.id === item.id ? item : t))
    : [...items, item]
}
export function update(before: Data, a: Command, now: number): Data {
  const d = { ...before, clock: structuredClone(before.clock) }
  switch (a.type) {
    case 'prefs': {
      const original = duration(d.clock.mode, d.prefs)
      d.prefs = { ...d.prefs, ...a.patch }
      if (d.clock.cycle >= d.prefs.cycles) d.clock.cycle = 0
      if (!d.clock.profile && duration(d.clock.mode, d.prefs) !== original) {
        d.clock.minutes = duration(d.clock.mode, d.prefs)
        if (d.clock.phase === 'ready') ready(d)
      }
      break
    }
    case 'task':
      d.tasks = replace(d.tasks, a.task)
      break
    case 'subtask': {
      const task = d.tasks.find((t) => t.id === a.id)
      if (!task) throw Error('Task unavailable.')
      const subtasks = [...task.subtasks]
      const { index, change } = a
      if (index === subtasks.length && change && 'title' in change)
        subtasks.push({ title: change.title, done: false })
      else if (!subtasks[index]) throw Error('Subtask unavailable.')
      else if (change) subtasks[index] = { ...subtasks[index], ...change }
      else subtasks.splice(index, 1)
      d.tasks = replace(d.tasks, { ...task, subtasks })
      break
    }
    case 'editTask': {
      const prior = d.tasks.find((t) => t.id === a.id)
      if (!prior) throw Error('Task unavailable.')
      if (a.expectedNext !== undefined && prior.next !== a.expectedNext && prior.next !== a.patch.next)
        throw Error('Next step changed. Check the saved value.')
      const task = { ...prior, ...a.patch }
      d.tasks = replace(d.tasks, task)
      if (prior.title !== task.title)
        d.blocks = d.blocks.map((b) =>
          b.taskId === a.id && b.title === prior.title ? { ...b, title: task.title } : b
        )
      if (d.clock.taskId === a.id) {
        if (d.clock.phase === 'ready') ready(d)
        else d.clock.title = task.title
      }
      break
    }
    case 'block':
      d.blocks = replace(d.blocks, a.block)
      break
    case 'move': {
      const t = d.tasks.find((t) => t.id === a.id)
      if (t && a.id !== a.before) {
        d.tasks = d.tasks.filter((t) => t.id !== a.id)
        d.tasks.splice(
          d.tasks.findIndex((t) => t.id === a.before),
          0,
          t
        )
      }
      break
    }
    case 'delete':
      if (a.kind === 'task') {
        if (d.clock.taskId === a.id && ['paused', 'running'].includes(d.clock.phase))
          throw Error('Finish the active task first.')
        d.tasks = d.tasks.filter((t) => t.id !== a.id)
        d.prefs = { ...d.prefs, rules: d.prefs.rules.filter((r) => r.taskId !== a.id) }
        d.blocks = d.blocks.filter((b) => b.taskId !== a.id)
        d.sessions = d.sessions.map((s) =>
          s.taskId === a.id
            ? { ...s, taskId: null, title: '', next: '', progress: undefined, entries: undefined }
            : s
        )
        if (d.clock.taskId === a.id) ready(d)
      }
      if (a.kind === 'block') d.blocks = d.blocks.filter((b) => b.id !== a.id)
      if (a.kind === 'thought') d.thoughts = d.thoughts.filter((t) => t.id !== a.id)
      if (a.kind === 'profile') {
        if (d.clock.phase !== 'ready') throw Error('Finish the current session first.')
        d.profiles = d.profiles.filter((t) => t.name !== a.id)
        if (d.clock.profile === a.id) delete d.clock.profile
      }
      if (a.kind === 'preset') d.presets = d.presets.filter((t) => t.name !== a.id)
      break
    case 'capture':
      d.thoughts = [{ id: crypto.randomUUID(), text: a.text, at: now }, ...d.thoughts]
      break
    case 'profile':
    case 'saveProfile': {
      const c = d.clock
      if (c.phase !== 'ready') throw Error('Finish the current session first.')
      const profile = [...starterProfiles, ...d.profiles].find(
        (p) => p.name.toLowerCase() === a.name.toLowerCase()
      )
      if (a.type === 'saveProfile') {
        if (profile) throw Error('Choose a different profile name.')
        d.profiles = [
          ...d.profiles,
          { name: a.name, mode: c.mode, work: c.work, minutes: c.minutes, rest: a.rest, mix: d.mix }
        ]
        c.profile = a.name
      } else {
        if (!profile) throw Error('Profile unavailable.')
        const { name, mode, work, minutes, mix } = profile
        control(d, { type: 'select', mode, work, minutes }, now)
        d.mix = mix
        c.profile = name
      }
      break
    }
    case 'audio':
      if (a.mix) d.mix = a.mix
      if (a.save) d.presets = [...d.presets.filter((t) => t.name !== a.save), { name: a.save, mix: d.mix }]
      break
    case 'bookmark':
    case 'trip':
    case 'returnTrip':
    case 'tripNote':
    case 'extendTrip':
      control(d, a, now)
      break
    case 'timer':
    case 'select':
      if (
        d.clock.draft &&
        a.type === 'timer' &&
        ['reset', 'start', 'rest'].includes(a.action) &&
        !(a.action === 'reset' && a.discardDraft)
      )
        throw Error('Save or discard your review first.')
      d.sessions = [...d.sessions]
      control(d, a, now)
      break
    case 'draft': {
      const c = d.clock
      if (c.phase !== 'finished' || c.id !== a.id) throw Error('Session already closed.')
      const draft = (c.draft ??= {})
      const { field, value, before } = a
      const saved = d.tasks.find((t) => t.id === c.taskId)?.next ?? ''
      const current = draft[field] ?? (field === 'next' ? saved : '')
      if (field === 'outcome' && value && !outcomes.includes(value as Outcome))
        throw Error('Invalid outcome.')
      if (a.resolve !== undefined && (before !== current || a.resolve !== (draft.conflict?.other ?? saved)))
        throw Error('The other edit changed. Check both values.')
      if (draft.conflict && a.resolve === undefined) {
        if (draft.conflict.field === field && draft.conflict.other === before) draft.conflict.other = value
        else throw Error('Resolve the review conflict first.')
      } else if (before !== current && current !== value) {
        draft.conflict = { field, other: value }
      } else {
        const resolvingTask = a.resolve !== undefined && !draft.conflict
        delete draft.conflict
        if (field === 'outcome') draft.outcome = (value || undefined) as Outcome | undefined
        if (field === 'progress') draft.progress = value || undefined
        if (field === 'next') {
          if (resolvingTask || draft.baseNext === undefined) draft.baseNext = saved
          if (value === saved) {
            delete draft.next
            delete draft.baseNext
          } else draft.next = value
        }
      }
      if (!draft.outcome && !draft.progress && draft.next === undefined && !draft.conflict) delete c.draft
      break
    }
    case 'review': {
      if (d.clock.phase !== 'finished' || d.clock.id !== a.id) throw Error('Session already closed.')
      const session = d.sessions.find((s) => s.id === a.id)
      if (!session) throw Error('Session unavailable.')
      const task = d.tasks.find((t) => t.id === session.taskId)
      const draft = d.clock.draft
      const outcome = draft?.outcome ?? a.outcome
      const progress = draft?.progress?.trim() ?? a.progress
      const edited = draft?.next?.trim() ?? a.next
      if (
        draft?.conflict ||
        (task && edited !== undefined && edited !== task.next && task.next !== (draft?.baseNext ?? ''))
      )
        throw Error('Next step changed. Check the saved value.')
      const next = edited ?? task?.next
      d.sessions = replace(d.sessions, { ...session, outcome, next, progress })
      if (task && (edited !== undefined || outcome === 'Completed'))
        d.tasks = replace(d.tasks, {
          ...task,
          next: edited ?? task.next,
          completed: outcome === 'Completed' ? now : task.completed
        })
      if (a.takeBreak) control(d, { type: 'timer', action: 'rest', id: a.id }, now)
      else ready(d)
    }
  }
  return d
}
