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
