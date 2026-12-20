import { useEffect } from 'react'
import { tracks, type Track } from '../../shared/model'
import { useData, state, toast, send } from './state'

// Synthesize finite stereo loops on demand. Align envelopes at both ends.
function texture(ctx: AudioContext, name: Track) {
  const rate = 24000,
    seconds = 16
  const buffer = ctx.createBuffer(2, seconds * rate, rate)
  const tau = Math.PI * 2
  const noise = () => Math.random() * 2 - 1
  for (let channel = 0; channel < 2; channel++) {
    const y = buffer.getChannelData(channel)
    let low = 0,
      mid = 0,
      slow = 0,
      red = 0,
      b0 = 0,
      b1 = 0,
      b2 = 0
    for (let i = 0; i < y.length; i++) {
      const t = i / rate,
        f = (t / seconds) * tau,
        w = noise()
      low += 0.026 * (w - low)
      mid += 0.15 * (w - mid)
      slow += 0.003 * (w - slow)
      red = (red + 0.022 * w) / 1.018
      b0 = 0.99765 * b0 + w * 0.099046
      b1 = 0.963 * b1 + w * 0.2965164
      b2 = 0.57 * b2 + w * 1.0526913
      const pink = (b0 + b1 + b2 + w * 0.1848) * 0.09
      switch (name) {
        case 'White Noise':
          y[i] = w * 0.14
          break
        case 'Brown Noise':
          y[i] = red * 1.6
          break
        case 'Pink Noise':
          y[i] = pink * 0.64
          break
        case 'Rain':
          y[i] = (0.24 * mid + 0.2 * pink + 0.04 * w) * (0.82 + 0.15 * Math.sin(f * 3))
          break
        case 'Ocean': {
          const swell = 0.5 + 0.5 * Math.sin(f * 2 + Math.sin(f * 3) * 0.35)
          y[i] = ((low + slow) * 0.9 + pink * 0.07) * (0.4 + swell) + mid * 0.16 * swell ** 3
          break
        }
        case 'Forest':
          y[i] = (0.24 * low + 0.13 * pink) * (0.9 + 0.22 * Math.sin(f * 4) + 0.12 * Math.cos(f * 7))
          break
        case 'Fireplace':
          y[i] = (0.67 * low + 0.06 * pink) * (0.7 + 0.2 * Math.cos(f * 8) + 0.1 * Math.sin(f * 27))
          break
        case 'Cafe':
          y[i] = 0.12 * mid + 0.4 * low
          break
      }
    }
    function note(at: number, length: number, hz: number, endHz: number, amplitude: number, grain = 0) {
      for (let i = 0, n = length * rate; i < n; i++) {
        const t = i / rate,
          x = i / n
        const v = Math.sin(tau * t * (hz + 0.5 * (endHz - hz) * x))
        y[(Math.floor(at * rate) + i) % y.length] +=
          amplitude * (v + noise() * grain) * Math.sin(Math.PI * x) ** 2
      }
    }
    const rand = (min: number, max: number) => min + Math.random() * (max - min)
    if (name === 'Forest')
      for (let i = 0; i < 6; i++) {
        const at = rand(0, seconds),
          hz = rand(2100, 3500)
        for (let k = 0; k < 3; k++)
          note(at + k * 0.19, 0.17, hz * (1 + k * 0.12), hz + rand(-800, 800), rand(0.009, 0.038))
      }
    if (name === 'Rain')
      for (let i = 0; i < 1100; i++)
        note(rand(0, seconds), rand(0.007, 0.042), rand(600, 2500), 800, 0.038, 1)
    if (name === 'Fireplace')
      for (let i = 0; i < 240; i++)
        note(rand(0, seconds), rand(0.003, 0.04), rand(180, 1800), 100, rand(0.02, 0.165), 1.5)
    if (name === 'Cafe') {
      for (let i = 0; i < 340; i++) {
        const at = rand(0, seconds),
          hz = rand(100, 245),
          len = rand(0.11, 0.48)
        for (const h of [1, 2, 3, 5, 7]) note(at, len, hz * h, hz * h * 0.92, 0.012 / Math.sqrt(h), 0.04)
      }
      for (let i = 0; i < 6; i++) {
        const at = rand(0, seconds)
        for (const h of [1670, 2460, 4020]) note(at, 0.09, h, h, 0.018)
      }
    }
    for (let i = 0; i < 256; i++) {
      y[i] *= i / 256
      y[y.length - 1 - i] *= i / 256
    }
  }
  return buffer
}

let ctx: AudioContext | undefined
const nodes = new Map<Track, { gain: GainNode; src: AudioBufferSourceNode }>()
const audio = () => (ctx ??= new AudioContext())
let chimes = 0
function suspendIfIdle() {
  if (!nodes.size && !chimes && ctx?.state === 'running')
    ctx.suspend().catch(() => toast('Audio device unavailable.'))
}
async function renderAudio() {
  if (!state().playing && !ctx) return
  const a = audio()
  if (state().playing) await a.resume()
  const { playing, mix, prefs } = state()
  for (const name of tracks) {
    const level = playing ? mix[name] * prefs.master : 0
    if (!nodes.has(name) && level > 0) {
      const src = a.createBufferSource(),
        gain = a.createGain()
      gain.gain.value = 0
      src.buffer = texture(a, name)
      src.loop = true
      src.connect(gain).connect(a.destination)
      nodes.set(name, { gain, src })
      src.start()
    }
    nodes.get(name)?.gain.gain.setTargetAtTime(level, a.currentTime, prefs.fade ? 0.18 : 0.014)
  }
}
async function chime() {
  const a = audio()
  await a.resume()
  for (const f of [659, 988]) {
    const o = a.createOscillator(),
      g = a.createGain()
    o.frequency.value = f
    o.connect(g).connect(a.destination)
    g.gain.value = 0
    g.gain.linearRampToValueAtTime(0.1 * state().prefs.master, a.currentTime + 0.03)
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 1.45)
    o.onended = () => {
      chimes--
      suspendIfIdle()
    }
    o.start()
    chimes++
    o.stop(a.currentTime + 1.5)
  }
}
export function AudioHost() {
  const d = useData()
  const key = JSON.stringify([d.playing, d.mix, d.prefs.master, d.prefs.fade])
  useEffect(() => {
    renderAudio().catch(() => {
      send({ type: 'audio', playing: false })
      toast('Audio device unavailable.')
    })
    const stop = setTimeout(() => {
      for (const [name, node] of nodes)
        if (!state().playing || !state().mix[name] || !state().prefs.master) {
          node.src.stop()
          node.src.disconnect()
          node.gain.disconnect()
          nodes.delete(name)
        }
      suspendIfIdle()
    }, 1300)
    return () => clearTimeout(stop)
  }, [key])
  useEffect(
    () =>
      window.attune.notice((n) => {
        if (n === 'chime') chime().catch(() => toast('Audio device unavailable.'))
      }),
    []
  )
  return null
}
