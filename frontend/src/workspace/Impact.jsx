import { useEffect, useState } from 'react'
import { api } from './api.js'
import ImpactGraph from './ImpactGraph.jsx'

const short = (name) => name.split('.').slice(-2).join('.')

export default function Impact({ projectId }) {
  const [methods, setMethods] = useState(null)
  const [query, setQuery] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [calls, setCalls] = useState([])

  useEffect(() => {
    api(`/api/projects/${projectId}/structure`)
      .then((types) => setMethods([...new Set(types.flatMap((t) => t.methods.map((m) => short(`${t.name}.${m}`))))].sort()))
      .catch((e) => setError(e.message))
    api(`/api/projects/${projectId}/calls`).then((graph) => setCalls(graph.calls)).catch((e) => setError(e.message))
  }, [projectId])

  const analyze = async (method) => {
    setQuery(method)
    setBusy(true)
    setError('')
    setResult(null)
    try {
      setResult(await api(`/api/projects/${projectId}/impact?method=${encodeURIComponent(method.trim())}`))
    } catch (err) { setError(err.message) }
    setBusy(false)
  }

  const distances = [...new Set(result?.affected.map((a) => a.distance))]

  return (
    <div className="box" style={{ marginTop: 24 }}>
      <h2>What could this change affect?</h2>
      <form onSubmit={(e) => { e.preventDefault(); analyze(query) }}>
        <input list="methods" required value={query} onChange={(e) => setQuery(e.target.value)}
          aria-label="Method to change" placeholder={methods ? `Search ${methods.length} methods` : 'Loading methods…'} />
        <datalist id="methods">{methods?.map((m) => <option key={m} value={m} />)}</datalist>
        <p><button className="primary" disabled={busy || !methods}>{busy ? 'Analyzing…' : 'Show impact'}</button></p>
      </form>
      {error && <p role="alert" className="error">{error}</p>}
      {result && (
        <div aria-live="polite">
          <p>{result.affected.length
            ? `${result.affected.length} potentially affected methods for ${short(result.changed)}`
            : `No callers found for ${short(result.changed)}. Framework calls are not detected.`}</p>
          {result.affected.length > 0 && <ImpactGraph result={result} calls={calls} onPick={analyze} />}
          {distances.map((d) => (
            <div key={d}>
              <h3>{d === 1 ? 'Direct callers' : `${d} calls away`}</h3>
              <ul>{result.affected.filter((a) => a.distance === d)
                .map((a) => <li key={a.method} className="mono" title={a.method}>{short(a.method)}</li>)}</ul>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
