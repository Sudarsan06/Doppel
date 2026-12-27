const short = (name) => name.split('.').slice(-2).join('.')
const W = 250, H = 32, GAP_X = 70, GAP_Y = 14

// Changed method on the left; each column is one call further away
export default function ImpactGraph({ result, calls, onPick }) {
  const nodes = [{ method: result.changed, distance: 0 }, ...result.affected]
  const columns = []
  nodes.forEach((n) => (columns[n.distance] ||= []).push(n.method))

  const tallest = Math.max(...columns.map((c) => c.length))
  const height = tallest * (H + GAP_Y)
  const width = columns.length * (W + GAP_X) - GAP_X
  const at = new Map()
  columns.forEach((column, x) => {
    const top = (height - column.length * (H + GAP_Y)) / 2
    column.forEach((m, y) => at.set(m, { x: x * (W + GAP_X), y: top + y * (H + GAP_Y) + GAP_Y / 2 }))
  })
  const links = calls.filter((c) => at.has(c.from) && at.has(c.to) && c.from !== c.to)

  return (
    <div style={{ overflow: 'auto', maxHeight: 520, padding: 4 }}>
      <svg width={width} height={height} role="group" aria-label="Impact graph">
        <defs>
          <marker id="arrow" viewBox="0 0 8 8" refX="8" refY="4" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 0L8 4L0 8z" fill="var(--muted)" />
          </marker>
        </defs>
        {links.map((c) => {
          const a = at.get(c.from), b = at.get(c.to)
          // Arrows point from the caller to the method it calls
          const x1 = a.x, x2 = b.x + W, y1 = a.y + H / 2, y2 = b.y + H / 2
          return <path key={`${c.from}>${c.to}`} fill="none" stroke="var(--muted)" opacity="0.6" markerEnd="url(#arrow)"
            d={`M${x1} ${y1} C${x1 - GAP_X / 2} ${y1} ${x2 + GAP_X / 2} ${y2} ${x2} ${y2}`} />
        })}
        {nodes.map(({ method, distance }) => {
          const { x, y } = at.get(method)
          const label = short(method)
          return (
            <g key={method} tabIndex="0" role="button" aria-label={`Show impact of ${label}`} style={{ cursor: 'pointer' }}
              onClick={() => onPick(method)} onKeyDown={(e) => e.key === 'Enter' && onPick(method)}>
              <title>{method}</title>
              <rect x={x} y={y} width={W} height={H} rx="8" fill={distance ? 'var(--bg)' : 'var(--accent)'} stroke="var(--accent)" />
              <text x={x + 10} y={y + H / 2 + 4} fontSize="11" fontFamily="JetBrains Mono, monospace"
                fill={distance ? 'var(--text)' : '#0d0f1a'}>{label.length > 36 ? `${label.slice(0, 35)}…` : label}</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
