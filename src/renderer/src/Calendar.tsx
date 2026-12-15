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
  const { blocks, clock } = useData()
  const existing = blocks.some((e) => e.id === b.id)
  return (
    <Sheet title={existing ? 'Edit block' : 'New block'} close={close}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const values = new FormData(e.currentTarget)
          const start = parseISO(values.get('date') + 'T' + values.get('time'))
          if (
            await send({
              type: 'block',
              block: { ...b, start: start.getTime(), duration: Number(values.get('duration')) }
            })
          ) {
            move(start)
            close()
          }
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
              disabled={clock.phase !== 'ready'}
              onClick={() => startTask(b.taskId!, block.duration)}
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
function layout(blocks: Block[]) {
  const lanes: number[] = [],
    result = new Map<string, { lane: number; group: { width: number } }>()
  let group = { width: 1 }
  for (const b of [...blocks].sort((a, b) => a.start - b.start)) {
    if (lanes.every((end) => end <= b.start)) {
      lanes.length = 0
      group = { width: 1 }
    }
    const free = lanes.findIndex((end) => end <= b.start)
    const lane = free < 0 ? lanes.length : free
    lanes[lane] = b.start + Math.max(20, b.duration) * 60000
    group.width = Math.max(group.width, lane + 1)
    result.set(b.id, { lane, group })
  }
  return result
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
            <div key={h}>{h === 0 ? '' : format(at(date, h * 60), 'h a')}</div>
          ))}
        </div>
        {days.map((day) => {
          const dayStart = startOfDay(day).getTime(),
            end = addDays(dayStart, 1).getTime()
          const events = blocks.filter((b) => b.start < end && b.start + b.duration * 60000 > dayStart)
          const lanes = layout(events)
          const actual = sessions.flatMap((s) =>
            overlapSpans(s, dayStart, end).map((r) => ({ ...r, title: s.title || s.mode }))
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
                if (block) send({ type: 'block', block: { ...block, start: at(day, position(e)) } })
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
                  aria-label={format(at(day, h * 60), 'EEE d HH:mm')}
                  key={h}
                  onClick={(e) => {
                    const offset = e.detail
                      ? Math.floor(((e.clientY - e.currentTarget.getBoundingClientRect().top) / step) * 4)
                      : 0
                    edit(draft(new Date(at(day, h * 60 + offset * 15))))
                  }}
                />
              ))}
              {events.map((b) => {
                const { group, lane } = lanes.get(b.id)!
                const top = b.start < dayStart ? 0 : minute(new Date(b.start))
                const length =
                  (Math.min(b.start + b.duration * 60000, end) - Math.max(b.start, dayStart)) / 60000
                const title = b.title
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
                    onClick={() => edit({ ...b, title })}
                    title={title + ' · ' + span(b.duration * 60000)}
                  >
                    <span className="ellipsis">{title}</span>
                    {length > 35 && (
                      <small>
                        {format(b.start, 'HH:mm')} – {format(addMinutes(b.start, b.duration), 'HH:mm')}
                      </small>
                    )}
                  </button>
                )
              })}
              {actual.map((b, i) => (
                <button
                  key={i}
                  className="actual"
                  style={{
                    top: (minute(new Date(b.start)) * step) / 60,
                    height: Math.max(5, ((b.duration / 60000) * step) / 60)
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
