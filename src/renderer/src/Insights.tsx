import { useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronDown, Clock3 } from 'lucide-react'
import { addDays, format, startOfWeek, startOfDay, isSameDay } from 'date-fns'
import { span, useData } from './state'
import { Icon, Seg } from './ui'
import { total, overlapSpans } from '../../domain/stats'

export function Insights() {
  const { sessions, tasks } = useData()
  const [day, select] = useState(new Date()),
    [view, mode] = useState<'Day' | 'Week'>('Week')
  const week = view === 'Week',
    count = week ? 7 : 1
  const start = +(week ? startOfWeek(day, { weekStartsOn: 1 }) : startOfDay(day)),
    end = +addDays(start, count)
  const time = total(sessions, start, end)
  const records = sessions.filter(
    (s) => (s.start >= start && s.start < end) || overlapSpans(s, start, end).length
  )
  const attributed = records.filter((s) => s.start >= start && s.start < end)
  const days = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(day, { weekStartsOn: 1 }), i))
  const heights = days.map((d) => total(sessions, +d, +addDays(d, 1)))
  const peak = Math.max(60000, ...heights)
  const recoveries = attributed.flatMap((s) => s.stats.recoveries)
  const apps = new Map<string, number>()
  for (const r of attributed)
    for (const [name, ms] of Object.entries(r.stats.apps)) apps.set(name, (apps.get(name) || 0) + ms)
  const timelineDays = week ? days : [new Date(start)]
  const points = timelineDays.map((d) =>
    sessions.flatMap((s) =>
      overlapSpans(s, +d, +addDays(d, 1)).map((p) => ({ ...p, title: s.title || s.mode }))
    )
  )
  const items = [
    ['Focus time', span(time)],
    ['Tasks completed', tasks.filter((t) => t.completed && t.completed >= start && t.completed < end).length],
    [
      'Detours',
      attributed.some((r) => r.stats.detours) || apps.size
        ? attributed.reduce((n, r) => n + r.stats.detours, 0)
        : '—'
    ],
    ['Avg. recovery', recoveries.length ? span(recoveries.reduce((a, b) => a + b) / recoveries.length) : '—']
  ]
  return (
    <div className="insights page-scroll">
      <div className="measure">
        <div className="row period">
          <h2>
            {week
              ? format(start, 'MMM d') + ' – ' + format(end - 1, 'MMM d, yyyy')
              : format(day, 'MMMM d, yyyy')}
          </h2>
          <Icon label="Previous" onClick={() => select(addDays(day, -count))}>
            <ChevronLeft />
          </Icon>
          <Icon label="Next" onClick={() => select(addDays(day, count))}>
            <ChevronRight />
          </Icon>
          <button className="plain" onClick={() => select(new Date())}>
            Today
          </button>
          <div className="end">
            <Seg options={['Day', 'Week'] as const} value={view} change={mode} />
          </div>
        </div>
        <section className="metrics">
          {items.map(([name, n]) => (
            <div key={name}>
              <small>{name}</small>
              <strong>{n}</strong>
            </div>
          ))}
        </section>
        {time > 0 && (
          <div className={week ? 'charts' : 'charts day-chart'}>
            {week && (
              <section>
                <h3>Daily focus</h3>
                <div className="histogram">
                  {days.map((d, i) => (
                    <button
                      className={isSameDay(day, d) ? 'active' : ''}
                      key={+d}
                      title={span(heights[i])}
                      onClick={() => {
                        select(d)
                        mode('Day')
                      }}
                    >
                      {heights[i] > 0 && <small>{span(heights[i])}</small>}
                      <i style={{ height: Math.max(2, (heights[i] / peak) * 98) }} />
                      {format(d, 'EEE')}
                    </button>
                  ))}
                </div>
              </section>
            )}
            <section>
              <h3>Timeline</h3>
              <div className="timeline">
                {timelineDays.map((d, i) => (
                  <div className="time-row row" key={+d}>
                    <small>{format(d, 'EEE')}</small>
                    <div className="line">
                      {points[i].map((p, n) => (
                        <i
                          key={n}
                          title={p.title + ' · ' + format(p.start, 'HH:mm') + ' · ' + span(p.duration)}
                          style={{
                            left: ((p.start - +d) / (+addDays(d, 1) - +d)) * 100 + '%',
                            width: (p.duration / (+addDays(d, 1) - +d)) * 100 + '%'
                          }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
                <div className="row between labels">
                  {['0', '6', '12', '18', '24'].map((t) => (
                    <small key={t}>{t}</small>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}
        <h3>Sessions</h3>
        {records.length === 0 && (
          <div className="blank">
            <Clock3 />
            No sessions recorded
          </div>
        )}
        {records.map((s) => (
          <details key={s.id} className="session">
            <summary className="row">
              <small>{format(s.start, 'MMM d · HH:mm')}</small>
              <span className="grow ellipsis">{s.title || s.mode}</span>
              <small>{s.outcome}</small>
              <span title={'Session · ' + span(s.elapsed)}>{span(total([s], start, end))}</span>
              <ChevronDown />
            </summary>
            <div>
              {s.mode} · {s.work} · {format(s.start, 'HH:mm')} – {format(s.end, 'HH:mm')}
              {s.next && <p className="wrap">Next step · {s.next}</p>}
              {s.stats.detours > 0 && (
                <p>
                  {s.stats.detours} {s.stats.detours === 1 ? 'detour' : 'detours'}
                </p>
              )}
            </div>
          </details>
        ))}
        {records.length > 0 && <h3 className="app-heading">App usage</h3>}
        {records.length > 0 && !apps.size && <p className="muted">No app activity recorded</p>}
        {Array.from(apps)
          .sort((a, b) => b[1] - a[1])
          .map(([app, t]) => (
            <div className="row app-row" key={app}>
              <span className="ellipsis">{app}</span>
              <div>
                <i style={{ width: Math.min(100, (t / Math.max(1, time)) * 100) + '%' }} />
              </div>
              <span>{span(t)}</span>
            </div>
          ))}
      </div>
    </div>
  )
}
