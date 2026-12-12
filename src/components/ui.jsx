// Reusable UI kit: cards, buttons, inputs, modal (with focus trap), confirm
// dialogs and toasts. Everything here is functional, not decorative.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Icon, Info, Minus, Plus, Sparkles, X } from './icons.jsx'
import { ringOffset } from '../lib/progressRing.js'

const UICtx = createContext(null)
let toastSeq = 1

export function UIProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const [confirmState, setConfirmState] = useState(null)

  const toast = useCallback((message, opts = {}) => {
    const id = toastSeq++
    setToasts((t) => [...t, { id, message, tone: opts.tone || 'success' }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), opts.duration || 3400)
  }, [])

  const confirm = useCallback(
    (opts) =>
      new Promise((resolve) => {
        setConfirmState({
          title: opts.title || 'Are you sure?',
          body: opts.body || '',
          confirmLabel: opts.confirmLabel || 'Confirm',
          cancelLabel: opts.cancelLabel || 'Cancel',
          danger: !!opts.danger,
          resolve,
        })
      }),
    [],
  )

  const close = (value) => {
    if (confirmState) confirmState.resolve(value)
    setConfirmState(null)
  }

  return (
    <UICtx.Provider value={{ toast, confirm }}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`} role="status">
            <Icon icon={t.tone === 'error' ? AlertCircle : t.tone === 'info' ? Info : CheckCircle2} size={16} />
            {t.message}
          </div>
        ))}
      </div>
      {confirmState && (
        <Modal
          title={confirmState.title}
          onClose={() => close(false)}
          footer={
            <>
              <Btn variant="ghost" onClick={() => close(false)}>
                {confirmState.cancelLabel}
              </Btn>
              <Btn variant={confirmState.danger ? 'danger' : 'primary'} onClick={() => close(true)} data-autofocus>
                {confirmState.confirmLabel}
              </Btn>
            </>
          }
        >
          {confirmState.body && <p className="confirm-body">{confirmState.body}</p>}
        </Modal>
      )}
    </UICtx.Provider>
  )
}

export function useUI() {
  const v = useContext(UICtx)
  if (!v) throw new Error('useUI must be used inside UIProvider')
  return v
}

// ---------------------------------------------------------------- modal
export function Modal({ title, onClose, children, footer, wide = false }) {
  const ref = useRef(null)

  useEffect(() => {
    const node = ref.current
    const prevActive = document.activeElement
    const target =
      node.querySelector('[data-autofocus]') ||
      node.querySelector('input:not([type="hidden"]), textarea, select') ||
      node.querySelector('button')
    if (target) target.focus()

    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
        return
      }
      if (e.key !== 'Tab') return
      const els = Array.from(
        node.querySelectorAll('button, [href], input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])'),
      ).filter((el) => !el.disabled && el.offsetParent !== null)
      if (!els.length) return
      const idx = els.indexOf(document.activeElement)
      if (e.shiftKey && idx <= 0) {
        e.preventDefault()
        els[els.length - 1].focus()
      } else if (!e.shiftKey && idx === els.length - 1) {
        e.preventDefault()
        els[0].focus()
      }
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      if (prevActive && prevActive.focus) prevActive.focus()
    }
  }, [onClose])

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className={`modal ${wide ? 'modal-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={ref}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-head">
          <h2 className="modal-title">{title}</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-actions">{footer}</footer>}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- basics
// Keyboard accessibility: first tab stop jumps past navigation to #main.
export function SkipLink({ target = '#main', label = 'Skip to content' }) {
  return <a className="skip-link" href={target}>{label}</a>
}

export function Card({ title, sub, actions, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-head">
          <div>
            {title && <h2 className="card-title">{title}</h2>}
            {sub && <p className="card-sub">{sub}</p>}
          </div>
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  )
}

export function Btn({ variant = 'primary', size, block, children, ...rest }) {
  return (
    <button type="button" className={`btn btn-${variant}${size ? ` btn-${size}` : ''}${block ? ' btn-block' : ''}`} {...rest}>
      {children}
    </button>
  )
}

export function IconBtn({ label, children, className = '', ...rest }) {
  return (
    <button type="button" className={`btn-icon ${className}`} aria-label={label} title={label} {...rest}>
      {children}
    </button>
  )
}

export function Chip({ on, children, onClick, title }) {
  return (
    <button type="button" className={`chip ${on ? 'on' : ''}`} onClick={onClick} aria-pressed={on} title={title}>
      {children}
    </button>
  )
}

export function Segmented({ options, value, onChange, ariaLabel }) {
  return (
    <div className="seg" role="group" aria-label={ariaLabel}>
      {options.map((opt) => {
        const id = typeof opt === 'string' ? opt : opt.id
        const label = typeof opt === 'string' ? opt : opt.label
        return (
          <button key={id} type="button" className={`seg-btn ${value === id ? 'on' : ''}`} onClick={() => onChange(id)}>
            {label}
          </button>
        )
      })}
    </div>
  )
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

export function TextInput(props) {
  return <input className="input" {...props} />
}

export function TextArea(props) {
  return <textarea className="input textarea" rows={3} {...props} />
}

export function Select({ options, ...rest }) {
  return (
    <select className="input select" {...rest}>
      {options.map((o) => (
        <option key={o.id ?? o} value={o.id ?? o}>
          {o.label ?? o}
        </option>
      ))}
    </select>
  )
}

export function EmptyState({ icon, art = null, title, text, children }) {
  return (
    <div className="empty">
      {art ? (
        <div className="empty-art" aria-hidden="true">
          {art}
        </div>
      ) : typeof icon === 'string' || !icon ? (
        // Backward-compatible path: render a plain glyph in the icon bubble.
        <span className="empty-icon" aria-hidden="true">
          {icon || '·'}
        </span>
      ) : (
        <span className="empty-icon" aria-hidden="true">
          <Icon icon={icon} size={30} strokeWidth={1.6} />
        </span>
      )}
      {title && <h3 className="empty-title">{title}</h3>}
      {text && <p className="empty-text">{text}</p>}
      {children && <div className="empty-actions">{children}</div>}
    </div>
  )
}

export function Progress({ value, max = 100, tone = '' }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={`progress-bar ${tone}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

// Smooth SVG ring. Only stroke-dashoffset changes, so it stays cheap and can
// never push surrounding content around.
export function ProgressRing({ value, max = 100, size = 74 }) {
  const radius = 30
  const { pct, circumference, offset } = ringOffset(value, max, radius)
  return (
    <div
      className="progress-ring"
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label="Today's completion"
    >
      <svg viewBox="0 0 74 74" width={size} height={size} aria-hidden="true">
        <circle className="progress-ring-track" cx="37" cy="37" r={radius} />
        <circle
          className="progress-ring-value anim-fill"
          cx="37"
          cy="37"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 37 37)"
        />
      </svg>
      <span className="progress-ring-label"><strong>{pct}%</strong></span>
    </div>
  )
}

export function Badge({ tone = '', children }) {
  return <span className={`badge ${tone}`}>{children}</span>
}

export function Stepper({ value, onChange, min = 0, max = 99, suffix = '' }) {
  return (
    <div className="stepper">
      <button type="button" className="btn-icon" onClick={() => onChange(Math.max(min, value - 1))} aria-label="Decrease">
        −
      </button>
      <span className="stepper-value">
        {value}
        {suffix}
      </span>
      <button type="button" className="btn-icon" onClick={() => onChange(Math.min(max, value + 1))} aria-label="Increase">
        +
      </button>
    </div>
  )
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          className={`tab-pill ${value === t.id ? 'on' : ''}`}
          onClick={() => onChange(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

export function CheckRow({ checked, onChange, children, meta, className = '' }) {
  return (
    <label className={`check-row ${checked ? 'done' : ''} ${className}`}>
      <input type="checkbox" checked={!!checked} onChange={onChange} />
      <span className="checkmark" aria-hidden="true" />
      <span className="check-main">
        <span className="check-label">{children}</span>
        {meta && <span className="check-meta">{meta}</span>}
      </span>
    </label>
  )
}

export function Menu({ label = '⋯', children, ariaLabel = 'More actions' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDoc)
    return () => document.removeEventListener('pointerdown', onDoc)
  }, [open])
  return (
    <span className="menu" ref={ref}>
      <button type="button" className="btn-icon" aria-label={ariaLabel} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {label}
      </button>
      {open && (
        <div className="menu-pop" role="menu" onClick={() => setOpen(false)}>
          {children}
        </div>
      )}
    </span>
  )
}

export function MenuItem({ danger, children, ...rest }) {
  return (
    <button type="button" role="menuitem" className={`menu-item ${danger ? 'danger' : ''}`} {...rest}>
      {children}
    </button>
  )
}
