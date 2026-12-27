import { useEffect, useRef, useState } from 'react'
import { Routes, Route, NavLink, Link, Navigate, useNavigate, useParams, useLocation } from 'react-router-dom'
import { api, signOut } from './api.js'
import NewProject from './NewProject.jsx'
import Impact from './Impact.jsx'
import Overview from './Overview.jsx'
import './workspace.css'

const SOON = [['architecture', 'Architecture explorer'], ['analysis', 'Analysis and insights'], ['history', 'Analysis history'], ['assistant', 'AI assistant'], ['settings', 'Settings']]
const day = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export default function Workspace() {
  const [me, setMe] = useState(null)
  const [projects, setProjects] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState(null) // null closed, {} new, project = edit
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')

  // Keeps Back on the dashboard: an identical entry sits behind it and is re-added when used
  useEffect(() => {
    if (pathname !== '/dashboard') return
    const hold = () => window.history.pushState(window.history.state, '', '/dashboard')
    hold()
    window.addEventListener('popstate', hold)
    return () => window.removeEventListener('popstate', hold)
  }, [pathname])

  const load = () => {
    setError('')
    Promise.all([api('/api/users/me'), api('/api/projects')])
      .then(([user, list]) => { setMe(user); setProjects(list) })
      .catch((e) => setError(e.message))
  }
  useEffect(load, [])
  useEffect(() => { setMessage('') }, [pathname])

  const title = pathname === '/projects/new' ? 'New project' : SOON.find(([k]) => pathname === `/${k}`)?.[1] ?? (pathname.startsWith('/projects/') ? 'Project'
    : pathname === '/projects' ? 'My projects' : pathname === '/profile' ? 'Profile' : 'Dashboard')
  const newButton = <button className="primary" onClick={() => navigate('/projects/new')}>New project</button>

  const cards = projects?.length ? (
    <ul className="cards">
      {projects.filter((p) => p.name.toLowerCase().includes(query.toLowerCase())).map((p) => (
        <li key={p.id}>
          <h3>{p.name}</h3>
          <p className="muted">{[p.language, p.framework].filter(Boolean).join(', ')}</p>
          <dl>
            <dt>Status</dt><dd>Not analyzed</dd>
            <dt>Last analyzed</dt><dd>Never</dd>
            <dt>Java files</dt><dd>{p.javaFiles ?? 0}</dd><dt>Packages</dt><dd>{p.packageCount ?? 0}</dd>
          </dl>
          <Link className="button" to={`/projects/${p.id}`}>View project</Link>
        </li>
      ))}
    </ul>
  ) : <div className="empty"><p>You have no projects yet. Create one to start your workspace.</p>{newButton}</div>

  return (
    <div className="ws">
      <link rel="stylesheet" precedence="default" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono&display=swap" />
      <nav aria-label="Main">
        <strong className="logo">Doppel</strong>
        <div><h4>Workspace</h4><NavLink to="/dashboard">Dashboard</NavLink><NavLink to="/projects" end>My projects</NavLink></div>
        <div><h4>Intelligence</h4>{SOON.filter(([k]) => k !== 'settings').map(([k, label]) => <NavLink key={k} to={`/${k}`}>{label}</NavLink>)}</div>
        <div><h4>Preferences</h4><NavLink to="/profile">Profile</NavLink><NavLink to="/settings">Settings</NavLink><button className="link" onClick={signOut}>Log out</button></div>
        {me && <Link to="/profile" className="me"><span>{me.firstName[0]}</span>{me.firstName}</Link>}
      </nav>
      <main>
        <header>
          <input type="search" aria-label="Search projects" placeholder="Search projects" value={query}
            onChange={(e) => { setQuery(e.target.value); if (pathname !== '/projects' && pathname !== '/dashboard') navigate('/projects') }} />
        </header>
        <h1 className={pathname === '/dashboard' ? 'sr-only' : undefined}>{title}</h1>
        <p role="status" className="ok">{message}</p>
        {error && <div role="alert" className="error">{error} <button onClick={load}>Retry</button></div>}
        {!projects ? !error && <p>Loading your workspace…</p> : (
          <Routes>
            <Route path="dashboard" element={<Overview me={me} projects={projects} query={query} newButton={newButton} />} />
            <Route path="projects" element={<><div className="welcome"><span />{projects.length > 0 && newButton}</div>{cards}</>} />
            <Route path="projects/new" element={<NewProject onSaved={(p) => setProjects((l) => [p, ...l])} />} />
            {SOON.map(([k]) => <Route key={k} path={k} element={<div className="panel"><p>This feature is not built yet. There is no data to show.</p></div>} />)}
            <Route path="projects/:id" element={<Detail projects={projects} onEdit={setEditing}
              onDeleted={(id) => { setProjects((l) => l.filter((p) => p.id !== id)) }} />} />
            <Route path="profile" element={<dl className="profile">
              <dt>Name</dt><dd>{me.firstName} {me.lastName}</dd><dt>Email</dt><dd>{me.email}</dd><dt>Role</dt><dd>{me.role.toLowerCase()}</dd>
            </dl>} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        )}
      </main>
      {editing && <ProjectForm project={editing} onClose={() => setEditing(null)} onSaved={(saved) => {
        setProjects((l) => [saved, ...l.filter((p) => p.id !== saved.id)])
        setEditing(null)
        setMessage('Changes saved.')
      }} />}
    </div>
  )
}

function Detail({ projects, onEdit, onDeleted }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const p = projects.find((x) => x.id === id)
  if (!p) return <p>Project not found. <Link to="/projects">Back to my projects</Link></p>

  const remove = async () => {
    if (!window.confirm(`Delete "${p.name}"? This cannot be undone.`)) return
    try {
      await api(`/api/projects/${id}`, 'DELETE')
      navigate('/projects', { replace: true })
      onDeleted(id)
    } catch (e) { setError(e.message) }
  }

  return (
    <section>
      <h2>{p.name}</h2>
      <p>{p.description || 'No description.'}</p>
      <dl className="profile">
        <dt>Language</dt><dd>{p.language}</dd>
        <dt>Framework</dt><dd>{p.framework || 'Not set'}</dd>
        <dt>Repository</dt><dd>{p.repositoryUrl ? <a href={p.repositoryUrl} target="_blank" rel="noreferrer">{p.repositoryUrl}</a> : 'Not set'}</dd>
        <dt>Source</dt><dd>{p.sourceName || 'Not added'}</dd>
        <dt>Created</dt><dd>{day(p.createdAt)}</dd>
      </dl>
      {error && <p role="alert" className="error">{error}</p>}
      <button className="primary" onClick={() => onEdit(p)}>Edit project</button>{' '}
      <button className="danger" onClick={remove}>Delete project</button>
      {p.sourceName && <Impact key={p.id} projectId={p.id} />}
    </section>
  )
}

const FIELDS = [
  ['name', 'Project name', { required: true, maxLength: 100 }],
  ['language', 'Programming language', { required: true, maxLength: 40, placeholder: 'Java' }],
  ['framework', 'Framework (optional)', { maxLength: 60, placeholder: 'Spring Boot' }],
  ['description', 'Description (optional)', { maxLength: 500 }],
]

function ProjectForm({ project, onClose, onSaved }) {
  const ref = useRef(null)
  const [data, setData] = useState(() => ({ repositoryUrl: project.repositoryUrl || '', ...Object.fromEntries(FIELDS.map(([k]) => [k, project[k] || ''])) }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (!ref.current.open) ref.current.showModal() }, [])

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      onSaved(await api(project.id ? `/api/projects/${project.id}` : '/api/projects', project.id ? 'PUT' : 'POST', data))
    } catch (err) { setError(err.message); setBusy(false) }
  }

  return (
    <dialog ref={ref} className="ws-dialog" onCancel={onClose} aria-labelledby="form-title">
      <form onSubmit={submit}>
        <h2 id="form-title">{project.id ? 'Edit project' : 'New project'}</h2>
        {FIELDS.map(([key, label, props]) => (
          <label key={key}>{label}
            <input {...props} value={data[key]} onChange={(e) => setData({ ...data, [key]: e.target.value })} />
          </label>
        ))}
        {error && <p role="alert" className="error">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : project.id ? 'Save changes' : 'Create project'}</button>{' '}
        <button type="button" onClick={onClose}>Cancel</button>
      </form>
    </dialog>
  )
}
