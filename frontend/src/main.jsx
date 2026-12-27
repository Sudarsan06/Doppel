import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import Workspace from './workspace/Workspace.jsx'
import { session } from './workspace/api.js'

function Root() {
  const navigate = useNavigate()
  useLocation() // re-check the session on every Back/Forward
  const signedIn = Boolean(session())
  const guard = (page) => (signedIn ? page : <Navigate to="/login" replace />)

  return (
    <Routes>
      <Route path="/login" element={signedIn ? <Navigate to="/dashboard" replace />
        : <App onAuthenticated={() => navigate('/dashboard', { replace: true })} />} />
      <Route path="/*" element={guard(<Workspace />)} />
    </Routes>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode><BrowserRouter><Root /></BrowserRouter></StrictMode>,
)
