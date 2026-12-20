import { useState, type ReactNode } from 'react'
import { X, LockKeyhole, Download, Plus, ArrowUpRight } from 'lucide-react'
import { version } from '../../../package.json'
import { prefs, useUI, useData, uid, win, monitor, navigate } from './state'
import { Seg, NumberField, SavedField, Switch, Icon } from './ui'
import { Slider } from './Soundscape'
import type { Prefs, Rule } from '../../shared/model'

const names = [
  'General',
  'Appearance',
  'Timer',
  'Notifications',
  'Focus Detection',
  'Privacy',
  'Shortcuts',
  'Audio',
  'Data'
] as const
export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="setting row between">
      <span>{label}</span>
      {children}
    </div>
  )
}
function Rules() {
  const { prefs: p, available, detection: d, tasks } = useData()
  const [field, change] = useState<Rule['field']>('App')
  const [kind, setKind] = useState<Rule['kind']>('Unrelated')
  return (
    <>
      {d.on ? (
        <Row label="Detection on">
          <button className="soft" onClick={() => monitor('stop')}>
            Stop detection
          </button>
        </Row>
      ) : (
        <Row label={available ? 'Detection off' : 'Detection requires Windows 11'}>
          {available && (
            <button className="plain" onClick={() => navigate('Focus')}>
              Focus <ArrowUpRight />
            </button>
          )}
        </Row>
      )}
      <p>Enable detection in Focus during a session. Changing rules or exclusions stops active detection.</p>
      <Row label="Starter rules">
        <Switch
          label="Starter rules"
          on={p.starterRules}
          change={(starterRules) => prefs({ starterRules })}
        />
      </Row>
      <p>
        Match editors and readers by profile. Netflix, DisneyPlus and PrimeVideo can prompt after a minute.
        Browsers stay unclassified.
      </p>
      <p>
        Relevant lasts until detection stops. Task exceptions stay until removed. Manage exclusions in
        Privacy.
      </p>
      <h3>Local rules</h3>
      <p>
        Matches part of an app name or title. Title rules take priority. Entertainment can prompt during
        playback without recent input.
      </p>
      <form
        className="rule-form row"
        onSubmit={async (e) => {
          e.preventDefault()
          const input = e.currentTarget.querySelector('input')!
          const match = input.value.trim()
          if (match && (await prefs({ rules: [...p.rules, { field, kind, match, id: uid() }] })))
            input.value = ''
        }}
      >
        <select
          aria-label="Rule field"
          value={field}
          onChange={(e) => change(e.target.value as Rule['field'])}
        >
          <option>App</option>
          <option>Title</option>
        </select>
        <input aria-label="Contains" placeholder="Contains" maxLength={200} required />
        <select aria-label="Relevance" value={kind} onChange={(e) => setKind(e.target.value as Rule['kind'])}>
          {['Relevant', 'Unrelated', 'Learning', 'Entertainment'].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <button className="primary" aria-label="Add rule">
          <Plus />
        </button>
      </form>
      {p.rules.map((r) => (
        <div className="setting row" key={r.id}>
          <small>{r.field}</small>
          <span className="grow ellipsis">
            {r.match}
            {r.taskId && ' · ' + tasks.find((t) => t.id === r.taskId)?.title}
          </span>
          <span>{r.kind}</span>
          <Icon label="Remove rule" onClick={() => prefs({ rules: p.rules.filter((t) => r.id !== t.id) })}>
            <X />
          </Icon>
        </div>
      ))}
    </>
  )
}
export function Settings() {
  const [tab, choose] = useState<(typeof names)[number]>('General')
  const { prefs: p, detection: d, clock } = useData()
  const unsaved = useUI((s) => !!s.failedNote || Object.keys(s.edits).length > 0)
  function toggle(key: keyof Prefs, label: string) {
    return (
      <Row label={label}>
        <Switch label={label} on={!!p[key]} change={(v) => prefs({ [key]: v })} />
      </Row>
    )
  }
  function number(key: 'work' | 'countdown' | 'deep' | 'rest' | 'longRest' | 'cycles', label: string) {
    return (
      <Row label={label}>
        <div className="row">
          <NumberField
            name={key}
            label={label}
            value={p[key]}
            max={key === 'cycles' ? 12 : 600}
            save={(v) => prefs({ [key]: v })}
          />
          <small>{key === 'cycles' ? 'sessions' : 'min'}</small>
        </div>
      </Row>
    )
  }
  function shortcut(key: 'barKey' | 'captureKey' | 'pauseKey', label: string, options: string[]) {
    return (
      <Row label={label}>
        <select aria-label={label} value={p[key]} onChange={(e) => prefs({ [key]: e.target.value })}>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </Row>
    )
  }
  return (
    <div className="settings">
      <section className="settings-tabs">
        {names.map((n) => (
          <button key={n} aria-pressed={n === tab} onClick={() => choose(n)}>
            {n}
          </button>
        ))}
      </section>
      <section className="settings-panel" key={tab}>
        <h2>{tab}</h2>
        {tab === 'General' && (
          <>
            {toggle('closeToTray', 'Close to system tray')}
            <Row label="App">
              <button className="soft" onClick={() => win('quit')}>
                Quit Attune
              </button>
            </Row>
            <h3>About Attune</h3>
            <Row label="Version">
              <span className="select-text">{version}</span>
            </Row>
            <Row label="Local files">
              <div className="row flex-wrap justify-end">
                <button className="soft" onClick={() => win('privacy')}>
                  Privacy policy
                </button>
                <button className="soft" onClick={() => win('licenses')}>
                  Third-party licenses
                </button>
              </div>
            </Row>
            <Row label="Feedback">
              <button className="soft" onClick={() => win('feedback')}>
                GitHub issues <ArrowUpRight aria-hidden="true" />
              </button>
            </Row>
            <p>GitHub issues are public. Leave out private tasks, notes and app names.</p>
          </>
        )}
        {tab === 'Appearance' && (
          <>
            <Row label="Theme">
              <Seg
                options={['Dark', 'Light'] as const}
                value={p.dark ? 'Dark' : 'Light'}
                change={(v) => prefs({ dark: v === 'Dark' })}
              />
            </Row>
            {toggle('compactNav', 'Compact sidebar')}
            {toggle('landscape', 'Mountain landscape')}
          </>
        )}
        {tab === 'Timer' && (
          <>
            {number('work', 'Pomodoro')}
            {number('countdown', 'Countdown')}
            {number('deep', 'Deep Work')}
            <h3>Breaks</h3>
            {number('rest', 'Short break')}
            {number('longRest', 'Long break')}
            {number('cycles', 'Long break after')}
          </>
        )}
        {tab === 'Notifications' && (
          <>
            {toggle('notify', 'Session notifications')}
            {p.notify && <p>Windows may silence alerts. Keep the bar visible to see when time is up.</p>}
            {toggle('sound', 'End chime')}
            {toggle('reminders', 'Distraction reminders')}
          </>
        )}
        {tab === 'Focus Detection' && <Rules />}
        {tab === 'Privacy' && (
          <>
            <div className="setting row">
              <LockKeyhole />
              <span className="grow">{d.on ? 'Detection on' : 'Detection off'}</span>
              {d.on && (
                <button className="soft" onClick={() => monitor('stop')}>
                  Stop detection
                </button>
              )}
            </div>
            <p>
              Local processing only. No screenshots, keystrokes or clipboard data. Detection ends on pause,
              break, lock or finish. Titles stay in memory. App names and times are stored locally,
              unencrypted, until you clear records in Data.
            </p>
            <h3>Excluded apps</h3>
            <p>Comma-separated app names. Exclusions apply before title analysis.</p>
            <SavedField
              name="exclusions"
              label="Excluded apps"
              limit={1200}
              value={p.exclusions}
              save={(exclusions) => prefs({ exclusions })}
            />
          </>
        )}
        {tab === 'Shortcuts' && (
          <>
            {shortcut('pauseKey', 'Pause and take a note', ['Ctrl+Alt+Space', 'Ctrl+Shift+Y', 'Off'])}
            {shortcut('barKey', 'Toggle Attune Bar', ['Ctrl+Shift+B', 'Ctrl+Alt+B', 'Off'])}
            {shortcut('captureKey', 'Quick capture', [
              'Ctrl+Shift+Space',
              'Ctrl+Shift+J',
              'Ctrl+Alt+P',
              'Off'
            ])}
            <Row label="Start, pause or resume">
              <kbd>Space</kbd>
            </Row>
            <Row label="New task">
              <kbd>Ctrl N</kbd>
            </Row>
            <Row label="Switch view">
              <kbd>Ctrl 1–6</kbd>
            </Row>
            <Row label="Immersive focus">
              <kbd>F11</kbd>
            </Row>
          </>
        )}
        {tab === 'Audio' && (
          <>
            <Row label="Master volume">
              <Slider name="Master volume" value={p.master} change={(master) => prefs({ master })} />
            </Row>
            {toggle('fade', 'Fade audio in and out')}
            {toggle('linkAudio', 'Follow focus sessions')}
          </>
        )}
        {tab === 'Data' && (
          <>
            <Row label="Backup">
              <button className="soft" disabled={unsaved} onClick={() => win('backup')}>
                Save backup
              </button>
            </Row>
            <Row label="Restore from backup or export">
              <button
                className="soft"
                disabled={unsaved || clock.phase !== 'ready'}
                onClick={() => win('restore')}
              >
                Restore
              </button>
            </Row>
            <p>
              {unsaved
                ? 'Save or discard pending edits first.'
                : clock.phase !== 'ready'
                  ? 'Finish your session before restoring.'
                  : 'Restore replaces local data. Back up before updating. Older versions can erase newer fields.'}
            </p>
            <Row label="Readable copy">
              <button className="soft" disabled={unsaved} onClick={() => win('export')}>
                <Download />
                Export JSON
              </button>
            </Row>
            <p>
              Only backups include an integrity check. Both files contain private notes, settings and recorded
              app names in plain text.
            </p>
            <Row label="Reset Attune">
              <button className="danger" disabled={unsaved} onClick={() => win('erase')}>
                Delete all data
              </button>
            </Row>
          </>
        )}
      </section>
    </div>
  )
}
