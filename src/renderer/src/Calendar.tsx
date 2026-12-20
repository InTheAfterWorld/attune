import { useEffect, useRef, useState } from 'react'
import { addDays, startOfWeek, format, startOfDay, isToday, addMinutes, parseISO } from 'date-fns'
import { Plus, Trash2, ChevronLeft, ChevronRight, Play } from 'lucide-react'
import type { Block } from '../../shared/model'
import { dateKey, useData, set, send, uid, state, useUI, taskName, span, startTask, toast } from './state'
import { Icon, Seg, Sheet, TaskSelect } from './ui'
import { overlapSpans } from '../../domain/stats'

const step = 64
const minute = (d: Date) => d.getHours() * 60 + d.getMinutes()
const hours = Array.from({ length: 24 }, (_, i) => i)
function at(day: Date, min: number) {
  return new Date(new Date(day).setHours(0, min, 0, 0)).getTime()
}
function draft(date: Date, id?: string): Block {
  const task = state().tasks.find((t) => t.id === id)
  return {
    id: uid(),
    taskId: id ?? null,
    title: task?.title ?? '',
    start: date.getTime(),
    duration: Math.max(5, Math.min(600, task?.estimate || 30))
  }
}
function Editor({ block, close, move }: { block: Block; close: () => void; move: (d: Date) => void }) {
  const [b, edit] = useState(block)
  const { blocks, clock, tasks } = useData()
  const existing = blocks.some((e) => e.id === b.id)
  async function save(form: HTMLFormElement, focus = false) {
    if (!form.reportValidity()) return
    const values = new FormData(form)
    const local = values.get('date') + 'T' + values.get('time')
    const pattern = "yyyy-MM-dd'T'HH:mm"
    const start = local === format(b.start, pattern) ? new Date(b.start) : parseISO(local)
    if (Number.isNaN(+start) || format(start, pattern) !== local)
      return toast('This local time does not exist. Choose another time.')
    const duration = Number(values.get('duration'))
    if (await send({ type: 'block', block: { ...b, start: +start, duration } })) {
      move(start)
      close()
      if (focus && b.taskId) await startTask(b.taskId, duration)
    }
  }
  return (
    <Sheet title={existing ? 'Edit block' : 'New block'} close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          save(e.currentTarget)
        }}
      >
        <TaskSelect
          id={b.taskId}
          change={(id) => edit({ ...b, taskId: id, title: taskName(id) || b.title })}
        />
        <input
          autoFocus
          required
          maxLength={200}
          aria-label="Block name"
          value={b.title}
          onChange={(e) => edit({ ...b, title: e.target.value })}
          placeholder="Block name"
        />
        <div className="row">
          <input name="date" required aria-label="Date" type="date" defaultValue={dateKey(b.start)} />
          <input
            name="time"
            required
            aria-label="Start time"
            type="time"
            defaultValue={format(b.start, 'HH:mm')}
          />
        </div>
        <label className="row">
          Duration
          <input name="duration" type="number" required min={5} max={600} defaultValue={b.duration} />
          min
        </label>
        <div className="row">
          {existing && (
            <Icon
              label="Delete block"
              onClick={async () => {
                if (await send({ type: 'delete', kind: 'block', id: b.id })) close()
              }}
            >
              <Trash2 />
            </Icon>
          )}
          {existing && b.taskId && (
            <button
              className="plain"
              type="button"
              disabled={clock.phase !== 'ready' || !tasks.some((t) => t.id === b.taskId && !t.completed)}
              onClick={(e) => save(e.currentTarget.form!, true)}
            >
              <Play />
              Focus
            </button>
          )}
          <button className="primary end">Save</button>
        </div>
      </form>
    </Sheet>
  )
}
function layout(events: { block: Block; top: number; length: number }[]) {
  const lanes: number[] = []
  let group = { width: 1 }
  return events
    .sort((a, b) => a.top - b.top)
    .map((event) => {
      if (lanes.every((end) => end <= event.top)) {
        lanes.length = 0
        group = { width: 1 }
      }
      const free = lanes.findIndex((end) => end <= event.top)
      const lane = free < 0 ? lanes.length : free
      lanes[lane] = event.top + Math.max(20, event.length)
      group.width = Math.max(group.width, lane + 1)
      return { ...event, lane, group }
    })
}
export function Calendar() {
  const [view, choose] = useState<'Day' | 'Week'>('Week')
  const [date, move] = useState(new Date())
  const [editor, edit] = useState<Block>()
  const { blocks, sessions } = useData()
  const scroll = useRef<HTMLDivElement>(null)
  const [now, refresh] = useState(new Date())
  useEffect(() => {
    const id = window.setInterval(() => refresh(new Date()), 30000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    const id = useUI.getState().scheduleId
    if (id) {
      edit(draft(atNextHour(date), id))
      set({ scheduleId: undefined })
    }
  }, [])
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = Math.max(0, minute(date) / 60 - 2) * step
  }, [date, view])
  const week = view === 'Week',
    count = week ? 7 : 1
  const start = week ? startOfWeek(date, { weekStartsOn: 1 }) : date
  const days = Array.from({ length: count }, (_, i) => addDays(start, i))
  function atNextHour(day: Date) {
    return new Date(at(day, Math.min(23, day.getHours() + 1) * 60))
  }
  const position = (e: React.DragEvent<HTMLDivElement>) =>
    Math.max(
      0,
      Math.min(1425, Math.floor(((e.clientY - e.currentTarget.getBoundingClientRect().top) / step) * 4) * 15)
    )
  return (
    <div className="calendar">
      <div className="row caltoolbar">
        <h2>{format(date, week ? 'MMMM yyyy' : 'MMM d, yyyy')}</h2>
        <button className="soft" onClick={() => move(new Date())}>
          Today
        </button>
        <Icon label="Previous" onClick={() => move(addDays(date, -count))}>
          <ChevronLeft />
        </Icon>
        <Icon label="Next" onClick={() => move(addDays(date, count))}>
          <ChevronRight />
        </Icon>
        <div className="end">
          <Seg options={['Day', 'Week'] as const} value={view} change={choose} />
        </div>
        <button className="primary" onClick={() => edit(draft(atNextHour(date)))}>
          <Plus />
          Block
        </button>
      </div>
      <div className="dayhead">
        {days.map((day) => (
          <button
            key={+day}
            className={isToday(day) ? 'today' : ''}
            onClick={() => {
              move(day)
              choose('Day')
            }}
          >
            {format(day, 'EEE')} <b>{format(day, 'd')}</b>
          </button>
        ))}
      </div>
      <div className="schedule" ref={scroll}>
        <div className="hours">
          {hours.map((h) => (
            <div key={h}>{h === 0 ? '' : (h % 12 || 12) + (h < 12 ? ' AM' : ' PM')}</div>
          ))}
        </div>
        {days.map((day) => {
          const dayStart = startOfDay(day).getTime(),
            end = addDays(dayStart, 1).getTime()
          // The grid follows local clock labels, even on 23- and 25-hour days.
          function onGrid(start: number, duration: number) {
            const top = start < dayStart ? 0 : minute(new Date(start))
            const bottom = start + duration >= end ? 1440 : minute(new Date(start + duration))
            return { top, length: bottom - top }
          }
          const events = blocks
            .filter((b) => b.start < end && b.start + b.duration * 60000 > dayStart)
            .map((block) => ({ block, ...onGrid(block.start, block.duration * 60000) }))
          const actual = sessions.flatMap((s) =>
            overlapSpans(s, dayStart, end).map((r) => ({
              ...onGrid(r.start, r.duration),
              duration: r.duration,
              title: s.title || s.mode
            }))
          )
          return (
            <div
              key={+day}
              className="day"
              onDragOver={(e) => {
                e.preventDefault()
                e.currentTarget.style.setProperty('--guide', (position(e) * step) / 60 + 'px')
              }}
              onDrop={(e) => {
                e.preventDefault()
                const block = blocks.find((b) => b.id === e.dataTransfer.getData('block'))
                if (block) {
                  const minutes = position(e)
                  const start = at(day, minutes)
                  if (minute(new Date(start)) === minutes) send({ type: 'block', block: { ...block, start } })
                  else toast('This local time does not exist. Choose another time.')
                }
                e.currentTarget.style.removeProperty('--guide')
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node))
                  e.currentTarget.style.removeProperty('--guide')
              }}
            >
              {hours.map((h) => (
                <button
                  className="cell"
                  aria-label={format(day, 'EEE d ') + String(h).padStart(2, '0') + ':00'}
                  disabled={new Date(at(day, h * 60)).getHours() !== h}
                  key={h}
                  onClick={(e) => {
                    const offset = e.detail
                      ? Math.floor(((e.clientY - e.currentTarget.getBoundingClientRect().top) / step) * 4)
                      : 0
                    edit(draft(new Date(at(day, h * 60 + offset * 15))))
                  }}
                />
              ))}
              {layout(events).map(({ block: b, top, length, group, lane }) => {
                const range =
                  format(b.start, 'HH:mm') + ' – ' + format(addMinutes(b.start, b.duration), 'HH:mm')
                return (
                  <button
                    key={b.id}
                    className="event"
                    style={{
                      top: (top * step) / 60,
                      height: Math.max(20, (length * step) / 60 - 2),
                      left: (lane * 93) / group.width + '%',
                      width: 'calc(' + 93 / group.width + '% - 3px)'
                    }}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('block', b.id)
                    }}
                    onClick={() => edit(b)}
                    title={b.title + ' · ' + range + ' · ' + span(b.duration * 60000)}
                  >
                    <span className="ellipsis">{b.title}</span>
                    {length > 35 && <small>{range}</small>}
                  </button>
                )
              })}
              {actual.map((b, i) => (
                <button
                  key={i}
                  className="actual"
                  style={{
                    top: (b.top * step) / 60,
                    height: Math.max(5, (b.length * step) / 60)
                  }}
                  title={b.title + ' · ' + span(b.duration)}
                  aria-label={'Recorded ' + b.title}
                  onClick={() => toast(b.title + ' · ' + span(b.duration))}
                />
              ))}
              {isToday(day) && <div className="now" style={{ top: (minute(now) * step) / 60 }} />}
            </div>
          )
        })}
      </div>
      <div className="calkey row">
        <span>Planned</span>
        <span>Recorded</span>
      </div>
      {editor && <Editor block={editor} close={() => edit(undefined)} move={move} />}
    </div>
  )
}
