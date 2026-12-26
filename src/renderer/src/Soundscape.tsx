import {
  CloudRain,
  TreePine,
  Flame,
  Coffee,
  Waves,
  AudioLines,
  Activity,
  ChartNoAxesColumn,
  Play,
  Pause,
  BookmarkPlus,
  X,
  Volume2,
  ChevronDown,
  Check
} from 'lucide-react'
import { tracks, type Track, type Mix } from '../../shared/model'
import { useData, send, prefs, toast } from './state'
import { Icon, Pop } from './ui'
import { Landscape } from './Landscape'
import { useState } from 'react'

const glyphs = [CloudRain, TreePine, Waves, Coffee, Flame, AudioLines, Activity, ChartNoAxesColumn]
export function Slider({
  name,
  value,
  change
}: {
  name: string
  value: number
  change: (v: number) => void
}) {
  const level = Math.round(value * 100)
  return (
    <input
      aria-label={name}
      type="range"
      style={{
        background: 'linear-gradient(to right, var(--sage) ' + level + '%, var(--rail) ' + level + '%)'
      }}
      value={level}
      min="0"
      max="100"
      onChange={(e) => change(+e.target.value / 100)}
    />
  )
}
export function Soundscape() {
  const { mix, presets, playing, prefs: p } = useData()
  const active = tracks.filter((t) => mix[t])
  const [previous, save] = useState<Partial<Mix>>({})
  function adjust(name: Track, value: number) {
    if (mix[name]) save({ ...previous, [name]: mix[name] })
    const changed = { ...mix, [name]: value }
    send({ type: 'audio', mix: changed, playing: Object.values(changed).some(Boolean) })
  }
  const named = presets.find((t) => tracks.every((key) => t.mix[key] === mix[key]))
  return (
    <div className="sound-screen">
      <div className="sound-hero">
        {p.landscape && <Landscape />}
        <div className="sound-controls">
          <button
            className="play-round"
            aria-label={playing ? 'Pause mix' : 'Play mix'}
            onClick={() =>
              send({
                type: 'audio',
                playing: !playing,
                mix: active.length ? undefined : { ...mix, Rain: 0.5 }
              })
            }
          >
            {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
          </button>
          <h2>
            {named?.name ||
              (!active.length
                ? 'Silence'
                : active.length === 1
                  ? active[0]
                  : active.length === 2
                    ? active.join(' & ')
                    : 'Custom mix')}
          </h2>
          <div className="row">
            <Volume2 />
            <Slider name="Master volume" value={p.master} change={(master) => prefs({ master })} />
          </div>
        </div>
      </div>
      <div className="mixer">
        <div className="row between">
          <h3>Mixer</h3>
          <div className="row">
            {presets.length > 0 && (
              <Pop
                align="end"
                trigger={
                  <button className="plain">
                    Presets
                    <ChevronDown />
                  </button>
                }
              >
                {(close) =>
                  presets.map((t) => (
                    <div className="row" key={t.name}>
                      <button
                        className="menu-item"
                        title={t.name}
                        onClick={() => {
                          send({ type: 'audio', mix: t.mix, playing: true })
                          close()
                        }}
                      >
                        <span className="ellipsis">{t.name}</span>
                        {named === t && <Check />}
                      </button>
                      <Icon
                        label="Remove preset"
                        onClick={() => send({ type: 'delete', kind: 'preset', id: t.name })}
                      >
                        <X />
                      </Icon>
                    </div>
                  ))
                }
              </Pop>
            )}
            <Pop
              align="end"
              trigger={
                <button className="plain" disabled={!active.length}>
                  <BookmarkPlus />
                  Save preset
                </button>
              }
            >
              {(close) => (
                <form
                  className="row"
                  onSubmit={async (e) => {
                    e.preventDefault()
                    const save = String(new FormData(e.currentTarget).get('name')).trim()
                    if (presets.some((t) => t.name === save)) return toast('Choose a different name.')
                    if (save && (await send({ type: 'audio', save }))) close()
                  }}
                >
                  <input
                    name="name"
                    autoFocus
                    maxLength={55}
                    placeholder="Preset name"
                    aria-label="Preset name"
                    required
                  />
                  <button className="primary">Save</button>
                </form>
              )}
            </Pop>
          </div>
        </div>
        <div className="tracks">
          {tracks.map((name, i) => {
            const Glyph = glyphs[i]
            return (
              <div key={name} className={'track row ' + (mix[name] ? 'active' : '')}>
                <button
                  className="row"
                  aria-pressed={!!mix[name]}
                  onClick={() => adjust(name, mix[name] ? 0 : previous[name] || 0.55)}
                >
                  <Glyph />
                  {name}
                </button>
                <Slider name={name + ' volume'} value={mix[name]} change={(n) => adjust(name, n)} />
                <small>{Math.round(mix[name] * 100)}%</small>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
