import {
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
  ArrowUpRight,
  Route
} from 'lucide-react'
import { StartTrip, SessionNote, TripActions, ProfilePicker } from './Continuity'
import { tripLeft, formatTime } from '../../domain/clock'
import { modes } from '../../shared/model'

import { useData, useUI, useTime, time, timer, send, monitor, win, navigate, primary, choose } from './state'
import { useState } from 'react'
import { Pop, Seg, Icon, Sheet } from './ui'
import { Landscape } from './Landscape'

import { TaskPicker, Duration, WorkPicker, SoundPicker } from './FocusPickers'
import { Review, Recovery } from './Checkpoints'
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
          <button
            className="round extra"
            title={c.rest ? 'Extend break' : 'Extend focus'}
            onClick={() => timer('extend')}
          >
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
  const focus = useTime()
  const trip = c.phase === 'running' ? c.trip : undefined
  const seconds = trip ? tripLeft(c, time()) : focus.seconds
  const display = trip ? formatTime(seconds) : focus.display
  const left = trip
    ? (seconds * 1000) / (Math.min(c.target || trip.until, trip.until) - trip.at)
    : c.target
      ? (seconds * 1000) / c.target
      : (seconds % 60) / 60
  const phase = trip
    ? seconds
      ? 'Side trip'
      : 'Time’s up'
    : c.recovered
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
        {c.trip && !trip ? (
          <small>Side trip · {formatTime(tripLeft(c, time()))}</small>
        ) : trip ? (
          <small>Focus · {focus.display}</small>
        ) : c.mode === 'Pomodoro' && !c.rest ? (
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
              <p>{[v.app, v.reason].filter(Boolean).join(' · ')}</p>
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
                    Use the active app and idle time until pause or finish. App names and times are saved
                    locally, unencrypted. Titles stay in memory. Stop here or on the bar. Clear records in
                    Settings → Data.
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
  const [discardId, confirm] = useState('')
  const { clock: c, detection: v, prefs: p, tasks } = useData()
  const immersive = useUI((s) => s.immersive)
  const ready = c.phase === 'ready'
  const trip = c.phase === 'running' ? c.trip : undefined
  const latest = c.entries?.at(-1)
  const cue =
    (latest?.kind === 'Pause' ? latest.text : latest?.result) || tasks.find((t) => t.id === c.taskId)?.next
  const paused = !c.rest && c.phase === 'paused'
  const prompt = v.level === 'reminder' || v.level === 'recovery'
  return (
    <section className={'focus-screen ' + (immersive ? 'immersive' : '')}>
      {p.landscape && <Landscape />}
      <div className={'focus-content' + (trip || paused ? ' noted' : '')}>
        {c.phase === 'finished' ? (
          <Review key={c.id} />
        ) : (
          <>
            {c.trip ? (
              <div title={c.title} className="parent-task ellipsis">
                {c.title || 'Open focus'}
              </div>
            ) : (
              !immersive &&
              !paused &&
              !prompt && (
                <div className="focus-modes">
                  {ready ? (
                    <Seg options={modes} value={c.mode} change={choose} />
                  ) : cue && !c.rest ? (
                    <span className="ellipsis muted" title={cue}>
                      {cue}
                    </span>
                  ) : (
                    <div className="row small muted">
                      <Timer />
                      {c.mode === 'Stopwatch' && c.target && !c.rest ? 'Countdown' : c.mode}
                    </div>
                  )}
                </div>
              )
            )}
            {c.trip ? (
              <div className="task-name ellipsis" title={c.trip.goal}>
                {c.trip.goal}
              </div>
            ) : (
              <TaskPicker />
            )}
            {prompt ? <RecoveryPanel /> : <Dial />}
            {(paused || trip) && <SessionNote key={trip?.id ?? c.id + c.elapsed} />}
            {trip ? <TripActions trip={trip} /> : <Controls />}
            {c.recovered && discardId === c.id && (
              <Sheet title="Discard session?" close={() => confirm('')}>
                <p>This will delete the recovered timer and its notes. Your task will stay.</p>
                <div className="row end">
                  <button className="plain" onClick={() => confirm('')}>
                    Cancel
                  </button>
                  <button
                    className="danger"
                    onClick={() => send({ type: 'timer', id: discardId, action: 'discard' })}
                  >
                    Discard
                  </button>
                </div>
              </Sheet>
            )}
            {c.recovered && (
              <button className="plain" onClick={() => confirm(c.id)}>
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
          {c.phase === 'running' && !c.rest && !prompt && !trip ? (
            <>
              <StartTrip />
              <button className="plain" onClick={() => monitor('lost')}>
                <Route />
                Off track
              </button>
            </>
          ) : ready && !immersive ? (
            <>
              <WorkPicker />
              <ProfilePicker />
            </>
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
