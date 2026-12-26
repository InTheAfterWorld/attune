import { useState } from 'react'
import {
  Check,
  ChevronDown,
  Clock3,
  CircleDashed,
  Plus,
  Headphones,
  ListTodo,
  Pause,
  SlidersHorizontal,
  ArrowUpRight
} from 'lucide-react'
import { modes, tracks, workModes } from '../../shared/model'

import { useData, send, saveTask, newTask, dateKey, navigate, isBar, choose } from './state'
import { Pop } from './ui'

export function TaskPicker() {
  const { tasks, clock: c } = useData()
  const [query, setQuery] = useState('')
  if (c.phase !== 'ready')
    return (
      <div className="task-name ellipsis">
        {c.rest ? (c.title ? 'Next · ' + c.title : 'Break') : c.title || 'Open focus'}
      </div>
    )
  return (
    <Pop
      className="taskpicker"
      trigger={
        <button className="taskpick">
          <CircleDashed />
          <span className="ellipsis">{c.title || 'Select a task'}</span>
          <ChevronDown size={14} />
        </button>
      }
    >
      {(close) => {
        const pick = async (id: string | null) => {
          await send({ type: 'select', taskId: id })
          setQuery('')
          close()
        }
        const filtered = tasks.filter(
          (t) => !t.completed && t.title.toLowerCase().includes(query.toLowerCase())
        )
        return (
          <>
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const title = query.trim()
                if (!title) return
                const task = newTask(title, dateKey())
                if (await saveTask(task)) pick(task.id)
              }}
            >
              <input
                aria-label="Find or add task"
                autoFocus
                maxLength={200}
                placeholder="Find or add a task"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query.trim() && (
                <button className="menu-item">
                  <Plus />
                  Add “<span className="ellipsis">{query.trim()}</span>”
                </button>
              )}
            </form>
            {filtered.map((t) => (
              <button className="menu-item" key={t.id} onClick={() => pick(t.id)}>
                <ListTodo />
                <span className="ellipsis">{t.title}</span>
                {c.taskId === t.id && <Check />}
              </button>
            ))}
            <button className="menu-item muted" onClick={() => pick(null)}>
              <CircleDashed />
              No task
            </button>
          </>
        )
      }}
    </Pop>
  )
}
export function ModePicker() {
  const { clock: c } = useData()
  return (
    <Pop
      trigger={
        <button className="plain">
          {c.mode}
          <ChevronDown size={14} />
        </button>
      }
    >
      {(close) =>
        modes.map((m) => (
          <button
            key={m}
            className="menu-item"
            onClick={() => {
              choose(m)
              close()
            }}
          >
            {m}
            {m === c.mode && <Check />}
          </button>
        ))
      }
    </Pop>
  )
}

export function Duration({ children }: { children?: React.ReactNode }) {
  const { clock: c } = useData()
  if (c.phase !== 'ready' || c.mode === 'Stopwatch') return <>{children}</>
  return (
    <Pop
      className="duration-pop"
      trigger={
        children ? (
          <button aria-label="Set duration" className="digits-button">
            {children}
          </button>
        ) : (
          <button className="adjust-duration">
            <Clock3 size={14} />
            Adjust duration
          </button>
        )
      }
    >
      {(close) => {
        const select = (minutes: number) => {
          send({ type: 'select', minutes })
          close()
        }
        return (
          <>
            <div className="row">
              {[5, 15, 25, 45, 60].map((n) => (
                <button className="soft" key={n} onClick={() => select(n)}>
                  {n}
                </button>
              ))}
            </div>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault()
                select(Number(new FormData(e.currentTarget).get('minutes')))
              }}
            >
              <input
                aria-label="Minutes"
                name="minutes"
                type="number"
                min="1"
                max="600"
                defaultValue={c.minutes}
                required
              />
              <span className="muted">min</span>
              <button className="primary">Set</button>
            </form>
          </>
        )
      }}
    </Pop>
  )
}
export function WorkPicker() {
  const { clock: c } = useData()
  return (
    <Pop
      trigger={
        <button className="plain">
          <SlidersHorizontal />
          {c.work}
          <ChevronDown size={13} />
        </button>
      }
    >
      {(close) =>
        workModes.map((work) => (
          <button
            className="menu-item"
            key={work}
            onClick={() => {
              send({ type: 'select', work })
              close()
            }}
          >
            {work}
            {work === c.work && <Check />}
          </button>
        ))
      }
    </Pop>
  )
}
export function SoundPicker() {
  const { mix, playing } = useData()
  const active = tracks.filter((t) => mix[t] > 0)
  return (
    <Pop
      align="start"
      trigger={
        <button
          aria-label={playing ? undefined : 'Choose soundscape'}
          className={'plain ' + (playing ? 'accent' : '')}
        >
          <Headphones />
          {playing ? (active.length === 1 ? active[0] : 'Mix') : 'Soundscape'}
          <ChevronDown size={13} />
        </button>
      }
    >
      {(close) => (
        <>
          {tracks.map((t) => (
            <button
              className="menu-item"
              key={t}
              onClick={() => {
                const single = { ...mix }
                for (const key of tracks) single[key] = key === t ? 0.6 : 0
                send({ type: 'audio', mix: single, playing: true })
                close()
              }}
            >
              {t}
              {playing && mix[t] > 0 && <Check />}
            </button>
          ))}
          {playing && (
            <button
              className="menu-item"
              onClick={() => {
                send({ type: 'audio', playing: false })
                close()
              }}
            >
              <Pause />
              Pause audio
            </button>
          )}
          {!isBar && (
            <button
              className="menu-item muted"
              onClick={() => {
                navigate('Soundscape')
                close()
              }}
            >
              Mixer <ArrowUpRight />
            </button>
          )}
        </>
      )}
    </Pop>
  )
}
