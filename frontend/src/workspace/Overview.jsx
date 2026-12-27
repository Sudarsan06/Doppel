import { Link } from 'react-router-dom'

const COLORS = ['#8b7cf6', '#38bdf8', '#fbbf24', '#fb7185', '#4ade80']

function Info({ text }) {
  return <button type="button" className="info" aria-label={text}>i<span role="tooltip">{text}</span></button>
}

function Box({ title, help, className = '', children }) {
  return <section className={`box ${className}`}><h2>{title}<Info text={help} /></h2>{children}</section>
}

function Tile({ label, value, help, note, color, part = 0 }) {
  return (
    <section className="box tile">
      <div className="ring" style={{ background: `conic-gradient(${color} ${part}%, var(--line) 0)` }} />
      <div><h2>{label}<Info text={help} /></h2><b>{value}</b><small>{note}</small></div>
    </section>
  )
}

export default function Overview({ me, projects, query, newButton }) {
  const sum = (key) => projects.reduce((n, p) => n + (p[key] || 0), 0)
  const files = sum('javaFiles')
  const shown = projects.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()))

  // Share of imported Java files per project (top five)
  const top = [...projects].filter((p) => p.javaFiles).sort((a, b) => b.javaFiles - a.javaFiles).slice(0, 5)
  const topTotal = top.reduce((n, p) => n + p.javaFiles, 0)
  let at = 0
  const slices = top.map((p, i) => {
    const from = at
    at += (p.javaFiles / topTotal) * 100
    return `${COLORS[i]} ${from}% ${at}%`
  }).join(', ')

  return (
    <div className="board">
      <div className="topline">
        <p><strong>Welcome back, {me.firstName}.</strong> <span className="muted">Your architecture workspace.</span></p>
        {newButton}
      </div>

      <div className="row four">
        <Tile color={COLORS[0]} part={projects.length ? 100 : 0} label="Total projects" value={projects.length} note="In your workspace" help="Projects you have created." />
        <Tile color={COLORS[1]} label="Analyzed files" value={0} note={`${files} waiting`} help="Analysis is not built yet, so imported files are waiting." />
        <Tile color={COLORS[2]} label="Packages" value={sum('packageCount')} part={sum('packageCount') ? 100 : 0} note="Imported" help="Java packages, counted per project." />
        <Tile color={COLORS[3]} label="Architecture risks" value={0} note="No analysis yet" help="Problems found by analysis." />
      </div>

      <div className="row wide">
        <Box title="Projects" help="Your projects, most recently updated first.">
          {shown.length ? (
            <table>
              <thead><tr><th>Name</th><th>Java files</th><th>Packages</th><th>Status</th></tr></thead>
              <tbody>{shown.slice(0, 6).map((p) => (
                <tr key={p.id}><td><Link to={`/projects/${p.id}`}>{p.name}</Link></td><td>{p.javaFiles ?? 0}</td><td>{p.packageCount ?? 0}</td><td>Not analyzed</td></tr>
              ))}</tbody>
            </table>
          ) : <p className="muted">{projects.length ? 'No project matches your search.' : 'No projects yet. Create one to see it here.'}</p>}
        </Box>
        <Box title="Source breakdown" help="Imported Java files in your five largest projects.">
          {top.length ? (
            <div className="donut">
              <div style={{ background: `conic-gradient(${slices})` }} role="img" aria-label="Java files by project" />
              <ul>{top.map((p, i) => <li key={p.id}><i style={{ background: COLORS[i] }} />{p.name}: {p.javaFiles}</li>)}</ul>
            </div>
          ) : <p className="muted">Import source code to see the split.</p>}
        </Box>
      </div>

      <div className="row three">
        <Box title="Architecture health" help="A score based on coupling, complexity and circular dependencies.">
          <p className="score">Not scored</p>
          <div className="bar" />
          <ul className="legend">{['Critical', 'High', 'Medium', 'Low'].map((s, i) => <li key={s}><i style={{ background: COLORS[[3, 2, 1, 4][i]] }} />{s}<span>0</span></li>)}</ul>
        </Box>
        <Box title="Risk distribution" help="Risks by severity, once a project is analyzed.">
          <svg viewBox="0 0 200 150" className="radar" role="img" aria-label="No risks recorded">
            <path d="M100 20 170 130H30Z M100 44 147 118H53Z M100 68 124 105H76Z M100 20V93L30 130 M100 93l70 37" />
            <text x="100" y="13">Critical</text><text x="30" y="145">Major</text><text x="170" y="145">Minor</text>
          </svg>
        </Box>
        <Box title="Recent activity" help="Your latest project changes.">
          {projects.length ? <ul className="feed">{projects.slice(0, 5).map((p) => (
            <li key={p.id}>{p.updatedAt === p.createdAt ? 'Created' : 'Updated'} <span className="mono">{p.name}</span></li>
          ))}</ul> : <p className="muted">Nothing yet.</p>}
        </Box>
      </div>
    </div>
  )
}
