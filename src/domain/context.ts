import { off, type Clock, type Detection, type Prefs, type Task } from '../shared/model'

export interface Signal {
  app: string
  title?: string
  idle: number
  own?: boolean
}
export interface Evidence {
  text: string
  source: 'local OCR' | 'local model' | 'remote model'
  score: number
}
export interface ContextProvider {
  analyze(input: { intention: string; authorizedText: string }, signal: AbortSignal): Promise<Evidence | null>
}

function overlap(title: string, task: string) {
  const words = task.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []
  return words.some(
    (w) =>
      !['from', 'with', 'this', 'that', 'make', 'have', 'work'].includes(w) && title.toLowerCase().includes(w)
  )
}
export function classify(signal: Signal, c: Clock, prefs: Prefs, titles: boolean, task?: Task): Detection {
  const app = signal.app.trim()
  const result: Detection = { ...off(), on: true, titles, reason: 'No matching rule' }
  if (c.work === 'Offline') return { ...off(), activity: 'Offline work' }
  if (
    !app ||
    prefs.exclusions.split(',').some((s) => s.trim() && app.toLowerCase().includes(s.trim().toLowerCase()))
  )
    return { ...result, reason: 'Excluded or unavailable' }
  result.app = app
  const title = titles ? (signal.title ?? '') : ''
  const processName = app.toLowerCase()
  if (prefs.rules.some((r) => r.taskId && r.taskId === c.taskId && r.match.toLowerCase() === processName))
    return { ...result, activity: 'Active work', score: 1, reason: 'Allowed for this task' }
  for (const field of ['Title', 'App'] as const) {
    const matches = prefs.rules.filter(
      (r) =>
        !r.taskId &&
        r.field === field &&
        (field === 'Title' ? title : app).toLowerCase().includes(r.match.toLowerCase())
    )
    if (!matches.length) continue
    const kind = matches[0].kind
    if (matches.some((r) => r.kind !== kind)) return { ...result, reason: 'Conflicting rules' }
    return {
      ...result,
      activity:
        kind === 'Relevant'
          ? 'Active work'
          : kind === 'Learning'
            ? 'Passive learning'
            : kind === 'Entertainment'
              ? 'Passive entertainment'
              : 'Unrelated',
      score: 1,
      reason: field + ' rule · ' + kind
    }
  }
  if (
    title &&
    overlap(
      title,
      [
        c.trip?.goal,
        c.title,
        task?.next,
        task?.criteria,
        ...(task?.subtasks.filter((t) => !t.done).map((t) => t.title) ?? [])
      ].join(' ')
    )
  ) {
    return {
      ...result,
      activity: c.work !== 'Digital' || signal.idle > 15 ? 'Passive learning' : 'Active work',
      score: 0.65,
      reason: 'Title matches task keywords'
    }
  }
  if (prefs.starterRules) {
    if (['netflix', 'disneyplus', 'primevideo'].includes(processName))
      return {
        ...result,
        activity: 'Passive entertainment',
        score: 0.8,
        reason: 'Streaming app · starter rule'
      }
    if (
      c.profile === 'Coding' &&
      ['code', 'devenv', 'idea64', 'pycharm64', 'webstorm64', 'cursor'].includes(processName)
    )
      return { ...result, activity: 'Active work', score: 0.75, reason: 'Editor · Coding profile' }
    if (c.work === 'Reading' && ['acrord32', 'acrobat', 'sumatrapdf', 'kindle'].includes(processName))
      return { ...result, activity: 'Passive learning', score: 0.7, reason: 'Reader · Reading mode' }
    if (c.profile === 'Writing' && ['winword', 'obsidian', 'typora'].includes(processName))
      return { ...result, activity: 'Active work', score: 0.7, reason: 'Editor · Writing profile' }
  }
  if (signal.idle >= 60) return { ...result, activity: 'Idle', score: 1, reason: 'No recent input' }
  if (c.work === 'Study' || c.work === 'Reading')
    return { ...result, activity: 'Neutral', score: 0.4, reason: 'Reading or studying' }
  return result
}

// The idle signal cannot tell whether someone is watching. Only a dedicated
// entertainment rule allows a passive reminder, never repeated escalation.
export class ContextEngine {
  view = off()
  private context = ''
  private last = 0
  private since = 0
  private suppressedUntil = 0
  private corrected = ''
  private recovering = 0
  private manual = false
  private episodeMs = 0
  private key(signal: Signal) {
    return signal.app + '\n' + (this.view.titles ? (signal.title ?? '') : '')
  }
  start(titles: boolean) {
    this.clear()
    this.view = { ...off(), on: true, titles, reason: 'Waiting for activity' }
  }
  clear() {
    this.view = off()
    this.corrected = ''
    this.suppressedUntil = 0
    this.changeIntention()
  }
  changeIntention() {
    if (this.view.on)
      this.view = { ...off(), on: true, titles: this.view.titles, reason: 'Waiting for activity' }
    this.context = ''
    this.last = 0
    this.since = 0
    this.manual = false
    this.recovering = 0
    this.episodeMs = 0
  }
  respond(action: 'correct' | 'snooze' | 'lost' | 'return', now: number, c: Clock) {
    if (action === 'lost') {
      if (!this.recovering) {
        this.recovering = now
        c.stats.detours++
      }
      this.manual = true
      this.view.level = 'recovery'
      return
    }
    this.manual = false
    if (action === 'correct' && this.view.on && this.context) {
      this.corrected = this.context
      Object.assign(this.view, { activity: 'Active work', score: 1, reason: 'Your correction' })
      if (this.recovering) c.stats.detours = Math.max(0, c.stats.detours - 1)
      c.stats.distracted = Math.max(0, c.stats.distracted - this.episodeMs)
    }
    if (action === 'return' && this.recovering) c.stats.recoveries.push(now - this.recovering)
    this.recovering = 0
    this.suppressedUntil = now + (action === 'snooze' ? 300000 : 120000)
    this.view.level = 'none'
    this.since = 0
    this.episodeMs = 0
    this.view.seconds = 0
  }
  observe(s: Signal, now: number, c: Clock, p: Prefs, task?: Task) {
    if (!this.view.on || c.phase !== 'running' || c.rest || c.work === 'Offline') {
      this.clear()
      return
    }
    // Leave a visible prompt actionable while Attune itself is foreground.
    // Exclude this interval from app totals and distraction duration.
    if (s.own && (this.view.level === 'reminder' || this.view.level === 'recovery')) {
      this.last = 0
      this.since = 0
      return
    }
    const v = classify(s, c, p, this.view.titles, task)
    const key = v.app ? this.key(s) : ''
    const delta = now - this.last
    if (key && key === this.corrected)
      Object.assign(v, { activity: 'Active work', score: 1, reason: 'Your correction' })
    if (this.last && delta > 0 && delta <= 7000 && this.view.app && v.app === this.view.app) {
      const name = v.app
      Object.defineProperty(c.stats.apps, name, {
        value: (Object.hasOwn(c.stats.apps, name) ? c.stats.apps[name] : 0) + delta,
        enumerable: true,
        configurable: true
      })
    }
    if (this.context !== key || delta > 7000 || v.activity !== this.view.activity) {
      this.since = 0
      this.episodeMs = 0
    }
    this.context = key
    this.last = now
    if (this.manual) {
      this.view = { ...v, level: 'recovery' }
      return
    }
    if (this.recovering && ['Active work', 'Passive learning'].includes(v.activity)) {
      c.stats.recoveries.push(now - this.recovering)
      this.recovering = 0
      this.suppressedUntil = now + 120000
    }
    const passive = v.activity === 'Passive entertainment'
    const eligible = passive || (v.activity === 'Unrelated' && s.idle < 15)
    if (c.trip || !eligible || !p.reminders || now < this.suppressedUntil) {
      this.since = 0
      this.episodeMs = 0
    } else {
      this.since ||= now
      v.seconds = Math.floor((now - this.since) / 1000)
      if (v.seconds >= (passive ? 30 : 15)) v.level = 'hint'
      if (v.seconds >= (passive ? 60 : 30)) {
        v.level = passive && v.seconds > 120 ? 'none' : 'reminder'
        if (!this.recovering) {
          c.stats.detours++
          this.recovering = now
        }
        // Count only sustained evidence, including the initial quiet period.
        const duration = now - this.since
        c.stats.distracted += duration - this.episodeMs
        this.episodeMs = duration
      }
      if (!passive && v.seconds >= 60) v.level = 'recovery'
    }
    this.view = v
  }
}
