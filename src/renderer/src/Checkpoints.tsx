import { useState } from 'react'
import { ArrowLeft, Check, Coffee, CornerUpLeft, Plus, Trash2 } from 'lucide-react'
import { addDays, startOfDay } from 'date-fns'
import { total } from '../../domain/stats'
import { outcomes, restMinutes } from '../../shared/model'
import { useData, useTime, timer, monitor, send, win, isBar, span, time } from './state'
import { DialTicks } from './DialTicks'
import { Icon, Sheet } from './ui'

function SessionSummary({ save, open }: { save: (takeBreak?: boolean) => void; open: () => void }) {
  const data = useData()
  const { clock: c, sessions } = data
  const { ring } = useTime()
  const complete = sessions.find((s) => s.id === c.id)?.completed
  const start = startOfDay(time())
  const today = total(sessions, +start, +addDays(start, 1))
  const duration =
    c.elapsed < 60000
      ? (Math.floor(c.elapsed / 1000) || '<1') + ' sec'
      : c.elapsed < 3600000
        ? Math.floor(c.elapsed / 60000) + ' min'
        : span(c.elapsed)
  const status = (
    <div className="row session-status" role="status">
      {complete && <Check />}
      {complete ? 'Session complete' : 'Session ended'}
    </div>
  )
  const title = (
    <div className="task-name ellipsis" title={c.title}>
      {c.title || 'Open focus'}
    </div>
  )
  const actions = (
    <div className="session-actions">
      <div className="row">
        <button className={complete ? 'primary' : 'soft'} onClick={() => save(true)}>
          <Coffee />
          Take a break · {restMinutes(data)} min
        </button>
        <button className={complete ? 'soft' : 'primary'} onClick={() => save()}>
          Done
        </button>
      </div>
      <button className="plain" onClick={open}>
        <Plus />
        {c.draft ? 'Edit note' : 'Add a note'}
      </button>
    </div>
  )
  if (isBar)
    return (
      <div className="bar-summary">
        {status}
        {title}
        <div>
          {duration} focused · {span(today)} today
        </div>
        {actions}
      </div>
    )
  return (
    <>
      <div className="focus-modes">{status}</div>
      {title}
      <div className={'dial summary-dial' + (complete ? ' complete' : '')}>
        <DialTicks left={ring} />
        <div className="phase">Focused</div>
        <div className="digits">{duration}</div>
        <div className="dial-detail">{span(today)} focused today</div>
      </div>
      {actions}
    </>
  )
}

export function Review() {
  const data = useData()
  const { clock: c, tasks } = data
  const task = tasks.find((t) => t.id === c.taskId)
  const draft = c.draft
  const [editing, setEditing] = useState(!!draft)
  const saved = task?.next ?? ''
  const { outcome, progress = '', next = saved } = draft ?? {}
  const [discard, confirm] = useState(false)
  const [pending, setPending] = useState<{ field: string; value: string }>()
  const conflict =
    draft?.conflict ??
    (draft?.baseNext !== undefined && saved !== draft.baseNext && next.trim() !== saved
      ? { field: 'next' as const, other: saved }
      : undefined)
  const fields = { progress, next, outcome: outcome ?? '' }
  async function edit(field: 'progress' | 'next' | 'outcome', value: string, resolve = false) {
    const before = pending?.field === field ? pending.value : fields[field]
    const change = { field, value }
    setPending(change)
    await send({
      type: 'draft',
      id: c.id,
      field,
      before,
      value,
      resolve: resolve ? conflict?.other : undefined
    })
    setPending((current) => (current === change ? undefined : current))
  }
  async function skip() {
    if (await send({ type: 'timer', id: c.id, action: 'reset', discardDraft: discard })) {
      if (isBar) win('collapse')
    }
  }
  const rest = restMinutes(data)
  async function save(takeBreak = false) {
    if (!conflict && (await send({ type: 'review', id: c.id, takeBreak }))) {
      if (isBar) win('collapse')
    }
  }
  if (!editing && !conflict) return <SessionSummary save={save} open={() => setEditing(true)} />
  return (
    <div className="review stack">
      <div className="row between">
        <button className="plain" disabled={!!conflict} onClick={() => setEditing(false)}>
          <ArrowLeft /> Session summary
        </button>
        {draft && (
          <Icon label="Discard note" onClick={() => confirm(true)}>
            <Trash2 />
          </Icon>
        )}
      </div>
      {discard && (
        <Sheet title="Discard review?" close={() => confirm(false)}>
          <p>Your time will be kept. The note and selected outcome will be discarded.</p>
          <div className="row end">
            <button className="plain" onClick={() => confirm(false)}>
              Cancel
            </button>
            <button className="danger" onClick={skip}>
              Discard review
            </button>
          </div>
        </Sheet>
      )}
      <h2 className="ellipsis">{c.title || 'Open focus'}</h2>
      <div className="row outcomes">
        {outcomes.map((o) => (
          <button
            key={o}
            aria-pressed={o === outcome}
            disabled={!!draft?.conflict}
            onClick={() => edit('outcome', outcome === o ? '' : o)}
          >
            {o}
          </button>
        ))}
      </div>
      <input
        aria-label="Progress"
        placeholder={outcome === 'Blocked' ? 'What got in the way?' : 'What changed?'}
        maxLength={600}
        value={pending?.field === 'progress' ? pending.value : progress}
        readOnly={!!draft?.conflict}
        onChange={(e) => edit('progress', e.target.value)}
      />
      <input
        aria-label="Next step"
        placeholder="Next step"
        maxLength={600}
        value={pending?.field === 'next' ? pending.value : next}
        readOnly={!!draft?.conflict}
        onChange={(e) => edit('next', e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) save()
        }}
      />
      {conflict && (
        <div className="review-conflict" role="alert">
          <p className="wrap">
            {draft?.conflict ? 'Other edit' : 'Saved next step'} · {conflict.other || '(empty)'}
          </p>
          <div className="row">
            <button className="soft" onClick={() => edit(conflict.field, conflict.other, true)}>
              {draft?.conflict ? 'Use other edit' : 'Use saved'}
            </button>
            <button className="plain" onClick={() => edit(conflict.field, fields[conflict.field], true)}>
              Keep draft
            </button>
          </div>
        </div>
      )}
      <div className="row between">
        <button className="plain" disabled={!!conflict} onClick={() => save(true)}>
          <Coffee />
          Break · {rest} min
        </button>
        <button className="primary" disabled={!!conflict} onClick={() => save()}>
          Done
        </button>
      </div>
    </div>
  )
}
export function Recovery() {
  const { clock: c, tasks, detection: v } = useData()
  const task = tasks.find((t) => t.id === c.taskId)
  const manual = v.level === 'recovery'
  const last = c.entries?.at(-1)
  const cue = last?.kind === 'Pause' ? last.text : last?.result
  return (
    <div className="recovery stack">
      <strong>{manual ? 'Back to work' : 'Still on task?'}</strong>
      {v.on && v.app && v.seconds > 0 && (
        <small className="muted ellipsis">
          {v.app} · {v.seconds}s
        </small>
      )}
      {task && v.on && v.app && v.seconds > 0 && (
        <button
          className="plain small"
          title="Save this app for this task and stop detection"
          onClick={() => send({ type: 'remember', id: c.id, app: v.app })}
        >
          Always allow this app for this task
        </button>
      )}
      <span className="wrap recovery-note">{cue || task?.next || c.title || 'Focus session'}</span>
      <div className="row">
        <button className="primary" onClick={() => monitor('return')}>
          <CornerUpLeft />
          Return
        </button>
        {v.on && v.app && v.seconds > 0 ? (
          <button
            className="soft"
            title="For this match until detection stops"
            onClick={() => monitor('correct')}
          >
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
