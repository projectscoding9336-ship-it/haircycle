// App shell: collapsible desktop sidebar, mobile top bar + bottom navigation,
// "More" sheet, and the global quick-add menu.
import { useMemo, useState } from 'react'
import { destinationForRoute, MOBILE_TABS, tabForRoute, useApp, VISIBLE_DESTINATIONS, VISIBLE_NAV } from '../appctx.js'
import { useStore } from '../store.jsx'
import { act } from '../lib/act-helper.js'
import { Modal, SkipLink } from './ui.jsx'
import {
  CheckSquare, Droplets, FlaskConical, Flower2, Icon, Lightbulb, Menu, Moon,
  PanelLeft, PanelLeftClose, Plus, Repeat, Sparkles, Sun, Timer,
} from './icons.jsx'

export const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true)

const QUICK_ACTIONS = [
  { id: 'assistant', icon: Sparkles, label: 'Ask the assistant', route: 'assistant' },
  { id: 'wash', icon: Droplets, label: 'Log a wash', modal: 'wash' },
  { id: 'task', icon: CheckSquare, label: 'Add a task', modal: 'task' },
  { id: 'product', icon: FlaskConical, label: 'Record a product', modal: 'product' },
  { id: 'timer', icon: Timer, label: 'Start study session', modal: 'timer' },
  { id: 'habits', icon: Repeat, label: 'Complete a habit', modal: 'habits-quick' },
]

function ThemeToggle({ compact = false }) {
  const store = useStore()
  const theme = store.state.settings.theme
  const isDark =
    theme === 'dark' ||
    (theme === 'system' && typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  return (
    <button
      type="button"
      className={`btn ghost theme-toggle ${compact ? 'compact' : ''}`}
      onClick={() => act(store, 'setSetting', { theme: isDark ? 'light' : 'dark' })}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title="Toggle light / dark theme"
    >
      <Icon icon={isDark ? Sun : Moon} size={17} /> {!compact && <span>Theme</span>}
    </button>
  )
}

export default function Shell({ children }) {
  const { route, go, openModal } = useApp()
  const store = useStore()
  const [moreOpen, setMoreOpen] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)
  const collapsed = store.state.settings.sidebarCollapsed
  const nav = useMemo(() => VISIBLE_NAV(store.state), [store.state])
  const dests = useMemo(() => VISIBLE_DESTINATIONS(store.state), [store.state])
  const activeDest = destinationForRoute(route)

  const onNav = (id) => {
    go(id)
    setMoreOpen(false)
  }

  const activeTab = tabForRoute(route)

  return (
    <div className={`shell ${collapsed ? 'collapsed' : ''}`}>
      {/* Keyboard users can jump straight to the page content. */}
      <SkipLink />
      {/* ---------- desktop sidebar ---------- */}
      <aside className="sidebar" aria-label="Main navigation">
        <div className="side-brand">
          <span className="brand-mark" aria-hidden="true"><Icon icon={Flower2} size={19} /></span>
          {!collapsed && (
            <div className="brand-text">
              <span className="brand-name">HairCycle Life</span>
              <span className="brand-tag">your gentle routine journal</span>
            </div>
          )}
        </div>
        <nav className="side-nav" aria-label="LifeOS destinations">
          {dests.map((d) => {
            const active = activeDest === d.id
            return (
              <div key={d.id} className="dest-group">
                <button
                  type="button"
                  className={`side-item ${active ? 'on' : ''}`}
                  onClick={() => onNav(d.primary)}
                  title={d.label}
                  aria-current={active ? 'page' : undefined}
                >
                  <span className="side-icon" aria-hidden="true"><Icon icon={d.icon} size={18} /></span>
                  {!collapsed && <span className="side-label">{d.label}</span>}
                </button>
                {active && !collapsed && (
                  <div className="side-subnav">
                    {d.pages.map((pageId) => {
                      const p = nav.find((n) => n.id === pageId)
                      if (!p) return null
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className={`side-subitem ${route === p.id ? 'on' : ''}`}
                          onClick={() => onNav(p.id)}
                          aria-current={route === p.id ? 'page' : undefined}
                        >
                          {p.label}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </nav>
        <div className="side-footer">
          <button type="button" className="btn btn-primary btn-block" onClick={() => setQuickOpen(true)}>
            <Icon icon={Plus} size={17} /> Quick add
          </button>
          <ThemeToggle />
          <button
            type="button"
            className="btn ghost side-collapse"
            onClick={() => act(store, 'setSetting', { sidebarCollapsed: !collapsed })}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <Icon icon={collapsed ? PanelLeft : PanelLeftClose} size={17} /> {!collapsed && <span>Collapse</span>}
          </button>
        </div>
      </aside>

      {/* ---------- mobile top bar ---------- */}
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark small" aria-hidden="true"><Icon icon={Flower2} size={16} /></span>
          <span className="brand-name">HairCycle Life</span>
        </div>
        <div className="topbar-actions">
          <button type="button" className="btn ghost topbar-all" onClick={() => setMoreOpen(true)} aria-label="All sections" title="All sections">
            <Icon icon={Menu} size={18} />
          </button>
          <ThemeToggle compact />
          <button type="button" className="btn btn-primary topbar-cta" onClick={() => setQuickOpen(true)}>
            <Icon icon={Plus} size={19} />
            <span className="sr-only">Quick add</span>
          </button>
        </div>
      </header>

      {/* ---------- content ---------- */}
      <main className="main" id="main" tabIndex={-1}>{children}</main>

      {/* ---------- floating assistant quick access (every module) ---------- */}
      {route !== 'assistant' && store.state.ai?.enabled && (
        <button
          type="button"
          className="assistant-fab"
          onClick={() => go('assistant')}
          aria-label={`Ask ${store.state.ai?.assistantName || 'Lumi'}, your assistant`}
          title={`Ask ${store.state.ai?.assistantName || 'Lumi'}`}
        >
          <Icon icon={Sparkles} size={22} />
        </button>
      )}

      {/* ---------- mobile bottom nav ---------- */}
      <nav className="tabbar" aria-label="Main navigation">
        {MOBILE_TABS.map((t) => {
          if (t.action === 'quick-add') {
            return (
              <button key={t.id} type="button" className="tab tab-add" onClick={() => setQuickOpen(true)} aria-label="Quick add">
                <span className="tab-add-circle" aria-hidden="true"><Icon icon={Plus} size={24} /></span>
                <span className="tab-label">{t.label}</span>
              </button>
            )
          }
          const active = activeTab === t.id
          return (
            <button
              key={t.id}
              type="button"
              className={`tab ${active ? 'on' : ''}`}
              onClick={() => onNav(t.route)}
              aria-current={active ? 'page' : undefined}
            >
              <span className="tab-icon" aria-hidden="true"><Icon icon={t.icon} size={19} /></span>
              <span className="tab-label">{t.label}</span>
            </button>
          )
        })}
      </nav>

      {/* ---------- More sheet ---------- */}
      {moreOpen && (
        <Modal title="All sections" onClose={() => setMoreOpen(false)}>
          <div className="stack-sm">
            {dests.map((d) => {
              const active = activeDest === d.id
              return (
                <div key={d.id} className="more-group">
                  <button
                    type="button"
                    className={`more-item ${active ? 'on' : ''}`}
                    onClick={() => onNav(d.primary)}
                    aria-current={active ? 'page' : undefined}
                  >
                    <span className="more-icon" aria-hidden="true"><Icon icon={d.icon} size={20} /></span>
                    <span>{d.label}</span>
                  </button>
                  <div className="more-subnav">
                    {d.pages.map((pageId) => {
                      const p = nav.find((n) => n.id === pageId)
                      if (!p) return null
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className={`more-subitem ${route === p.id ? 'on' : ''}`}
                          onClick={() => onNav(p.id)}
                          aria-current={route === p.id ? 'page' : undefined}
                        >
                          {p.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
          {!isStandalone() && (
            <p className="hint install-hint">
              <Lightbulb size={14} style={{ verticalAlign: '-2px' }} /> Tip: in your browser menu, choose{' '}
              <em>Add to Home screen</em> to install HairCycle Life as an app.
            </p>
          )}
        </Modal>
      )}

      {/* ---------- Quick add ---------- */}
      {quickOpen && (
        <Modal title="Quick add" onClose={() => setQuickOpen(false)}>
          <div className="quick-list">
            {QUICK_ACTIONS.map((q) => (
              <button
                key={q.id}
                type="button"
                className="quick-item"
                onClick={() => {
                  setQuickOpen(false)
                  if (q.route) {
                    go(q.route)
                    return
                  }
                  if (q.modal === 'wash') go('hair')
                  if (q.modal === 'timer') go('study')
                  openModal(q.modal)
                }}
              >
                <span className="quick-icon" aria-hidden="true"><Icon icon={q.icon} size={19} /></span>
                <span>{q.label}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}
