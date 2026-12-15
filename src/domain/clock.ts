import { duration, emptyStats, type Clock, type Command, type Data } from '../shared/model'

export function elapsed(c: Clock, now: number) {
  const t = c.elapsed + (c.phase === 'running' ? Math.max(0, now - c.since) : 0)
  return c.target ? Math.min(t, c.target) : t
}
export function remaining(c: Clock, now: number) {
  const n = elapsed(c, now)
  return c.target ? Math.ceil((c.target - n) / 1000) : Math.floor(n / 1000)
}
export function formatTime(seconds: number) {
  const s = Math.floor(seconds)
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .slice(s >= 3600 ? 0 : 1)
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}
function closeSpan(c: Clock, now: number) {
  if (c.phase !== 'running') return
  const t = elapsed(c, now)
  if (t > c.elapsed) c.spans.push({ start: c.since, duration: t - c.elapsed })
  c.elapsed = t
  c.since = 0
}
export function pause(c: Clock, now: number) {
  if (c.phase !== 'running') return
  closeSpan(c, now)
  c.phase = 'paused'
}
export function ready(data: Data) {
  const c = data.clock
  const task = data.tasks.find((t) => t.id === c.taskId && !t.completed)
  Object.assign(c, {
    id: crypto.randomUUID(),
    taskId: task?.id ?? null,
    title: task?.title ?? '',
    phase: 'ready',
    rest: false,
    elapsed: 0,
    since: 0,
    start: 0,
    target: c.mode === 'Stopwatch' ? 0 : c.minutes * 60000,
    spans: [],
    recovered: false,
    stats: emptyStats()
  })
}
export function finish(data: Data, now: number) {
  const c = data.clock
  if (c.phase !== 'running' && c.phase !== 'paused') return
  closeSpan(c, now)
  if (c.rest) {
    ready(data)
    return
  }
  c.phase = 'finished'
  const completed = c.target > 0 && c.elapsed >= c.target
  if (completed && c.mode === 'Pomodoro') c.cycle = (c.cycle + 1) % data.prefs.cycles
  const { id, taskId, mode, title, minutes, work, spans, start, elapsed, stats } = c
  data.sessions.unshift({
    id,
    taskId,
    mode,
    title,
    minutes: c.target ? c.target / 60000 : minutes,
    work,
    spans,
    start,
    end: now,
    elapsed,
    stats,
    completed
  })
}
export function settle(data: Data, now: number) {
  const c = data.clock
  if (c.phase === 'running' && c.target && elapsed(c, now) >= c.target) {
    finish(data, c.since + c.target - c.elapsed)
    return true
  }
  return false
}
type TimerCommand = Extract<Command, { type: 'timer' | 'select' }>
export function control(d: Data, cmd: TimerCommand, now: number) {
  const c = d.clock
  if (cmd.type === 'select') {
    if (c.phase !== 'ready') throw Error('Finish the current session first.')
    if (cmd.taskId !== undefined) c.taskId = cmd.taskId
    if (cmd.mode) {
      c.mode = cmd.mode
      c.minutes = duration(c.mode, d.prefs)
      c.cycle = 0
    }
    if (cmd.minutes) c.minutes = cmd.minutes
    if (cmd.work) c.work = cmd.work
    ready(d)
    return
  }
  if (c.id !== cmd.id) return
  switch (cmd.action) {
    case 'pause':
      pause(c, now)
      break
    case 'resume':
      if (c.phase === 'paused') {
        c.since = now
        c.phase = 'running'
        c.recovered = false
      }
      break
    case 'finish':
      finish(d, now)
      break
    case 'extend':
      if ((c.phase === 'running' || c.phase === 'paused') && c.target) c.target += 300000
      break
    case 'reset':
      if (c.phase === 'finished') ready(d)
      break
    case 'discard':
      if (c.phase === 'paused') ready(d)
      break
    case 'rest':
    case 'start':
    case 'restart': {
      if (cmd.action === 'restart' && c.phase === 'running' && !c.rest) finish(d, now)
      if (c.phase !== 'ready' && c.phase !== 'finished') throw Error('A session is already in progress.')
      const long = c.phase === 'finished' && c.mode === 'Pomodoro' && c.cycle === 0 && c.elapsed === c.target
      if (cmd.taskId !== undefined) c.taskId = cmd.taskId
      ready(d)
      c.rest = cmd.action === 'rest'
      if (c.rest) c.target = (cmd.minutes ?? (long ? d.prefs.longRest : d.prefs.rest)) * 60000
      else if (cmd.minutes) c.target = cmd.minutes * 60000
      c.since = c.start = now
      c.phase = 'running'
    }
  }
}
