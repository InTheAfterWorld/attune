import { useState } from 'react'
import {
  Check,
  ChevronDown,
  CircleDashed,
  Coffee,
  CornerUpLeft,
  Plus,
  Headphones,
  ListTodo,
  Minimize2,
  NotebookPen,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Timer,
  X,
  ArrowUpRight,
  Route
} from 'lucide-react'
import { modes, outcomes, tracks, workModes, type Outcome } from '../../shared/model'
import { elapsed } from '../../domain/clock'
import {
  useData,
  useUI,
  useTime,
  timer,
  monitor,
  send,
  saveTask,
  newTask,
  dateKey,
  win,
  navigate,
  isBar,
  primary,
  choose,
  span
} from './state'
import { Pop, Seg, Icon } from './ui'
import { Landscape } from './Landscape'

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

export function Duration({ children }: { children: React.ReactNode }) {
  const { clock: c } = useData()
  if (c.phase !== 'ready' || c.mode === 'Stopwatch') return <>{children}</>
  return (
    <Pop
      className="duration-pop"
      trigger={
        <button aria-label="Set duration" className="digits-button">
          {children}
        </button>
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
export function Controls() {
  const { clock: c } = useData()
  const ready = c.phase === 'ready',
    running = c.phase === 'running'
  return (
    <div className="controls row">
      {!ready && (
        <Icon
          label={c.rest ? 'Skip break' : 'Finish session'}
          className="round"
          onClick={() => timer('finish')}
        >
          <Square size={16} fill="currentColor" />
        </Icon>
      )}
      <button className="primary start" onClick={primary}>
        {running ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
        {ready ? 'Start focus' : running ? 'Pause' : 'Resume'}
      </button>
      {!ready &&
        (c.target ? (
          <button className="round extra" onClick={() => timer('extend')}>
            +5 min
          </button>
        ) : (
          <Icon label="Capture a thought" className="round" onClick={() => win('capture')}>
            <NotebookPen />
          </Icon>
        ))}
    </div>
  )
}

function Dial() {
  const { clock: c, prefs } = useData()
  const { display, seconds } = useTime()
  const left = c.target ? (seconds * 1000) / c.target : (seconds % 60) / 60
  const phase = c.recovered
    ? 'Recovered'
    : c.rest
      ? 'Break'
      : c.phase === 'paused'
        ? 'Paused'
        : c.phase === 'ready'
          ? 'Focus'
          : 'Focusing'
  return (
    <div className={'dial ' + (c.phase === 'paused' ? 'paused' : '')}>
      <svg className="ticks" viewBox="0 0 400 400" role="presentation">
        {Array.from({ length: 120 }, (_, i) => (
          <line
            key={i}
            transform={'rotate(' + i * 3 + ' 200 200)'}
            x1="200"
            x2="200"
            y1="9"
            y2={i % 10 === 0 ? 29 : i % 5 === 0 ? 24 : 19}
            strokeWidth={i % 5 === 0 ? 2.1 : 1.5}
            className={(i / 120 < left ? 'live ' : '') + (i % 5 === 0 ? 'major' : '')}
          />
        ))}
        <g transform={'rotate(' + left * 360 + ' 200 200)'}>
          <circle cx="200" cy="9" r="8" className="head-bg" />
          <circle cx="200" cy="9" r="5.4" className="head-dot" />
        </g>
      </svg>
      <div className="phase" aria-live="polite">
        {phase}
      </div>
      <Duration>
        <span
          title={c.phase === 'ready' && c.target ? 'Set duration' : undefined}
          className={'digits ' + (display.length > 5 ? 'long' : '')}
        >
          {display}
        </span>
      </Duration>
      <div className="dial-detail">
        {c.mode === 'Pomodoro' && !c.rest ? (
          <div className="cycles" aria-label={'Interval ' + (c.cycle + 1) + ' of ' + prefs.cycles}>
            {Array.from({ length: prefs.cycles }, (_, i) => (
              <i key={i} className={i <= c.cycle ? 'filled' : ''} />
            ))}
          </div>
        ) : c.phase === 'ready' && c.target ? (
          <button
            className="plain"
            onClick={() => document.querySelector<HTMLButtonElement>('.digits-button')?.click()}
          >
            <SlidersHorizontal />
            Duration
          </button>
        ) : null}
      </div>
    </div>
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
export function Detection() {
  const { detection: v, clock: c, available } = useData()
  const can = c.phase === 'running' && !c.rest && c.work !== 'Offline'
  return (
    <Pop
      align="end"
      className="detect-pop"
      trigger={
        <button className={'plain ' + (v.on ? 'accent' : '')}>
          {v.on ? <ShieldCheck /> : <Shield />}
          {v.on
            ? v.titles
              ? 'App + title'
              : 'App only'
            : c.work === 'Offline'
              ? 'Offline'
              : 'Detection off'}
        </button>
      }
    >
      {(close) => (
        <>
          {v.on ? (
            <>
              <strong>{v.activity}</strong>
              <p>
                {v.app} · {v.reason} {v.score > 0 && '· ' + Math.round(v.score * 100) + '%'}
              </p>
              <button
                className="soft"
                onClick={() => {
                  monitor('stop')
                  close()
                }}
              >
                Stop detection
              </button>
            </>
          ) : (
            <>
              <strong>Focus detection</strong>
              {!available ? (
                <p>Available on Windows 11.</p>
              ) : !can ? (
                <p>Start a digital focus session to enable detection.</p>
              ) : (
                <>
                  <p>
                    Use the foreground app and idle time until pause or finish. App names and usage times stay
                    on this device. Optional window titles are processed in memory.
                  </p>
                  <button
                    className="menu-item"
                    onClick={() => {
                      monitor('allow')
                      close()
                    }}
                  >
                    Allow app only
                  </button>
                  <button
                    className="menu-item"
                    onClick={() => {
                      monitor('titles')
                      close()
                    }}
                  >
                    Allow app and title
                  </button>
                </>
              )}
              {!useUI.getState().immersive && (
                <button
                  className="menu-item muted"
                  onClick={() => {
                    navigate('Settings')
                    close()
                  }}
                >
                  Settings <ArrowUpRight />
                </button>
              )}
            </>
          )}
        </>
      )}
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
export function Recovery() {
  const { clock: c, tasks, detection: v } = useData()
  const task = tasks.find((t) => t.id === c.taskId)
  const manual = v.level === 'recovery'
  return (
    <div className="recovery stack">
      <strong>{manual ? 'Back to work' : 'Still on task?'}</strong>
      {v.on && v.app && v.seconds > 0 && (
        <small className="muted ellipsis">
          {v.app} · {v.seconds}s
        </small>
      )}
      <span className="wrap recovery-note">{task?.next || c.title || 'Focus session'}</span>
      <div className="row">
        <button className="primary" onClick={() => monitor('return')}>
          <CornerUpLeft />
          Return
        </button>
        {v.on && v.app && v.seconds > 0 ? (
          <button className="soft" onClick={() => monitor('correct')}>
            Relevant
          </button>
        ) : (
          <button
            className="soft"
            onClick={async () => {
              if (await monitor('return')) await timer('restart', 5)
            }}
          >
            Restart 5m
          </button>
        )}
        <button className="plain" onClick={() => monitor('snooze')}>
          {v.on ? 'Snooze 5m' : 'Dismiss'}
        </button>
      </div>
    </div>
  )
}
export function Review() {
  const { clock: c, sessions, tasks, prefs: p } = useData()
  const task = tasks.find((t) => t.id === c.taskId)
  const [outcome, chooseOutcome] = useState<Outcome>()
  const [next, setNext] = useState(task?.next ?? '')
  const rest = c.mode === 'Pomodoro' && c.cycle === 0 && c.elapsed === c.target ? p.longRest : p.rest
  async function save(takeBreak = false) {
    if (await send({ type: 'review', id: c.id, outcome, next })) {
      if (takeBreak) await timer('rest', rest)
      if (isBar) win('collapse')
    }
  }
  return (
    <div className="review stack">
      <div className="row between">
        <span className="muted">
          {sessions.find((s) => s.id === c.id)?.completed ? 'Session complete' : 'Session ended'} ·{' '}
          {span(elapsed(c, Date.now()))}
        </span>
        <Icon
          label="Skip"
          onClick={() => {
            timer('reset')
            if (isBar) win('collapse')
          }}
        >
          <X />
        </Icon>
      </div>
      <h2 className="ellipsis">{c.title || 'Open focus'}</h2>
      <div className="row outcomes">
        {outcomes.map((o) => (
          <button
            key={o}
            aria-pressed={o === outcome}
            onClick={() => chooseOutcome(outcome === o ? undefined : o)}
          >
            {o}
          </button>
        ))}
      </div>
      <input
        aria-label="Next step"
        placeholder="Next step"
        maxLength={600}
        value={next}
        onChange={(e) => setNext(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') save()
        }}
      />
      <div className="row between">
        <button className="plain" onClick={() => save(true)}>
          <Coffee />
          Break · {rest} min
        </button>
        <button className="primary" onClick={() => save()}>
          Done
        </button>
      </div>
    </div>
  )
}
function RecoveryPanel() {
  const { display } = useTime()
  return (
    <div className="recovery-panel">
      <span className="medium-time">{display}</span>
      <Recovery />
    </div>
  )
}
export function Focus() {
  const { clock: c, detection: v, prefs: p } = useData()
  const immersive = useUI((s) => s.immersive)
  const ready = c.phase === 'ready'
  const prompt = v.level === 'reminder' || v.level === 'recovery'
  return (
    <section className={'focus-screen ' + (immersive ? 'immersive' : '')}>
      {p.landscape && <Landscape />}
      <div className="focus-content">
        {c.phase === 'finished' ? (
          <Review key={c.id} />
        ) : (
          <>
            {!immersive && (
              <div className="focus-modes">
                {ready ? (
                  <Seg options={modes} value={c.mode} change={choose} />
                ) : (
                  <div className="row small muted">
                    <Timer />
                    {c.mode === 'Stopwatch' && c.target && !c.rest ? 'Countdown' : c.mode}
                  </div>
                )}
              </div>
            )}
            <TaskPicker />
            {prompt ? <RecoveryPanel /> : <Dial />}
            <Controls />
            {c.recovered && (
              <button className="plain" onClick={() => timer('discard')}>
                <RotateCcw />
                Discard session
              </button>
            )}
          </>
        )}
      </div>
      <footer className="focus-footer row between">
        <div className="row">
          {!immersive && <SoundPicker />}
          {c.phase === 'running' && !c.rest && !prompt ? (
            <button className="plain" onClick={() => monitor('lost')}>
              <Route />
              Off track
            </button>
          ) : ready && !immersive ? (
            <WorkPicker />
          ) : null}
        </div>
        <div className="row">
          {!immersive && (
            <button className="plain" onClick={() => win('capture')}>
              <NotebookPen />
              Capture
            </button>
          )}
          <Detection />
          {immersive && (
            <Icon label="Exit full screen" onClick={() => win('fullscreen')}>
              <Minimize2 />
            </Icon>
          )}
        </div>
      </footer>
    </section>
  )
}
