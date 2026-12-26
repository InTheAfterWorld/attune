import { hash } from 'node:crypto'
import { z } from 'zod'
import {
  blockSchema,
  defaults,
  draftSchema,
  epoch,
  id,
  minutes,
  mixSchema,
  modes,
  note,
  outcomes,
  prefsSchema,
  starterProfiles,
  taskSchema,
  title,
  workModes,
  type Data
} from '../shared/model'
import { pause } from '../domain/clock'

const selection = { mode: z.enum(modes), work: z.enum(workModes), minutes }
const timeline = {
  ...selection,
  id,
  taskId: id.nullable(),
  title: z.string().max(200),
  start: epoch,
  elapsed: epoch,
  spans: z.array(z.strictObject({ start: epoch, duration: epoch })),
  stats: z.strictObject({
    apps: z.record(z.string().min(1), epoch),
    detours: z.int().nonnegative(),
    distracted: epoch,
    recoveries: z.array(epoch)
  }),
  entries: z
    .array(
      z.discriminatedUnion('kind', [
        z.strictObject({ kind: z.literal('Pause'), at: epoch, text: note }),
        z.strictObject({
          kind: z.literal('Side trip'),
          at: epoch,
          text: title,
          duration: epoch,
          result: note
        })
      ])
    )
    .optional()
}
const clock = z.strictObject({
  ...timeline,
  phase: z.enum(['ready', 'running', 'paused', 'finished']),
  rest: z.boolean(),
  recovered: z.boolean(),
  since: epoch,
  target: epoch,
  cycle: z.int().nonnegative(),
  profile: title.max(32).optional(),
  draft: draftSchema.optional(),
  trip: z
    .strictObject({
      id,
      goal: title,
      at: epoch,
      until: epoch,
      due: z.boolean().optional(),
      result: note.optional()
    })
    .optional()
})
const session = z.strictObject({
  ...timeline,
  // Extensions may take a session past the maximum selectable duration.
  minutes: z.number().positive(),
  end: epoch,
  completed: z.boolean(),
  progress: note.optional(),
  next: note.optional(),
  outcome: z.enum(outcomes).optional()
})
const schema = z.strictObject({
  tasks: z.array(taskSchema),
  blocks: z.array(blockSchema),
  thoughts: z.array(z.strictObject({ id, text: note.min(1), at: epoch })),
  sessions: z.array(session),
  profiles: z.array(z.strictObject({ ...selection, name: title.max(32), rest: minutes, mix: mixSchema })),
  presets: z.array(z.strictObject({ name: title.max(55), mix: mixSchema })),
  barPosition: z.strictObject({ x: z.int32(), y: z.int32() }).optional(),
  mix: mixSchema,
  prefs: prefsSchema,
  clock
})

function validate(input: unknown): Data {
  const d = schema.parse(input)
  const c = d.clock
  const ids = new Set(d.tasks.map((t) => t.id))
  const profiles = [...starterProfiles, ...d.profiles].map((p) => p.name)
  const current = d.sessions.find((s) => s.id === c.id)
  const unique = (keys: string[]) => new Set(keys).size === keys.length
  if (
    [d.tasks, d.blocks, d.sessions, d.thoughts, d.prefs.rules].some(
      (list) => !unique(list.map((v) => v.id))
    ) ||
    !unique(profiles.map((name) => name.toLowerCase())) ||
    !unique(d.presets.map((v) => v.name)) ||
    (c.profile && !profiles.includes(c.profile)) ||
    [c, ...d.blocks, ...d.sessions, ...d.prefs.rules].some((v) => v.taskId && !ids.has(v.taskId)) ||
    c.cycle >= d.prefs.cycles ||
    (c.target && c.elapsed > c.target) ||
    (c.phase === 'finished' ? !current || current.taskId !== c.taskId : current || c.draft) ||
    (c.draft && (c.draft.next === undefined) !== (c.draft.baseNext === undefined)) ||
    (c.trip && (c.rest || c.trip.at > c.elapsed || c.trip.until < c.trip.at)) ||
    (c.phase === 'ready' && (c.elapsed || c.rest || c.trip)) ||
    [c, ...d.sessions].some(
      (s) =>
        s.spans.reduce((ms, r) => ms + r.duration, 0) !== s.elapsed ||
        s.entries?.some((e) => e.at + (e.kind === 'Side trip' ? e.duration : 0) > s.elapsed)
    )
  )
    throw Error('Inconsistent records.')
  return d
}

export function encodeBackup(data: Data, now: number, ordinary = false) {
  const clock = structuredClone(data.clock)
  pause(clock, now)
  const copy = validate({ ...data, clock })
  if (ordinary) return JSON.stringify({ version: 1, ...copy }, null, 2)
  return JSON.stringify({
    version: 2,
    kind: 'Attune backup',
    checksum: hash('sha256', JSON.stringify(copy)),
    data: copy
  })
}

export function parseBackup(text: string): Data {
  try {
    const raw = JSON.parse(text)
    let data: Data
    if (raw?.version === 1) {
      const fields = { ...raw }
      delete fields.version
      const standard = defaults().prefs
      // These are the only fields absent from a 0.1 export.
      data = validate({
        profiles: [],
        ...fields,
        prefs: { pauseKey: standard.pauseKey, starterRules: standard.starterRules, ...fields.prefs }
      })
    } else {
      const file = z
        .strictObject({
          kind: z.literal('Attune backup'),
          version: z.literal(2),
          checksum: z.string(),
          data: z.unknown()
        })
        .parse(raw)
      if (file.checksum !== hash('sha256', JSON.stringify(file.data))) throw Error()
      data = validate(file.data)
    }
    // Old exports can contain a live timer. Never count the time since export.
    pause(data.clock, data.clock.since)
    if (data.clock.phase === 'paused') data.clock.recovered = true
    data.sessions.sort((a, b) => b.start - a.start)
    return data
  } catch {
    throw Error('Invalid or unsupported Attune file. Your data is unchanged.')
  }
}
