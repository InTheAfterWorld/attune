export function DialTicks({ left }: { left: number }) {
  return (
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
  )
}
