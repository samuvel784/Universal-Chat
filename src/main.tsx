import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// A deploy replaces the hashed chunks that lazy routes import. A tab that was
// opened before the deploy can then fail to fetch its old chunk and render a
// blank page. Reload once (at most every minute) so the tab picks up the new
// build instead of staying white.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()
  try {
    const last = Number(sessionStorage.getItem('chunk-reload-at') ?? 0)
    if (Date.now() - last < 60_000) return
    sessionStorage.setItem('chunk-reload-at', String(Date.now()))
  } catch {
    // Storage can be unavailable; a reload is still the right recovery.
  }
  window.location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
