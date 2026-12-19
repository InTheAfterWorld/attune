import { expect, it, describe } from 'vitest'
import { ContextEngine, classify } from '../../src/domain/context'
import { defaults, type Rule } from '../../src/shared/model'

function scenario(kind: Rule['kind'] = 'Unrelated') {
  const { clock: c, prefs: p } = defaults()
  c.phase = 'running'
  c.title = 'Review typography'
  p.rules = [{ field: 'App', id: '1', kind, match: 'Player' }]
  const e = new ContextEngine()
  e.start(false)
  const sample = (t: number, idle = 0, app = 'Player') => e.observe({ app, idle }, t * 1000 + 1000, c, p)
  const run = (n: number, idle = 0, start = 0) => {
    for (let t = start; t <= n; t += 3) sample(t, idle)
  }
  return { c, p, e, sample, run }
}
describe('synthetic activity only', () => {
  it('ignores titles without explicit title consent and prefers title rules', () => {
    const { c, p } = scenario()
    const s = { app: 'Editor', title: 'Typography notes', idle: 80 }
    expect(classify(s, c, p, false).activity).toBe('Idle')
    expect(classify(s, c, p, true).activity).toBe('Passive learning')
    p.rules.push({ field: 'Title', id: '2', match: 'typography', kind: 'Learning' })
    expect(classify({ ...s, app: 'Player' }, c, p, true).activity).toBe('Passive learning')
    expect(classify({ ...s, app: 'Player' }, c, p, false).activity).toBe('Unrelated')
  })
  it('does not attribute excluded, unknown or offline activity to an app', () => {
    const { c, p, e } = scenario()
    for (const app of ['KeePassXC', '1Password', ''])
      e.observe({ app, title: 'Typography', idle: 80 }, 5000, c, p)
    expect(e.view).toMatchObject({ app: '', activity: 'Unknown', level: 'none' })
    expect(classify({ app: 'Notes', idle: 0 }, c, p, false).activity).toBe('Unknown')
    c.work = 'Offline'
    expect(classify({ app: 'Player', idle: 0 }, c, p, false)).toMatchObject({
      on: false,
      activity: 'Offline work'
    })
    e.observe({ app: 'Player', idle: 0 }, 6000, c, p)
    expect(e.view.on).toBe(false)
    expect(c.stats.apps).toEqual({})
  })
  it('fails closed on a rule conflict', () => {
    const { p, c } = scenario()
    p.rules.push({ field: 'App', id: '2', match: 'play', kind: 'Relevant' })
    expect(classify({ app: 'Player', idle: 0 }, c, p, false).activity).toBe('Unknown')
  })
  it('progresses through quiet, hint, reminder, recovery and return', () => {
    const { run, e, c } = scenario()
    run(12)
    expect(e.view.level).toBe('none')
    run(27, 0, 15)
    expect(e.view.level).toBe('hint')
    run(57, 0, 30)
    expect(e.view.level).toBe('reminder')
    run(72, 0, 60)
    expect(e.view.level).toBe('recovery')
    e.respond('return', 80000, c)
    expect(c.stats.recoveries).toEqual([49000])
    expect(c.stats.detours).toBe(1)
    expect(c.stats.apps.Player).toBe(72000)
  })
  it('allows one passive entertainment reminder even without input for ten minutes', () => {
    const { run, e, c } = scenario('Entertainment')
    run(60, 120)
    expect(e.view.level).toBe('reminder')
    run(600, 600, 63)
    expect(e.view.level).toBe('none')
    expect(c.stats.detours).toBe(1)
  })
  it('does not equate stillness or passive learning with distraction', () => {
    for (const kind of ['Learning', 'Unrelated', 'Relevant'] as const) {
      const { run, c } = scenario(kind)
      run(600, 600)
      expect(c.stats.detours).toBe(0)
    }
  })
  it('resets the evidence window after gaps and app changes', () => {
    const { sample, run, e } = scenario()
    run(18)
    sample(34)
    expect(e.view.seconds).toBe(0)
    run(52, 0, 37)
    sample(54, 0, 'Editor')
    sample(56)
    expect(e.view.level).toBe('none')
  })
  it('corrects the current match and forgets it when consent ends', () => {
    const { run, e, c, sample } = scenario()
    run(30)
    e.respond('correct', 31500, c)
    sample(34)
    expect(e.view.reason).toBe('Your correction')
    expect(c.stats.detours).toBe(0)
    e.clear()
    e.start(false)
    sample(35)
    expect(e.view.activity).toBe('Unrelated')
  })
  it('keeps a reminder actionable while Attune is foreground without crediting that time', () => {
    const { run, e, c, p } = scenario()
    run(30)
    e.observe({ app: '', own: true, idle: 0 }, 34000, c, p)
    expect(e.view.level).toBe('reminder')
    e.respond('correct', 35000, c)
    expect(c.stats.detours).toBe(0)
    expect(c.stats.apps.Player).toBe(30000)
    expect(c.stats.distracted).toBe(0)
  })
  it('ignores brief switches and applies cooldown on an observed return', () => {
    const { run, sample, c, p, e } = scenario()
    p.rules.push({ field: 'App', match: 'Editor', kind: 'Relevant', id: '2' })
    run(12)
    sample(15, 0, 'Editor')
    expect(c.stats.distracted).toBe(0)
    run(48, 0, 18)
    sample(51, 0, 'Editor')
    run(90, 0, 54)
    expect(c.stats.detours).toBe(1)
    expect(c.stats.recoveries).toEqual([3000])
    expect(e.view.level).toBe('none')
  })
  it('honors snooze, manual recovery, and pause', () => {
    const { run, c, e, sample } = scenario()
    run(30)
    e.respond('snooze', 31500, c)
    run(315, 0, 33)
    expect(e.view.level).toBe('none')
    e.respond('lost', 317000, c)
    sample(318)
    expect(e.view.level).toBe('recovery')
    c.phase = 'paused'
    sample(321)
    expect(e.view.on).toBe(false)
  })
})

it('separates app rules, task evidence and uncertain reading without storing window titles', () => {
  const { e, c, p } = scenario('Entertainment')
  p.rules.push({ field: 'App', match: 'Editor', kind: 'Relevant', id: '2' })
  const task = {
    id: 'a',
    title: c.title,
    priority: 0,
    due: '',
    completed: null,
    estimate: 10,
    criteria: 'Check contrast',
    next: 'Read reference',
    subtasks: [{ title: 'Compare weights', done: false }]
  }
  for (const [app, title, idle, expected] of [
    ['Editor', 'Main.ts', 1, 'Active work'],
    ['Browser', 'Contrast docs', 2, 'Active work'],
    ['Browser', 'Weights tutorial', 220, 'Passive learning'],
    ['PDF', 'Reference guide', 90, 'Passive learning'],
    ['Player', 'Example', 240, 'Passive entertainment'],
    ['PDF', 'Other guide', 90, 'Idle'],
    ['Browser', 'Something else', 4, 'Unknown']
  ] as const) {
    expect(classify({ app, title, idle }, c, p, true, task).activity).toBe(expected)
  }
  e.start(true)
  for (let i = 0; i < 80; i++) {
    e.observe({ app: i % 2 ? 'Browser' : 'Player', title: 'Private sample', idle: 0 }, 1000 + i * 2500, c, p)
  }
  expect(c.stats.detours).toBe(0)
  expect(JSON.stringify([c.stats, e.view])).not.toContain('Private sample')
  e.clear()
  e.observe({ app: 'Player', idle: 0 }, 220000, c, p)
  expect(e.view.on).toBe(false)
})

it('keeps exact corrections only for this grant without saving a rule', () => {
  const { e, p, c } = scenario()
  e.start(true)
  const observe = (app: string, title: string, time: number) => e.observe({ app, title, idle: 0 }, time, c, p)
  observe('Player A', 'Lecture', 1000)
  e.respond('correct', 1500, c)
  observe('Player B', 'Reading', 2000)
  e.respond('correct', 2500, c)
  e.changeIntention()
  observe('Player A', 'Lecture', 3000)
  expect(e.view.reason).toBe('Your correction')
  observe('Player A', 'Different', 4000)
  expect(e.view.activity).toBe('Unrelated')
  expect(p.rules).toHaveLength(1)
  expect(JSON.stringify({ c, p, view: e.view })).not.toContain('Lecture')
  e.clear()
  e.start(true)
  observe('Player A', 'Lecture', 5000)
  expect(e.view.activity).toBe('Unrelated')
})
