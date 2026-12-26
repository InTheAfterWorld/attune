import { create } from 'zustand'
import { useEffect, useState } from 'react'
import type { Bridge, Command, Snapshot, Task, WindowAction, Prefs, Mode } from '../../shared/model'
import { format, isToday, isTomorrow, parseISO } from 'date-fns'
import { remaining, formatTime } from '../../domain/clock'

declare global {
  interface Window {
    attune: Bridge
  }
}
export type Page = 'Focus' | 'Tasks' | 'Calendar' | 'Soundscape' | 'Insights' | 'Settings'
export const isBar = location.hash === '#bar'
export interface PendingEdit {
  text: string
  base: string
  status: 'editing' | 'saving' | 'failed'
}
interface Ui {
  edits: Record<string, PendingEdit>
  failedNote?: { id: string; text: string; base: string }
  data: Snapshot | null
  page: Page
  message: string
  capture: boolean
  immersive: boolean
  taskFilter: string
  scheduleId?: string
}
export const useUI = create<Ui>(() => ({
  edits: {},
  data: null,
  page: 'Focus',
  message: '',
  capture: false,
  immersive: false,
  taskFilter: 'Today'
}))
export const set = useUI.setState
export const state = () => useUI.getState().data!
export function useData() {
  return useUI((s) => s.data!)
}
export const uid = () => crypto.randomUUID()
let toastId = 0
export function toast(message: string) {
  set({ message })
  window.clearTimeout(toastId)
  toastId = window.setTimeout(() => set({ message: '' }), 3400)
}
let origin = Date.now() - performance.now()
export const time = () => origin + performance.now()
function receive(d: Snapshot) {
  if (state() && state().serial > d.serial) return
  origin = d.sampled - performance.now()
  document.documentElement.classList.toggle('light', !d.prefs.dark)
  const failed = useUI.getState().failedNote
  const c = d.clock
  const noteId = c.phase === 'paused' ? c.id + '/' + c.elapsed : c.trip?.id
  set({ data: d, failedNote: failed?.id === noteId ? failed : undefined })
}
export async function send(cmd: Command) {
  try {
    await window.attune.send(cmd)
    return true
  } catch (e) {
    toast(String(e).split('Error: ').pop() || 'Unable to save.')
    return false
  }
}
export const win = (action: WindowAction) => send({ type: 'window', action })
export const prefs = (patch: Partial<Prefs>) => send({ type: 'prefs', patch })
export const timer = (
  action: Extract<Command, { type: 'timer' }>['action'],
  minutes?: number,
  taskId?: string | null
) => send({ type: 'timer', action, id: state().clock.id, minutes, taskId })
export const monitor = (action: Extract<Command, { type: 'monitor' }>['action']) =>
  send({ type: 'monitor', action })
export const navigate = (page: Page) => set({ page })
export const choose = (mode: Mode) => send({ type: 'select', mode })
export function primary() {
  const c = state().clock
  return timer(
    c.phase === 'running'
      ? 'pause'
      : c.phase === 'paused'
        ? 'resume'
        : c.phase === 'finished'
          ? 'reset'
          : 'start'
  )
}
export async function startTask(id: string, minutes?: number) {
  if (await timer('start', minutes, id)) navigate('Focus')
}
export function useTime() {
  const c = useData().clock
  const [, tick] = useState(0)
  useEffect(() => {
    if (c.phase !== 'running') return
    const interval = setInterval(() => tick(remaining(state().clock, time())), 250)
    return () => clearInterval(interval)
  }, [c.phase])
  const seconds = remaining(c, time())
  const ring =
    c.phase === 'finished'
      ? c.target
        ? c.elapsed / c.target
        : 1
      : c.target
        ? (seconds * 1000) / c.target
        : (seconds % 60) / 60
  return { seconds, display: formatTime(seconds), ring }
}
export function connect() {
  const dirty = (s: Ui) => !!s.failedNote || Object.keys(s.edits).length > 0
  useUI.subscribe((s, prev) => {
    if (s.edits === prev.edits && s.failedNote === prev.failedNote) return
    if (dirty(s) !== dirty(prev)) send({ type: 'unsaved', pending: dirty(s) })
  })
  window.attune.watch(receive)
  window.attune.notice((n) => {
    if (n === 'backedUp') toast('Backup saved.')
    if (n === 'restored') {
      set({ edits: {}, taskFilter: 'Today', scheduleId: undefined })
      toast('Data restored. Detection is off.')
    }
    if (n === 'capture' || n === 'closeCapture') set({ capture: n === 'capture' })
    if (n === 'immersive' || n === 'focus') set({ page: 'Focus', immersive: n === 'immersive' })
  })
  window.attune
    .read()
    .then(receive)
    .catch(() => set({ message: 'Unable to connect to Attune.' }))
}
export const dateKey = (date: Date | number = new Date()) => format(date, 'yyyy-MM-dd')
export const dueLabel = (value: string) =>
  !value
    ? ''
    : isToday(parseISO(value))
      ? 'Today'
      : isTomorrow(parseISO(value))
        ? 'Tomorrow'
        : format(parseISO(value), 'MMM d')
export function span(ms: number) {
  if (ms <= 0) return '0m'
  if (ms < 60000) return '<1m'
  const m = Math.floor(ms / 60000)
  return m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '') : m + 'm'
}
export function newTask(title: string, due = ''): Task {
  return {
    id: uid(),
    title,
    due,
    priority: 0,
    next: '',
    criteria: '',
    estimate: 0,
    completed: null,
    subtasks: []
  }
}
export const saveTask = (task: Task) => send({ type: 'task', task })
export const taskName = (id: string | null) => state().tasks.find((t) => t.id === id)?.title
