import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { StoreProvider } from './store.jsx'
import { UIProvider } from './components/ui.jsx'
import './index.css'

// Apply the saved theme before first paint to avoid a flash.
try {
  const raw = localStorage.getItem('haircycle:data:v1')
  const theme = raw ? JSON.parse(raw)?.settings?.theme : 'system'
  const dark = theme === 'dark' || (theme !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
} catch {
  document.documentElement.dataset.theme = 'light'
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
