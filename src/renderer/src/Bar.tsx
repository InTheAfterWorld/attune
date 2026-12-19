import {
  ChevronDown,
  ChevronUp,
  NotebookPen,
  PanelTopOpen,
  Pause,
  Play,
  ClipboardCheck,
  Square,
  X,
  ShieldCheck,
  Shield,
  Route,
  ArrowRight
} from 'lucide-react'
import { useState, useEffect } from 'react'
import { useUI, useData, useTime, time, win, primary, send, timer, monitor } from './state'
import { Review, Recovery } from './Checkpoints'
import { formatTime, tripLeft } from '../../domain/clock'
import { StartTrip, SessionNote, TripActions, ProfilePicker } from './Continuity'
import { TaskPicker, Duration, ModePicker, SoundPicker, WorkPicker } from './FocusPickers'
import { Icon } from './ui'

function Capture() {
  const [text, edit] = useState('')
  return (
    <form
      className="capture stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (text.trim() && (await send({ type: 'capture', text }))) win('doneCapture')
      }}
    >
      <div className="row between">
        <h3>Capture a thought</h3>
        <Icon label="Cancel" onClick={() => win('doneCapture')}>
          <X />
        </Icon>
      </div>
      <input
        aria-label="Thought"
        placeholder="Save for later"
        maxLength={600}
        autoFocus
        value={text}
        onChange={(e) => edit(e.target.value)}
      />
      <div className="row between">
        <span className="muted small">Tasks · Parking lot</span>
        <button disabled={!text.trim()} className="primary">
          Save <ArrowRight />
        </button>
      </div>
    </form>
  )
}
export function Bar() {
  const { capture, message } = useUI()
  const { display, seconds } = useTime()
  const { clock: c, detection: v, bar } = useData()
  const [open, toggle] = useState(false)
  useEffect(() => {
    function resize() {
      toggle(window.innerHeight > 120)
    }
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  const running = c.phase === 'running',
    done = c.phase === 'finished',
    ready = c.phase === 'ready'
  const trip = running ? c.trip : undefined
  const left = tripLeft(c, time())
  const paused = c.phase === 'paused' && !c.rest
  const prompt = v.level === 'recovery' || v.level === 'reminder'
  const expanded = open || capture
  const desc = done ? 'Review' : ready ? 'Start' : running ? 'Pause' : 'Resume'
  const label = c.rest
    ? 'Break'
    : c.phase === 'paused'
      ? 'Paused'
      : ready
        ? 'Ready'
        : done
          ? 'Finished'
          : 'Focus'
  return (
    <div className={'bar-body ' + (expanded ? 'expanded ' : '') + (v.level !== 'none' ? 'detour' : '')}>
      <div className="bar-top row">
        <div className="bar-handle drag" title="Drag Attune Bar" aria-label="Drag bar">
          <svg viewBox="0 0 30 30" className="bar-progress">
            <circle cx="15" cy="15" r="12" fill="none" strokeWidth="2.8" />
            <circle
              cx="15"
              cy="15"
              r="12"
              fill="none"
              className="active-ring"
              transform="rotate(-90 15 15)"
              pathLength={100}
              strokeDasharray={
                String(c.target ? (seconds * 100000) / c.target : ((seconds % 60) / 60) * 100) + ' 100'
              }
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <path d="M11 18l3-6m1 6 4-8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </div>

        <button
          title={message || (!expanded ? c.trip?.goal || c.title : undefined)}
          className="bar-title"
          onClick={() => win(expanded ? 'collapse' : 'expand')}
          disabled={capture}
        >
          <span className="ellipsis" role={message && !expanded ? 'alert' : undefined}>
            {message && !expanded
              ? message
              : expanded
                ? 'Attune'
                : trip
                  ? left
                    ? trip.goal
                    : 'Back to task?'
                  : prompt
                    ? 'Back to task'
                    : c.rest
                      ? 'Break'
                      : c.title || c.mode}
          </span>
          <small>
            {trip
              ? expanded
                ? 'Focus · ' + display
                : 'Side trip · ' + formatTime(left)
              : done
                ? formatTime(c.elapsed / 1000)
                : !expanded || prompt || capture
                  ? display
                  : v.on
                    ? v.titles
                      ? 'App + title'
                      : 'App only'
                    : label}
          </small>
        </button>
        {v.on ? (
          <Icon label="Stop detection" className="accent" onClick={() => monitor('stop')}>
            <ShieldCheck />
          </Icon>
        ) : expanded ? (
          <span className="row muted small" title="Detection off">
            <Shield size={14} />
            Off
          </span>
        ) : running && (c.title || c.rest) ? null : (
          <span className="bar-state">{label}</span>
        )}
        {expanded ? (
          <Icon label="Open Attune" onClick={() => win('main')}>
            <PanelTopOpen />
          </Icon>
        ) : (
          <>
            <Icon label={desc} className="barplay" onClick={() => (done ? win('expand') : primary())}>
              {done ? (
                <ClipboardCheck />
              ) : running ? (
                <Pause fill="currentColor" />
              ) : (
                <Play fill="currentColor" />
              )}
            </Icon>
            {!ready && !done && (
              <Icon label={c.rest ? 'Skip break' : 'Finish session'} onClick={() => timer('finish')}>
                <Square fill="currentColor" size={13} />
              </Icon>
            )}
          </>
        )}
        {!capture && (
          <Icon label="Capture" onClick={() => win('capture')}>
            <NotebookPen />
          </Icon>
        )}
        <Icon
          label={expanded ? 'Collapse' : 'Expand'}
          onClick={() => win(capture ? 'doneCapture' : expanded ? 'collapse' : 'expand')}
        >
          {expanded ? <ChevronUp /> : <ChevronDown />}
        </Icon>
        {expanded && !capture && (
          <Icon label="Hide bar" onClick={() => win('close')}>
            <X />
          </Icon>
        )}
      </div>
      {expanded && message && (
        <div className="bar-alert" role="alert">
          {message}
        </div>
      )}
      {expanded && bar && (
        <div className="bar-content">
          {capture ? (
            <Capture />
          ) : done ? (
            <Review key={c.id} />
          ) : trip ? (
            <div className="bar-details trip">
              <div className="task-name ellipsis" title={trip.goal}>
                {trip.goal}
              </div>
              <div className="row">
                <span className="accent">{left ? 'Side trip' : 'Time’s up'}</span>
                <div className="medium-time">{formatTime(left)}</div>
              </div>
              <SessionNote key={trip.id} />
              <TripActions trip={trip} />
              <small className="ellipsis" title={c.title}>
                {c.title || 'Open focus'}
              </small>
            </div>
          ) : prompt ? (
            <Recovery />
          ) : (
            <div className="bar-details">
              {c.trip ? (
                <>
                  <small className="ellipsis">
                    {c.title || 'Open focus'} · Side trip · {formatTime(left)}
                  </small>
                  <div className="task-name ellipsis" title={c.trip.goal}>
                    {c.trip.goal}
                  </div>
                </>
              ) : (
                <TaskPicker />
              )}
              <Duration>
                <div className="medium-time">{display}</div>
              </Duration>
              {paused && <SessionNote key={c.id + c.elapsed} />}
              <div className="row">
                <button className="primary" onClick={primary}>
                  {running ? <Pause /> : <Play />}
                  {desc}
                </button>
                {!ready && (
                  <button className="soft" onClick={() => timer('finish')}>
                    {c.rest ? 'Skip' : 'Finish'}
                  </button>
                )}
                {!ready && c.target > 0 && (
                  <button
                    className="plain"
                    title={c.rest ? 'Extend break' : 'Extend focus'}
                    onClick={() => timer('extend')}
                  >
                    +5 min
                  </button>
                )}
                {ready && (
                  <button className="soft" onClick={() => timer('start', 5)}>
                    5 min
                  </button>
                )}
              </div>
              {!paused && (
                <div className="row between bar-options">
                  {ready ? <ModePicker /> : <SoundPicker />}
                  {ready ? <ProfilePicker /> : running && !c.rest && <StartTrip />}
                  {ready ? (
                    <WorkPicker />
                  ) : running && !c.rest ? (
                    <button className="plain" onClick={() => monitor('lost')}>
                      <Route />
                      Off track
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
