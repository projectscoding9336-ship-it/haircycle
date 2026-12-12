import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { StoreProvider } from './store.jsx'
import { UIProvider } from './components/ui.jsx'
import { appearanceAttrs, applyAppearance } from './lib/appearance.js'
import { STORAGE_KEY } from './lib/model.js'
import './index.css'

// Apply the saved theme / text size / motion preference before first paint so
// nothing flashes the wrong way. Reads the raw stored settings (the React
// store has not started yet); falls back to the same defaults as lib/appearance.
try {
  const raw = localStorage.getItem(STORAGE_KEY)
  const settings = raw ? JSON.parse(raw)?.settings : null
  applyAppearance(
    document.documentElement,
    appearanceAttrs(settings || {}, {
      prefersDark: window.matchMedia('(prefers-color-scheme: dark)').matches,
      prefersReducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    }),
  )
} catch {
  document.documentElement.dataset.theme = 'light'
  document.documentElement.dataset.fontscale = 'standard'
  document.documentElement.dataset.motion = 'off'
  document.documentElement.dataset.anim = 'normal'
  document.documentElement.dataset.sound = 'off'
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <UIProvider>
      <StoreProvider>
        <App />
      </StoreProvider>
    </UIProvider>
  </React.StrictMode>,
)

// PWA: register the service worker (only in production builds or localhost).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline support unavailable — app still works online */
    })
  })
}
