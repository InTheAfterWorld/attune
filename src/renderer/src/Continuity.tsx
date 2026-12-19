import { useEffect, useState, useRef } from 'react'
import {
  Bookmark,
  BookOpen,
  CornerUpLeft,
  ExternalLink,
  Pause,
  Plus,
  Signpost,
  Square,
  X
} from 'lucide-react'
import { remaining, resumeLink } from '../../domain/clock'
import { restMinutes, starterProfiles, tracks, type Clock } from '../../shared/model'
import { isBar, send, set, timer, time, useData, useUI } from './state'
import { Icon, Pop } from './ui'

export function ProfilePicker() {
  const data = useData()
  const { clock: c, profiles } = data
  const [edit, editing] = useState(false)
  return (
    <Pop
      className="profile-menu"
      side="top"
      trigger={
        <button className="plain" aria-label="Focus profiles" onClick={() => editing(false)}>
          <BookOpen />
          <span className="ellipsis">{c.profile || 'Profiles'}</span>
        </button>
      }
    >
      {(close) =>
        edit ? (
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              if (
                await send({ type: 'saveProfile', name: String(f.get('name')), rest: Number(f.get('rest')) })
              )
                close()
            }}
          >
            <strong>Save current setup</strong>
            <input
              autoFocus
              aria-label="Profile name"
              name="name"
              placeholder="Profile name"
              maxLength={32}
              required
            />
            <div className="row">
              <label>
                Break{' '}
                <input
                  type="number"
                  name="rest"
                  aria-label="Break minutes"
                  defaultValue={restMinutes(data)}
                  min={1}
                  max={600}
                  required
                />{' '}
                min
              </label>
              <button className="primary end">Save</button>
            </div>
          </form>
        ) : (
          <>
            {[...starterProfiles, ...profiles].map((p) => {
              const sounds = tracks.filter((t) => p.mix[t] > 0)
              return (
                <div className="row" key={p.name}>
                  <button
                    aria-label={p.name + ' profile'}
                    className="menu-item"
                    aria-pressed={c.profile === p.name}
                    onClick={async () => {
                      if (await send({ type: 'profile', name: p.name })) close()
                    }}
                  >
                    <span className="ellipsis">{p.name}</span>
                    <small>
                      {p.mode === 'Stopwatch' ? p.mode : p.minutes + ' min'} · {p.rest} min break ·{' '}
                      {sounds.length === 1 ? sounds[0] : sounds.length ? 'Mix' : 'Silent'}
                    </small>
                  </button>
                  {profiles.includes(p) && (
                    <Icon
                      label={'Delete ' + p.name}
                      onClick={() => send({ type: 'delete', kind: 'profile', id: p.name })}
                    >
                      <X />
                    </Icon>
                  )}
                </div>
              )
            })}
            <button className="menu-item muted" onClick={() => editing(true)}>
              <Plus /> Save current setup
            </button>
          </>
        )
      }
    </Pop>
  )
}

export function StartTrip() {
  const { clock: c } = useData()
  return (
    <Pop
      className="trip-menu"
      side="top"
      trigger={
        <button className="plain">
          <Signpost /> Side trip
        </button>
      }
    >
      {(close) => {
        const short = !!c.target && remaining(c, time()) < 300
        return (
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault()
              const goal = String(new FormData(e.currentTarget).get('goal')).trim()
              if (goal && (await send({ type: 'trip', id: c.id, goal }))) close()
            }}
          >
            <strong>Side trip</strong>
            <input
              autoFocus
              name="goal"
              aria-label="Side trip goal"
              placeholder="What do you need to check?"
              maxLength={200}
              required
              pattern=".*\S.*"
            />
            <div className="row between">
              <small>{short ? 'Until focus ends' : 'Counts as focus time'}</small>
              <button className="primary">{short ? 'Start' : 'Start 5 min'}</button>
            </div>
          </form>
        )
      }}
    </Pop>
  )
}

// Save on blur (including a switch to the other window), or after a short typing pause.
export function SessionNote() {
  const { clock: c, tasks } = useData()
  const trip = c.phase === 'running' ? c.trip : undefined
  const last = c.entries?.findLast((e) => e.kind === 'Pause')
  const saved = trip ? trip.result : last?.at === c.elapsed ? last.text : ''
  const [draft, setDraft] = useState<string>()
  const input = useRef<HTMLTextAreaElement>(null)
  const id = trip?.id ?? c.id + '/' + c.elapsed
  const failed = useUI((s) => (s.failedNote?.id === id ? s.failedNote : undefined))
  const text = draft ?? failed?.text ?? saved ?? ''
  const changed = failed && failed.base !== (saved ?? '')
  const next = tasks.find((t) => t.id === c.taskId)?.next
  const hint = trip ? 'What did you find?' : next || 'Where will you pick up?'
  const link = !trip && saved && resumeLink(saved)
  async function save(value: string) {
    const ok = await send(
      trip
        ? { type: 'tripNote', id: trip.id, result: value }
        : { type: 'bookmark', id: c.id, at: c.elapsed, text: value }
    )
    set({ failedNote: ok ? undefined : { id, text: value, base: saved ?? '' } })
    if (!ok || value === value.trim() || input.current !== document.activeElement)
      setDraft((current) => (current === value ? undefined : current))
  }
  useEffect(() => {
    if (draft === undefined || changed) return
    const timeout = setTimeout(() => save(draft), 450)
    return () => clearTimeout(timeout)
  }, [draft, changed])
  useEffect(() => {
    if (!isBar || trip) return
    return window.attune.notice((n) => {
      if (n === 'pauseNote') input.current?.focus()
    })
  }, [trip])
  return (
    <div className="session-note row">
      <Bookmark />
      <textarea
        rows={1}
        ref={input}
        aria-label={trip ? 'Side trip result' : 'Resume note'}
        autoFocus={isBar && !trip}
        maxLength={600}
        placeholder={hint}
        title={text || hint}
        value={text}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.blur()
          }
        }}
        onBlur={(e) => {
          e.currentTarget.scrollTop = 0
          if (draft !== undefined && !changed) save(draft)
        }}
      />
      {failed && (
        <span className="save-failure" role="alert">
          {changed ? 'Saved note changed: ' + (saved || '(empty)') : 'Not saved'}
          <button className="soft" onClick={() => save(text)}>
            {changed ? 'Keep edit' : 'Retry'}
          </button>
          <button
            className="plain"
            onClick={() => {
              setDraft(undefined)
              set({ failedNote: undefined })
            }}
          >
            Use saved
          </button>
        </span>
      )}
      {link && last && (
        <Icon
          label={'Open ' + new URL(link).hostname}
          onClick={() => send({ type: 'openBookmark', id: c.id, at: last.at })}
        >
          <ExternalLink />
        </Icon>
      )}
    </div>
  )
}

export function TripActions({ trip }: { trip: NonNullable<Clock['trip']> }) {
  const { clock } = useData()
  const limited = !!clock.target && clock.target <= trip.until
  return (
    <div className="row trip-actions">
      <Icon label="Finish session" onClick={() => timer('finish')}>
        <Square size={14} fill="currentColor" />
      </Icon>
      <Icon label="Pause" onClick={() => timer('pause')}>
        <Pause size={15} fill="currentColor" />
      </Icon>
      <button className="primary" onClick={() => send({ type: 'returnTrip', id: trip.id })}>
        <CornerUpLeft />
        Back to task
      </button>
      <button
        className="soft"
        disabled={limited}
        title={limited ? 'Focus ends first' : 'Extend side trip'}
        onClick={() => send({ type: 'extendTrip', id: trip.id })}
      >
        +5 min
      </button>
    </div>
  )
}
