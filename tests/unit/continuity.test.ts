import { describe, it, expect } from 'vitest'
import { defaults, commandSchema, type Command } from '../../src/shared/model'
import { elapsed, settle, tripLeft, resumeLink } from '../../src/domain/clock'
import { classify, ContextEngine } from '../../src/domain/context'
import { recap } from '../../src/domain/stats'
import { Store, update } from '../../src/main/store'

function run() {
  let d = defaults()
  const send = (a: Command, now = 1000) => (d = update(d, commandSchema.parse(a), now))
  const timer = (action: Extract<Command, { type: 'timer' }>['action'], now: number) =>
    send({ type: 'timer', id: d.clock.id, action }, now)
  const trip = (goal: string, now: number) => send({ type: 'trip', id: d.clock.id, goal }, now)
  return { send, timer, trip, data: () => d }
}

describe('one focus timeline', () => {
  it('counts an intentional trip once and freezes both timers across pause and reload', () => {
    const { timer, trip, send, data } = run()
    const {
      clock: { id }
    } = timer('start', 1000)
    const t = trip('Check limits', 61000).clock.trip!
    timer('pause', 91000)
    send({ type: 'bookmark', id, at: 90000, text: 'Next page https://example.org/docs' }, 95000)
    const db = new Store(':memory:')
    try {
      db.save(data(), undefined, 200000)
      const restored = db.load()
      expect(restored.clock.entries?.[0]).toMatchObject({
        kind: 'Pause',
        text: 'Next page https://example.org/docs'
      })
      expect(tripLeft(restored.clock, 500000)).toBe(270)
      const live = update(restored, { type: 'timer', action: 'resume', id }, 500000)
      expect(tripLeft(live.clock, 770000)).toBe(0)
      const extended = update(live, { type: 'extendTrip', id: t.id }, 800000)
      expect(tripLeft(extended.clock, 800000)).toBe(300)
      const ended = update(extended, { type: 'returnTrip', id: t.id, result: 'Up to 10' }, 830000)
      expect(ended.clock.trip).toBeUndefined()
      expect(elapsed(ended.clock, 830000)).toBe(420000)
      const done = update(ended, { type: 'timer', action: 'finish', id }, 830000)
      expect(done.sessions).toHaveLength(1)
      expect(done.sessions[0].entries?.at(-1)).toMatchObject({
        kind: 'Side trip',
        text: 'Check limits',
        result: 'Up to 10',
        duration: 360000
      })
      expect(done.sessions[0].stats.detours).toBe(0)
      expect(done.sessions[0].elapsed).toBe(420000)
    } finally {
      db.close()
    }
  })
  it('rejects invalid, nested and stale trips and closes an open trip at the parent deadline', () => {
    const { timer, trip, data, send } = run()
    expect(() => trip('Before', 1)).toThrow()
    timer('start', 1000)
    expect(() => trip('  ', 1500)).toThrow()
    const first = trip('Source', 2000).clock.trip!
    expect(() => trip('Nested', 2400)).toThrow()
    send({ type: 'returnTrip', id: first.id, result: '' }, 3000)
    trip('Reference', 1491000)
    expect(() => send({ type: 'returnTrip', id: first.id, result: 'stale' }, 1492000)).toThrow()
    expect(settle(data(), 1600000)).toBe(true)
    expect(data().sessions[0].entries?.at(-1)).toMatchObject({ text: 'Reference', duration: 10000 })
    expect(timer('rest', 1600001).clock.entries).toBeUndefined()
    expect(() => trip('Break', 1605000)).toThrow()
  })
  it('records exact side trip duration on manual finish before the deadline', () => {
    const { timer, trip } = run()
    timer('start', 1000)
    const id = trip('Reference', 11000).clock.trip!.id
    expect(id).toBeTruthy()
    const done = timer('finish', 21000)
    expect(done.sessions[0].entries?.[0]).toMatchObject({ duration: 10000 })
  })
  it('only offers a safe web link from an explicit note', () => {
    expect(resumeLink('Read https://example.org/guide')).toBe('https://example.org/guide')
    for (const text of [
      'file://example.org',
      'javascript:alert(1)',
      'https://me:secret@example.org',
      'https://',
      'https://bad\\url'
    ])
      expect(resumeLink(text)).toBeUndefined()
  })
  it('applies a profile without changing preferences, grants or the selected task', () => {
    const { data, send, timer } = run()
    const before = data().prefs
    const d = send({ type: 'profile', name: 'Coding' })
    expect(d.clock).toMatchObject({ mode: 'Deep Work', work: 'Digital', minutes: 50 })
    expect(d.mix['Brown Noise']).toBeGreaterThan(0)
    expect(d.prefs).toEqual(before)
    timer('start', 2000)
    expect(() => send({ type: 'profile', name: 'Reading' })).toThrow()
    timer('finish', 3000)
    expect(timer('rest', 4000).clock.target).toBe(600000)
  })
})

it('uses conservative defaults and only the current task exception; trips suppress reminders', () => {
  const { clock: c, prefs: p } = defaults()
  c.phase = 'running'
  const sample = { app: 'Netflix', title: 'Tutorial', idle: 100 }
  expect(classify(sample, c, p, false).activity).toBe('Passive entertainment')
  expect(classify({ ...sample, app: 'Chrome' }, c, p, false).activity).toBe('Idle')
  expect(classify({ ...sample, app: 'NetflixStudio' }, c, p, false).activity).toBe('Idle')
  p.rules = [{ id: '1', field: 'App', match: 'Netflix', taskId: 'one', kind: 'Relevant' }]
  expect(classify(sample, c, p, false).activity).toBe('Passive entertainment')
  c.taskId = 'one'
  expect(classify(sample, c, p, false).activity).toBe('Active work')
  c.taskId = null
  c.trip = { id: 'trip', goal: 'Tutorial', at: 0, until: 300000 }
  const engine = new ContextEngine()
  engine.start(true)
  for (let i = 1; i < 90; i += 3) engine.observe(sample, i * 1000, c, p)
  expect(engine.view.level).toBe('none')
  expect(c.stats.detours).toBe(0)
  expect(engine.view.activity).toBe('Passive learning')
  delete c.trip
  engine.observe(sample, 92000, c, p)
  expect(engine.view.level).toBe('none')
  p.starterRules = false
  expect(classify(sample, c, p, false).activity).toBe('Idle')
})

it('uses the latest reported progress per task, by end date, and clears notes on deletion', () => {
  const { data, send, timer } = run()
  send({
    type: 'task',
    task: {
      id: 'a',
      title: 'Article',
      completed: null,
      subtasks: [],
      priority: 0,
      estimate: 0,
      due: '',
      next: '',
      criteria: ''
    }
  })
  send({ type: 'select', taskId: 'a' })
  for (const t of [1000, 2000]) {
    const {
      clock: { id }
    } = timer('start', t)
    timer('pause', t + 100)
    send({ type: 'bookmark', id, at: 100, text: 'Proofread' }, t + 200)
    timer('finish', t + 300)
    send(
      {
        type: 'review',
        id,
        outcome: t === 1000 ? 'Blocked' : 'Partial',
        next: 'Appendix',
        progress: 'Drafted'
      },
      t + 400
    )
  }
  expect(recap(data().sessions, 1000, 2400).map((s) => s.outcome)).toEqual(['Partial'])
  expect(recap(data().sessions, 1300, 2300).map((s) => s.outcome)).toEqual(['Blocked'])
  send({ type: 'delete', kind: 'task', id: 'a' }, 3000)
  expect(JSON.stringify(data())).not.toMatch(/Proofread|Appendix|Drafted/)
})

it('keeps a session correction across changes of intention but clears it on revoke', () => {
  const { clock: c, prefs: p } = defaults()
  const engine = new ContextEngine()
  c.phase = 'running'
  const sample = { app: 'Netflix', idle: 80 }
  engine.start(false)
  for (let t = 1; t <= 61; t += 3) engine.observe(sample, t * 1000, c, p)
  expect(engine.view.level).toBe('reminder')
  engine.respond('correct', 62000, c)
  engine.changeIntention()
  engine.observe(sample, 70000, c, p)
  expect(engine.view.reason).toBe('Your correction')
  engine.clear()
  engine.start(false)
  engine.observe(sample, 80000, c, p)
  expect(engine.view.activity).toBe('Passive entertainment')
})

it('never offers more trip time than remains in the parent interval', () => {
  const { timer, trip } = run()
  timer('start', 1000)
  const { clock } = trip('Check citation', 1491000)
  expect(tripLeft(clock, 1491000)).toBe(10)
})

it('loads earlier preferences and keeps user rules and sound levels', () => {
  const db = new Store(':memory:')
  try {
    const d = defaults()
    d.prefs.dark = false
    d.mix.Rain = 0.3
    db.save(d)
    db.db.$client.exec(
      "UPDATE records SET body=json_remove(body,'$.prefs.pauseKey','$.prefs.starterRules','$.profiles') WHERE key='state'"
    )
    expect(db.load()).toEqual(d)
  } finally {
    db.close()
  }
})
