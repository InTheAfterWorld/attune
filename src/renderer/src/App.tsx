import { useEffect, useState } from 'react'
import {
  CircleDotDashed,
  PanelLeft,
  CalendarDays,
  AudioLines,
  ChartNoAxesColumn,
  Settings2,
  Minus,
  Square,
  X,
  Maximize,
  PanelTop,
  SquareCheckBig,
  NotebookPen,
  Play,
  Pause,
  ChevronRight
} from 'lucide-react'
import { Tooltip } from 'radix-ui'
import { motion, MotionConfig } from 'motion/react'
import { useUI, navigate, win, useData, isBar, primary, useTime, state, set, type Page } from './state'
import { Icon } from './ui'
import { Bar } from './Bar'
import { Focus } from './Focus'
import { Tasks } from './Tasks'
import { Calendar } from './Calendar'
import { Soundscape } from './Soundscape'
import { Insights } from './Insights'
import { Settings } from './Settings'
import { AudioHost } from './AudioHost'
import { prefs } from './state'

const pages = { Focus, Tasks, Calendar, Soundscape, Insights, Settings }
const icons = {
  Focus: CircleDotDashed,
  Tasks: SquareCheckBig,
  Calendar: CalendarDays,
  Soundscape: AudioLines,
  Insights: ChartNoAxesColumn,
  Settings: Settings2
}
const names = Object.keys(pages) as Page[]
export function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="mark" aria-hidden>
      <path
        d="M2 19L5 12M8 23L15 7M14 26L23 5M23 22L30 7"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  )
}
function Mini() {
  const { display } = useTime()
  const c = useData().clock
  return (
    <div className="mini row">
      <button onClick={() => navigate('Focus')}>
        <span className="ellipsis">{c.title || c.mode}</span>
        {display}
      </button>
      <Icon label={c.phase === 'paused' ? 'Resume' : 'Pause'} onClick={primary}>
        {c.phase === 'paused' ? <Play /> : <Pause />}
      </Icon>
    </div>
  )
}
function Desktop() {
  const { page, immersive, message } = useUI()
  const { clock: c, prefs: p, bar, playing, errors, thoughts } = useData()
  const View = pages[page]
  const [dismissed, hide] = useState('')
  const error = errors.join(' ')
  const summary =
    errors.length > 1 && errors.every((e) => e.startsWith('Shortcut'))
      ? 'Shortcuts unavailable · See Settings'
      : error
  const alerts = (
    <div className="alerts">
      {message && (
        <span className="wrap" role="alert">
          {message}
        </span>
      )}
      {error && dismissed !== error && (
        <button className="error" title={error} onClick={() => hide(error)}>
          <span className="ellipsis">{summary}</span>
          <X />
        </button>
      )}
      {c.phase === 'finished' && page !== 'Focus' && (
        <button className="review-link" aria-label="Session ended · Summary" onClick={() => navigate('Focus')}>
          <span>Session ended · </span>Summary <ChevronRight />
        </button>
      )}
    </div>
  )
  return (
    <div className={'desktop ' + (p.compactNav ? 'mini-nav ' : '') + (immersive ? 'full' : '')}>
      {!immersive && (
        <>
          <aside>
            <div className="brand drag">
              <Mark />
              <b>Attune</b>
            </div>
            <nav>
              {names.map((name, i) => {
                const Glyph = icons[name]
                return (
                  <button
                    aria-label={name}
                    key={name}
                    title={name + ' · Ctrl+' + (i + 1)}
                    className={'nav-item ' + (page === name ? 'selected' : '')}
                    onClick={() => navigate(name)}
                  >
                    <Glyph />
                    <span>{name}</span>
                    {name === 'Soundscape' && playing && <i className="eq">ıılı</i>}
                    {name === 'Tasks' && thoughts.length > 0 && (
                      <span className="thought-count">{thoughts.length}</span>
                    )}
                  </button>
                )
              })}
            </nav>
            {page !== 'Focus' && ['paused', 'running'].includes(c.phase) && <Mini />}
          </aside>
          <header className="drag row">
            <Icon label="Toggle sidebar" onClick={() => prefs({ compactNav: !p.compactNav })}>
              <PanelLeft />
            </Icon>
            <span className="divider" />
            <h1>{page}</h1>
            {alerts}
            <div className="row end actions">
              {page !== 'Focus' && (
                <Icon label="Capture a thought" onClick={() => win('capture')}>
                  <NotebookPen />
                </Icon>
              )}
              <Icon
                label={bar ? 'Hide Attune Bar' : 'Show Attune Bar'}
                className={bar ? 'accent' : ''}
                onClick={() => win('bar')}
              >
                <PanelTop />
              </Icon>
              {page === 'Focus' && (
                <Icon label="Immersive focus" onClick={() => win('fullscreen')}>
                  <Maximize />
                </Icon>
              )}
            </div>
            <div className="chrome row">
              <button aria-label="Minimize" onClick={() => win('min')}>
                <Minus />
              </button>
              <button aria-label="Maximize" onClick={() => win('max')}>
                <Square />
              </button>
              <button aria-label="Close window" onClick={() => win('close')}>
                <X />
              </button>
            </div>
          </header>
        </>
      )}
      <main>
        {immersive && alerts}
        <motion.div
          className="view"
          key={page}
          initial={{ opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
        >
          <View />
        </motion.div>
      </main>
      <AudioHost />
    </div>
  )
}
export function App() {
  const { data } = useUI()
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (!state() || e.defaultPrevented || e.repeat || e.isComposing) return
      if (e.key === 'Escape' && !document.querySelector('[data-state="open"][role=dialog]')) {
        if (isBar) win(useUI.getState().capture ? 'doneCapture' : 'collapse')
        else if (useUI.getState().immersive) win('fullscreen')
      }
      if (
        (e.target as Element).closest('input,textarea,select,[contenteditable=true],[role=dialog]') ||
        document.querySelector('[role=dialog]')
      )
        return
      if (e.ctrlKey || e.metaKey) {
        if (useUI.getState().immersive && e.key !== 'k') return
        if (e.key === 'n' && !isBar) {
          set({
            page: 'Tasks',
            taskFilter: useUI.getState().taskFilter === 'Parking lot' ? 'Today' : useUI.getState().taskFilter
          })
          requestAnimationFrame(() => document.querySelector<HTMLInputElement>('#new-task')?.focus())
        }
        if (e.key === ',' && !isBar) navigate('Settings')
        if (names[+e.key - 1] && !isBar && !useUI.getState().immersive) navigate(names[+e.key - 1])
        if (e.key === 'k') win('capture')
      } else if (
        e.code === 'Space' &&
        !(e.target as Element).closest('button') &&
        (isBar || useUI.getState().page === 'Focus') &&
        state().clock.phase !== 'finished'
      ) {
        e.preventDefault()
        primary()
      } else if (e.key === 'F11' && !isBar) win('fullscreen')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  return (
    <MotionConfig reducedMotion="user">
      <Tooltip.Provider delayDuration={450} disableHoverableContent={isBar}>
        {data ? (
          isBar ? (
            <Bar />
          ) : (
            <Desktop />
          )
        ) : (
          <div className="boot">
            <Mark />
          </div>
        )}
      </Tooltip.Provider>
    </MotionConfig>
  )
}
