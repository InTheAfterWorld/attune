import type { Session } from '../shared/model'
export function overlapSpans(s: Session, start: number, end: number) {
  return s.spans.flatMap((r) => {
    const from = Math.max(start, r.start)
    const duration = Math.min(end, r.start + r.duration) - from
    return duration > 0 ? [{ start: from, duration }] : []
  })
}
export function total(sessions: Session[], start: number, end: number) {
  return sessions.flatMap((s) => overlapSpans(s, start, end)).reduce((n, r) => n + r.duration, 0)
}

// Credit progress to the day it was recorded, independently of time spent.
export function recap(sessions: Session[], start: number, end: number) {
  const latest = new Map<string, Session>()
  for (const s of sessions) {
    if (s.end < start || s.end >= end || !(s.outcome || s.progress || s.next || s.entries?.length)) continue
    const key = s.taskId ?? s.id
    if ((latest.get(key)?.end ?? -1) < s.end) latest.set(key, s)
  }
  return [...latest.values()].sort((a, b) => b.end - a.end)
}
