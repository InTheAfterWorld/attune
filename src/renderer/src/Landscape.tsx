import { useEffect, useRef } from 'react'
import { useData } from './state'

// Deterministic, locally drawn ridgelines. No image or network dependencies.
function draw(canvas: HTMLCanvasElement, dark: boolean) {
  const ctx = canvas.getContext('2d')!
  const w = canvas.width,
    h = canvas.height
  let seed = 56842
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  function noise(x: number, n: number) {
    const v = Math.floor(x / n),
      t = x / n - v
    const f = (u: number) => {
      const a = Math.sin((u + n) * 22.345) * 2847
      return a - Math.floor(a) - 0.5
    }
    return f(v) + (f(v + 1) - f(v)) * t * t * (3 - 2 * t)
  }
  const layers = dark
    ? ['#364240', '#323f3c', '#283632', '#202c29', '#19231f', '#121917', '#0e1413']
    : ['#ccd8d3', '#c3d0c8', '#b7c7bd', '#a7bbb0', '#96aa9e', '#82998c', '#758e80']
  function tree(x: number, y: number, size: number) {
    ctx.beginPath()
    ctx.moveTo(x, y - size)
    for (let i = 1; i < 11; i++) {
      const b = (i / 10) * size
      ctx.lineTo(x + b * (0.07 + random() * 0.18), y - size + b)
      ctx.lineTo(x + b * 0.06, y - size + b * 0.95)
    }
    ctx.lineTo(x, y + size * 0.25)
    for (let i = 10; i > 0; i--) {
      const b = (i / 10) * size
      ctx.lineTo(x - b * (0.07 + random() * 0.18), y - size + b)
      ctx.lineTo(x - b * 0.06, y - size + b * 0.76)
    }
    ctx.fill()
  }
  for (let k = 0; k < layers.length; k++) {
    const mist = ctx.createLinearGradient(0, 0, 0, h)
    mist.addColorStop(0, dark ? '#12161600' : '#f8faf800')
    mist.addColorStop(0.45, dark ? '#9cbbab20' : '#f2f7f450')
    mist.addColorStop(1, dark ? '#668d7900' : '#e6f1ea00')
    ctx.fillStyle = mist
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = layers[k]
    for (let x = 0; x < w; x++) {
      const z = x + 2043 * k
      const edge = Math.abs(x / w - 0.5) * 2
      const ridge =
        0.53 +
        0.075 * k -
        edge ** 1.65 * (0.34 - 0.021 * k) +
        Math.sin(x * 0.0052 + k * 2.45) * 0.064 +
        noise(z, 330) * 0.14 +
        noise(z, 94) * 0.055 +
        noise(z, 32) * 0.029 +
        noise(z, 9) * 0.011 +
        noise(z, 3) * 0.005
      const y = h * ridge
      ctx.fillRect(x, Math.round(y), 1, h)
      if (k >= 2 && random() > 0.34)
        tree(x, y, (k - 1) ** 2 * (0.4 + random() ** 3 * 2.45) * (1 + edge * 0.9))
    }
  }
  const img = ctx.getImageData(0, 0, w, h)
  for (let i = 0; i < img.data.length; i += 4) {
    const grain = (random() - 0.5) * 10
    for (let ch = 0; ch < 3; ch++) img.data[i + ch] += grain
  }
  ctx.putImageData(img, 0, 0)
}
export function Landscape() {
  const ref = useRef<HTMLCanvasElement>(null),
    dark = useData().prefs.dark
  useEffect(() => {
    draw(ref.current!, dark)
  }, [dark])
  return <canvas className="landscape" aria-hidden width={2000} height={600} ref={ref} />
}
