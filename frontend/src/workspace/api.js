const ROOT = (import.meta.env.VITE_API_URL || 'http://localhost:8082/api/auth').replace(/\/api\/auth\/?$/, '')

export function session() {
  const token = localStorage.getItem('token')
  try {
    const { exp } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    if (exp * 1000 > Date.now()) return token
  } catch { /* missing or malformed */ }
  localStorage.removeItem('token')
  return null
}

export function signOut() {
  localStorage.removeItem('token')
  window.location.replace('/login') // full reload also clears data held in memory
}

export async function api(path, method = 'GET', body) {
  const res = await fetch(ROOT + path, {
    method,
    headers: { Authorization: `Bearer ${session()}`, ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) },
    body: body instanceof FormData ? body : body && JSON.stringify(body),
  }).catch(() => { throw new Error('Cannot reach the server. Check that the backend is running.') })
  if (res.status === 401) signOut()
  if (res.status === 404) throw new Error('Project not found.')
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.message || 'The request failed. Check the fields and try again.')
  return res.status === 204 ? null : res.json()
}
