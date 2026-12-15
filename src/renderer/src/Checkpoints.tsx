import { useState } from 'react'
import { Coffee, CornerUpLeft, X } from 'lucide-react'
import { outcomes, type Outcome } from '../../shared/model'
import { elapsed } from '../../domain/clock'
import { useData, timer, monitor, send, win, isBar, span } from './state'
import { Icon } from './ui'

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
