import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from './api.js'

export default function NewProject({ onSaved }) {
  const navigate = useNavigate()
  const [source, setSource] = useState('github')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    const f = new FormData(e.target)
    const file = f.get('file')
    if (source === 'zip' && file.size > 20 * 1024 * 1024) return setError('Choose a ZIP of 20 MB or less.')
    setBusy(true)
    setError('')
    let id
    try {
      id = (await api('/api/projects', 'POST', {
        name: f.get('name'), description: f.get('description'), language: 'Java', framework: f.get('framework'),
      })).id
      let saved
      if (source === 'github') saved = await api(`/api/projects/${id}/source/github`, 'POST', { url: f.get('url') })
      else {
        const data = new FormData()
        data.append('file', file)
        saved = await api(`/api/projects/${id}/source`, 'POST', data)
      }
      onSaved(saved)
      navigate(`/projects/${id}`, { replace: true })
    } catch (err) {
      if (id) await api(`/api/projects/${id}`, 'DELETE').catch(() => {}) // no half-made projects
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form className="box create" onSubmit={submit}>
      <p className="muted">Import a Java project from GitHub or from your computer.</p>
      <div className="pair">
        <label>Project name<input name="name" required maxLength="100" /></label>
        <label>Framework (optional)<input name="framework" maxLength="60" placeholder="Spring Boot" /></label>
      </div>
      <label>Description (optional)<input name="description" maxLength="500" /></label>
      <fieldset className="pair">
        <legend>Source code</legend>
        {[['github', 'GitHub repository', 'Public repositories'], ['zip', 'This computer', 'ZIP file, up to 20 MB']].map(([key, title, hint]) => (
          <label key={key} className={source === key ? 'choice on' : 'choice'}>
            <input type="radio" name="source" checked={source === key} onChange={() => setSource(key)} />
            <span><strong>{title}</strong><small>{hint}</small></span>
          </label>
        ))}
      </fieldset>
      {source === 'github'
        ? <label>Repository URL<input name="url" type="url" required placeholder="https://github.com/owner/repository" /></label>
        : <label className="drop">Choose your ZIP file<input name="file" type="file" accept=".zip" required /></label>}
      {error && <p role="alert" className="error">{error}</p>}
      <div className="actions">
        <Link className="button" to="/projects">Cancel</Link>
        <button className="primary" disabled={busy}>{busy ? 'Importing…' : 'Create project'}</button>
      </div>
    </form>
  )
}
