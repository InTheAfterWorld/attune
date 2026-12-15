import { describe, expect, it } from 'vitest'
import { defaults, type Data, type Command } from '../../src/shared/model'
import { control, elapsed, formatTime, remaining, settle } from '../../src/domain/clock'
import { total } from '../../src/domain/stats'

const timer = (
  d: Data,
  action: Extract<Command, { type: 'timer' }>['action'],
  now: number,
  minutes?: number
) => control(d, { type: 'timer', action, id: d.clock.id, minutes }, now)
describe('clock', () => {
  it('settles exactly once at the deadline even after a late tick', () => {
    const d = defaults()
    timer(d, 'start', 1000, 1)
    expect(remaining(d.clock, 60999)).toBe(1)
    expect(settle(d, 70234)).toBe(true)
    expect(settle(d, 80234)).toBe(false)
    expect(d.sessions).toHaveLength(1)
    expect(d.sessions[0]).toMatchObject({ start: 1000, end: 61000, completed: true, elapsed: 60000 })
    expect(d.clock.cycle).toBe(1)
  })
  it('counts only active spans across pauses and calendar boundaries', () => {
    const d = defaults()
    timer(d, 'start', 1000)
    timer(d, 'pause', 6000)
    expect(elapsed(d.clock, 20000)).toBe(5000)
    timer(d, 'resume', 21000)
    timer(d, 'finish', 30000)
    expect(total(d.sessions, 4000, 25000)).toBe(6000)
    expect(total(d.sessions, 0, 40000)).toBe(14000)
    expect(d.clock.cycle).toBe(0)
  })
  it('allows extension while paused and ignores a stale command', () => {
    const d = defaults()
    timer(d, 'start', 2000)
    timer(d, 'pause', 3000)
    timer(d, 'extend', 4000)
    expect(remaining(d.clock, 8000)).toBe(1799)
    const id = d.clock.id
    timer(d, 'resume', 8000)
    timer(d, 'restart', 9000, 5)
    control(d, { type: 'timer', id, action: 'finish' }, 10000)
    expect(d.clock.phase).toBe('running')
    expect(d.sessions[0].elapsed).toBe(2000)
    expect(d.clock.target).toBe(300000)
  })
  it('takes a long break after the last pomodoro without logging break time', () => {
    const d = defaults()
    d.prefs.cycles = 1
    timer(d, 'start', 1000)
    settle(d, 1501000)
    timer(d, 'rest', 1510000)
    expect(remaining(d.clock, 1510000)).toBe(900)
    settle(d, 2410000)
    expect(d.sessions).toHaveLength(1)
    expect(d.clock.phase).toBe('ready')
  })
  it('handles unbounded stopwatches and hour formatting', () => {
    const d = defaults()
    control(d, { type: 'select', mode: 'Stopwatch' }, 1000)
    timer(d, 'start', 2000)
    expect(settle(d, 3603000)).toBe(false)
    expect(formatTime(remaining(d.clock, 3603000))).toBe('01:00:01')
    expect(formatTime(0)).toBe('00:00')
  })
})
