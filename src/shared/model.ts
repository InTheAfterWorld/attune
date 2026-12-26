import { z } from 'zod'

export const modes = ['Pomodoro', 'Countdown', 'Stopwatch', 'Deep Work'] as const
export const tracks = [
  'Rain',
  'Forest',
  'Ocean',
  'Cafe',
  'Fireplace',
  'White Noise',
  'Pink Noise',
  'Brown Noise'
] as const
export const workModes = ['Digital', 'Study', 'Reading', 'Offline'] as const
export type Mode = (typeof modes)[number]
export type Work = (typeof workModes)[number]
export type Track = (typeof tracks)[number]
export const id = z.string().min(1).max(80)
export const title = z.string().trim().min(1).max(200)
export const note = z.string().trim().max(600)
export const minutes = z.int().min(1).max(600)
export const epoch = z.int().nonnegative().max(8640000000000000)
export const taskSchema = z.strictObject({
  id,
  title,
  priority: z.int().min(0).max(3),
  due: z.union([z.literal(''), z.iso.date()]),
  estimate: z.int().min(0).max(10000),
  next: note,
  criteria: note,
  completed: epoch.nullable(),
  subtasks: z.array(z.strictObject({ title, done: z.boolean() })).max(100)
})
export type Task = z.infer<typeof taskSchema>
export const blockSchema = z.strictObject({
  id,
  taskId: id.nullable(),
  title,
  start: epoch,
  duration: z.int().min(5).max(1440)
})
export type Block = z.infer<typeof blockSchema>
export const outcomes = ['Completed', 'Partial', 'Blocked'] as const
export type Outcome = (typeof outcomes)[number]
export const mixSchema = z.record(z.enum(tracks), z.number().min(0).max(1))
export type Mix = z.infer<typeof mixSchema>
export const prefsSchema = z.strictObject({
  dark: z.boolean(),
  closeToTray: z.boolean(),
  compactNav: z.boolean(),
  landscape: z.boolean(),
  work: minutes,
  countdown: minutes,
  deep: minutes,
  rest: minutes,
  longRest: minutes,
  cycles: z.int().min(1).max(12),
  sound: z.boolean(),
  notify: z.boolean(),
  reminders: z.boolean(),
  master: z.number().min(0).max(1),
  fade: z.boolean(),
  linkAudio: z.boolean(),
  pauseKey: z.enum(['Ctrl+Alt+Space', 'Ctrl+Shift+Y', 'Off']),
  starterRules: z.boolean(),
  captureKey: z.enum(['Ctrl+Shift+Space', 'Ctrl+Shift+J', 'Ctrl+Alt+P', 'Off']),
  barKey: z.enum(['Ctrl+Shift+B', 'Ctrl+Alt+B', 'Off']),
  exclusions: z.string().max(1200),
  rules: z
    .array(
      z.strictObject({
        id,
        taskId: id.optional(),
        field: z.enum(['App', 'Title']),
        match: title,
        kind: z.enum(['Relevant', 'Unrelated', 'Learning', 'Entertainment'])
      })
    )
    .max(200)
})
export type Prefs = z.infer<typeof prefsSchema>
export type Rule = Prefs['rules'][number]
export interface Selection {
  taskId: string | null
  mode: Mode
  minutes: number
  work: Work
}
export interface Span {
  start: number
  duration: number
}
export interface Stats {
  apps: Record<string, number>
  detours: number
  distracted: number
  recoveries: number[]
}
export type Entry =
  | { kind: 'Pause'; at: number; text: string }
  | { kind: 'Side trip'; at: number; text: string; duration: number; result: string }
export interface Profile {
  name: string
  mode: Mode
  minutes: number
  work: Work
  rest: number
  mix: Mix
}
export interface Session extends Selection {
  entries?: Entry[]
  progress?: string
  id: string
  title: string
  start: number
  end: number
  elapsed: number
  spans: Span[]
  stats: Stats
  outcome?: Outcome
  next?: string
  completed: boolean
}
const rawNote = z.string().max(600)
export const draftSchema = z.strictObject({
  next: rawNote.optional(),
  baseNext: note.optional(),
  progress: rawNote.optional(),
  outcome: z.enum(outcomes).optional(),
  conflict: z
    .strictObject({
      field: z.enum(['progress', 'next', 'outcome']),
      other: rawNote
    })
    .optional()
})
export interface Clock extends Selection {
  draft?: z.infer<typeof draftSchema>
  profile?: string
  entries?: Entry[]
  trip?: { id: string; goal: string; at: number; until: number; due?: boolean; result?: string }
  id: string
  title: string
  phase: 'ready' | 'running' | 'paused' | 'finished'
  rest: boolean
  elapsed: number
  since: number
  start: number
  target: number
  spans: Span[]
  cycle: number
  recovered: boolean
  stats: Stats
}
export type Activity =
  | 'Active work'
  | 'Passive learning'
  | 'Passive entertainment'
  | 'Offline work'
  | 'Idle'
  | 'Unknown'
  | 'Unrelated'
  | 'Neutral'
export type Intervention = 'none' | 'hint' | 'reminder' | 'recovery'
export interface Detection {
  on: boolean
  titles: boolean
  activity: Activity
  reason: string
  score: number
  app: string
  level: Intervention
  seconds: number
}
export interface Data {
  barPosition?: { x: number; y: number }
  tasks: Task[]
  blocks: Block[]
  sessions: Session[]
  thoughts: { id: string; text: string; at: number }[]
  prefs: Prefs
  clock: Clock
  mix: Mix
  profiles: Profile[]
  presets: { name: string; mix: Mix }[]
}
export interface Snapshot extends Data {
  detection: Detection
  available: boolean
  playing: boolean
  bar: boolean
  errors: string[]
  serial: number
  sampled: number
}
const windowAction = z.enum([
  'min',
  'max',
  'close',
  'main',
  'bar',
  'capture',
  'doneCapture',
  'expand',
  'collapse',
  'fullscreen',
  'privacy',
  'licenses',
  'feedback',
  'export',
  'backup',
  'restore',
  'erase',
  'quit'
])
export const commandSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('window'), action: windowAction }),
  z.strictObject({ type: z.literal('unsaved'), pending: z.boolean() }),
  z.strictObject({ type: z.literal('prefs'), patch: prefsSchema.partial() }),
  z.strictObject({ type: z.literal('task'), task: taskSchema }),
  z.strictObject({
    type: z.literal('editTask'),
    id,
    expectedNext: note.optional(),
    patch: taskSchema.omit({ id: true, subtasks: true }).partial()
  }),
  z.strictObject({
    type: z.literal('subtask'),
    id,
    index: z.int().min(0).max(99),
    change: z.union([z.strictObject({ title }), z.strictObject({ done: z.boolean() }), z.null()])
  }),
  z.strictObject({ type: z.literal('move'), id, before: id }),
  z.strictObject({
    type: z.literal('delete'),
    kind: z.enum(['task', 'block', 'thought', 'preset', 'profile']),
    id
  }),
  z.strictObject({ type: z.literal('block'), block: blockSchema }),
  z.strictObject({ type: z.literal('capture'), text: note.min(1) }),
  z.strictObject({ type: z.literal('bookmark'), id, at: epoch, text: note }),
  z.strictObject({ type: z.literal('openBookmark'), id, at: epoch }),
  z.strictObject({ type: z.literal('trip'), id, goal: title }),
  z.strictObject({ type: z.literal('extendTrip'), id }),
  z.strictObject({ type: z.literal('tripNote'), id, result: note }),
  z.strictObject({ type: z.literal('returnTrip'), id, result: note.optional() }),
  z.strictObject({ type: z.literal('profile'), name: title.max(32) }),
  z.strictObject({ type: z.literal('saveProfile'), name: title.max(32), rest: minutes }),
  z.strictObject({
    type: z.literal('select'),
    mode: z.enum(modes).optional(),
    taskId: id.nullable().optional(),
    minutes: minutes.optional(),
    work: z.enum(workModes).optional()
  }),
  z.strictObject({
    type: z.literal('timer'),
    id,
    discardDraft: z.boolean().optional(),
    action: z.enum(['start', 'pause', 'resume', 'finish', 'extend', 'rest', 'reset', 'discard', 'restart']),
    taskId: id.nullable().optional(),
    minutes: minutes.optional()
  }),
  z.strictObject({
    type: z.literal('draft'),
    id,
    field: z.enum(['progress', 'next', 'outcome']),
    before: rawNote,
    value: rawNote,
    resolve: rawNote.optional()
  }),
  z.strictObject({
    type: z.literal('review'),
    id,
    outcome: z.enum(outcomes).optional(),
    next: note.optional(),
    progress: note.optional(),
    takeBreak: z.boolean().optional()
  }),
  z.strictObject({ type: z.literal('remember'), id, app: title }),
  z.strictObject({
    type: z.literal('monitor'),
    action: z.enum(['allow', 'titles', 'stop', 'correct', 'snooze', 'lost', 'return'])
  }),
  z.strictObject({
    type: z.literal('audio'),
    mix: mixSchema.optional(),
    playing: z.boolean().optional(),
    save: z.string().trim().min(1).max(55).optional()
  })
])
export type Command = z.infer<typeof commandSchema>
export type WindowAction = z.infer<typeof windowAction>
export type Notice =
  'backedUp' | 'restored' | 'pauseNote' | 'capture' | 'chime' | 'focus' | 'immersive' | 'closeCapture'
export interface Bridge {
  send: (cmd: Command) => Promise<void>
  read: () => Promise<Snapshot>
  watch: (handler: (s: Snapshot) => void) => () => void
  notice: (handler: (n: Notice) => void) => () => void
}
export function duration(mode: Mode, p: Prefs) {
  return mode === 'Deep Work' ? p.deep : mode === 'Countdown' ? p.countdown : p.work
}
export function defaults(): Data {
  return {
    prefs: {
      dark: true,
      closeToTray: true,
      compactNav: false,
      landscape: true,
      work: 25,
      deep: 90,
      countdown: 15,
      rest: 5,
      longRest: 15,
      cycles: 4,
      sound: true,
      notify: true,
      reminders: true,
      master: 0.65,
      fade: true,
      linkAudio: false,
      pauseKey: 'Ctrl+Alt+Space',
      starterRules: true,
      captureKey: 'Ctrl+Shift+Space',
      barKey: 'Ctrl+Shift+B',
      exclusions: '1Password, KeePass, Bitwarden, Dashlane, LastPass',
      rules: []
    },
    tasks: [],
    blocks: [],
    thoughts: [],
    sessions: [],
    profiles: [],
    presets: [],
    clock: {
      id: 'initial',
      phase: 'ready',
      title: '',
      mode: 'Pomodoro',
      work: 'Digital',
      minutes: 25,
      target: 1500000,
      elapsed: 0,
      start: 0,
      since: 0,
      taskId: null,
      spans: [],
      rest: false,
      cycle: 0,
      recovered: false,
      stats: emptyStats()
    },
    mix: {
      Rain: 0.55,
      Forest: 0,
      Ocean: 0,
      Cafe: 0,
      Fireplace: 0,
      'White Noise': 0,
      'Pink Noise': 0,
      'Brown Noise': 0
    }
  }
}
function solo(track: Track): Mix {
  return Object.fromEntries(tracks.map((t) => [t, t === track ? 0.5 : 0])) as Mix
}
export const starterProfiles: Profile[] = [
  { name: 'Coding', mode: 'Deep Work', minutes: 50, work: 'Digital', rest: 10, mix: solo('Brown Noise') },
  { name: 'Reading', mode: 'Countdown', minutes: 30, work: 'Reading', rest: 5, mix: solo('Forest') },
  { name: 'Writing', mode: 'Pomodoro', minutes: 25, work: 'Digital', rest: 5, mix: solo('Rain') }
]
export function restMinutes(d: Data) {
  const c = d.clock
  if (c.phase === 'finished' && c.mode === 'Pomodoro' && c.cycle === 0 && c.elapsed === c.target)
    return d.prefs.longRest
  return [...starterProfiles, ...d.profiles].find((p) => p.name === c.profile)?.rest ?? d.prefs.rest
}
export const emptyStats = (): Stats => ({ apps: {}, detours: 0, distracted: 0, recoveries: [] })
export const off = (): Detection => ({
  on: false,
  titles: false,
  activity: 'Unknown',
  score: 0,
  reason: 'Detection off',
  app: '',
  level: 'none',
  seconds: 0
})
