// Settings: appearance, modules, dashboard layout, hair schedule, reminders,
// and a complete data & privacy section (export / import / erase).
import { useRef, useState } from 'react'
import { useStore } from '../store.jsx'
import { Badge, Btn, Card, CheckRow, Field, IconBtn, Modal, Segmented, Stepper, TextInput, useUI } from './ui.jsx'
import { Download, Lightbulb, Upload } from './icons.jsx'
import { act } from '../lib/act-helper.js'
import { APP_NAME, BACKUP_KEY, migrate, PREIMPORT_KEY, WIDGET_LABELS } from '../lib/model.js'
import { exportJSON, importJSON, eraseAll, readPreimport, snapshotBeforeImport, storedBytes } from '../lib/persist.js'
import { addDays, formatDate, todayISO } from '../lib/dates.js'
import { isStandalone } from './Shell.jsx'
import SettingsAi from './SettingsAi.jsx'

function WidgetsEditor() {
  const store = useStore()
  const widgets = store.state.settings.widgets
  return (
    <div className="stack-sm">
      {widgets.map((w, i) => (
        <div key={w.id} className="widget-row">
          <CheckRow checked={w.on} onChange={() => act(store, 'setWidgetOn', w.id, !w.on)}>
            {WIDGET_LABELS[w.id] || w.id}
          </CheckRow>
          <span className="row gap-sm">
            <IconBtn label="Move up" disabled={i === 0} onClick={() => act(store, 'moveWidget', w.id, -1)}>↑</IconBtn>
            <IconBtn label="Move down" disabled={i === widgets.length - 1} onClick={() => act(store, 'moveWidget', w.id, 1)}>↓</IconBtn>
          </span>
        </div>
      ))}
      <div>
        <Btn variant="ghost" size="sm" onClick={() => act(store, 'resetWidgets')}>Reset layout</Btn>
      </div>
    </div>
  )
}

function DataSection() {
  const store = useStore()
  const { toast, confirm } = useUI()
  const fileRef = useRef(null)
  const [eraseOpen, setEraseOpen] = useState(false)
  const [eraseText, setEraseText] = useState('')
  const state = store.state

  let hasMigrationBackup = false
  let hasPreimport = false
  try {
    hasMigrationBackup = !!localStorage.getItem(BACKUP_KEY)
    hasPreimport = !!localStorage.getItem(PREIMPORT_KEY)
  } catch {
    hasMigrationBackup = false
    hasPreimport = false
  }
  // readPreimport() checks the snapshot is real JSON before we offer it.
  const preimportUsable = hasPreimport && !!readPreimport()

  const download = (name, text) => {
    const blob = new Blob([text], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }

  const onExport = () => {
    download(`haircycle-life-backup-${todayISO()}.json`, exportJSON(state))
    toast('Backup downloaded')
  }

  const onImportFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const text = await file.text()
    const res = importJSON(text)
    if (!res.ok) {
      toast(res.error, { tone: 'error' })
      return
    }
    const d = res.state
    // Save a snapshot BEFORE anything is replaced. If storage is full we still
    // tell the user, so they can export manually instead of losing data.
    const snapOk = snapshotBeforeImport(state)
    const ok = await confirm({
      title: 'Replace your current data?',
      body: `The backup contains ${d.washes.length} wash record(s), ${d.tasks.length} task(s), ${d.habits.length} habit(s), ${d.study.items.length} study item(s) and ${d.journals.length} journal entr(ies). Your current data will be overwritten. ${
        snapOk
          ? 'A safety snapshot of your current data has been saved — you can download it from this page afterwards.'
          : 'WARNING: the safety snapshot could not be saved (browser storage may be full). Export a backup first if you are unsure.'
      }`,
      confirmLabel: 'Replace everything',
      danger: true,
    })
    if (!ok) return
    store.replace(res.state)
    toast(res.migrated ? 'Backup restored (and upgraded to the current version)' : 'Backup restored')
  }

  const counts = [
    ['Washes', state.washes.length],
    ['Products', state.products.length],
    ['Routines', state.routines.length],
    ['Tasks', state.tasks.length],
    ['Habits', state.habits.length],
    ['Goals', state.goals.length],
    ['Study items', state.study.items.length],
    ['Study sessions', state.study.sessions.length],
    ['Journal entries', state.journals.length],
  ]

  return (
    <Card title="Data & privacy" sub="Everything lives in this browser's local storage — local only, never uploaded.">
      <div className="counts-grid">
        {counts.map(([label, n]) => (
          <div key={label} className="mini-stat">
            <span className="stat-label">{label}</span>
            <strong>{n}</strong>
          </div>
        ))}
      </div>
      <p className="muted-sm mt-sm">Storage used: ~{Math.round(storedBytes() / 1024)} KB</p>

      <div className="row gap wrap mt-sm">
        <Btn variant="primary" size="sm" onClick={onExport}><Download size={15} /> Export backup (JSON)</Btn>
        <Btn variant="soft" size="sm" onClick={() => fileRef.current?.click()}><Upload size={15} /> Import backup</Btn>
        {hasMigrationBackup && (
          <Btn
            variant="ghost"
            size="sm"
            onClick={() => {
              try {
                const raw = localStorage.getItem(BACKUP_KEY)
                download(`haircycle-life-premigration-backup.json`, raw || '')
                toast('Pre-upgrade backup downloaded')
              } catch {
                toast('Backup not available', { tone: 'error' })
              }
            }}
          >
            Download pre-upgrade backup
          </Btn>
        )}
        {preimportUsable && (
          <Btn
            variant="ghost"
            size="sm"
            onClick={() => {
              download('haircycle-life-before-last-import.json', JSON.stringify(readPreimport(), null, 2))
              toast('Pre-import snapshot downloaded')
            }}
          >
            Download snapshot before last import
          </Btn>
        )}
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onImportFile} />
      </div>

      <ul className="stat-list mt-sm">
        <li><span>Sync between devices</span><strong>Not supported (local only)</strong></li>
        <li><span>Server / account</span><strong>None</strong></li>
        <li><span>Data leaves this device</span><strong>Never, unless you export</strong></li>
      </ul>
      <p className="muted-sm">
        To safeguard your history, export a backup now and then — the file can be re-imported on any device. Deleting your data is permanent:
        export first if you are unsure.
      </p>

      <div className="row-between mt-sm">
        <span className="muted-sm">Danger zone</span>
        <Btn variant="ghost-danger" size="sm" onClick={() => setEraseOpen(true)}>Erase all data…</Btn>
      </div>

      {eraseOpen && (
        <Modal
          title="Erase all data?"
          onClose={() => {
            setEraseOpen(false)
            setEraseText('')
          }}
          footer={
            <>
              <Btn variant="ghost" onClick={() => { setEraseOpen(false); setEraseText('') }}>Cancel</Btn>
              <Btn
                variant="danger"
                disabled={eraseText.trim().toUpperCase() !== 'DELETE'}
                onClick={() => {
                  eraseAll()
                  store.replace(migrate(null).state)
                  setEraseOpen(false)
                  setEraseText('')
                  toast('All data erased. Starting fresh.', { tone: 'info' })
                }}
              >
                Erase everything
              </Btn>
            </>
          }
        >
          <p>
            This permanently removes every wash record, product, routine, task, habit, goal, study item and journal entry from this browser.
            It cannot be undone.
          </p>
          <Field label='Type DELETE to confirm'>
            <TextInput value={eraseText} onChange={(e) => setEraseText(e.target.value)} placeholder="DELETE" autoComplete="off" />
          </Field>
        </Modal>
      )}
    </Card>
  )
}

function RemindersSection() {
  const store = useStore()
  const { toast } = useUI()
  const r = store.state.settings.reminders
  const supported = typeof window !== 'undefined' && 'Notification' in window
  const permission = supported ? Notification.permission : 'unsupported'

  const enable = async () => {
    if (r.enabled) {
      act(store, 'setSetting', { reminders: { ...r, enabled: false } })
      toast('Reminders turned off')
      return
    }
    let perm = 'default'
    if (supported && Notification.permission !== 'granted') {
      try {
        perm = await Notification.requestPermission()
      } catch {
        perm = 'default'
      }
    } else if (supported) {
      perm = Notification.permission
    }
    act(store, 'setSetting', { reminders: { ...r, enabled: true } })
    toast(
      perm === 'granted'
        ? 'Reminders on — system notifications enabled'
        : 'Reminders on — they will appear inside the app while it is open (system permission not granted)',
      { tone: 'info' },
    )
  }

  const test = () => {
    if (supported && Notification.permission === 'granted') {
      try {
        new Notification('HairCycle Life', { body: 'Test reminder — looks good!' })
        toast('Test notification sent')
      } catch {
        toast('Could not show a system notification here.', { tone: 'error' })
      }
    } else {
      toast('System notifications are not available — in-app reminders will be used instead.', { tone: 'info' })
    }
  }

  return (
    <Card title="Reminders" sub="Optional nudges for washes, routine steps, habits and study deadlines.">
      <CheckRow checked={!!r.enabled} onChange={enable}>
        {r.enabled ? 'Reminders are ON' : 'Enable reminders'}
      </CheckRow>
      <p className="muted-sm mt-sm">
        Honest limitations: reminders only fire <strong>while HairCycle Life is open</strong> (as system notifications if you allow them, or as
        in-app messages otherwise). Background delivery would need a push service, which this app does not use. Also check that your browser and
        phone allow notifications for this site — the OS can block them independently of the app.
      </p>
      <div className="row gap mt-sm">
        <Btn variant="soft" size="sm" onClick={test}>Send a test notification</Btn>
        <Badge tone={permission === 'granted' ? 'done' : 'soft'}>Permission: {permission}</Badge>
      </div>
    </Card>
  )
}

export default function Settings() {
  const store = useStore()
  const { toast } = useUI()
  const s = store.state.settings
  const next = s.nextWashDate

  const setModule = (id, on) => {
    act(store, 'setSetting', { modules: { ...s.modules, [id]: on } })
    toast(on ? `${id[0].toUpperCase() + id.slice(1)} module shown` : `${id[0].toUpperCase() + id.slice(1)} module hidden — your data is kept. None of it was deleted.`)
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-sub">Make {APP_NAME} yours — everything is optional and reversible.</p>
        </div>
      </header>

      <Card title="You">
        <Field label="Display name" hint="Used in your Home greeting. Stored only in this browser.">
          <TextInput
            value={s.displayName || ''}
            onChange={(e) => act(store, 'setSetting', { displayName: e.target.value })}
            placeholder="e.g. Aisha"
            maxLength={40}
          />
        </Field>
        <p className="field-hint">
          Your assistant's name is editable in the AI assistant settings below.
        </p>
      </Card>

      <Card title="Appearance">
        <Field label="Theme" hint="Light, dark, or follow your device setting.">
          <Segmented
            options={[
              { id: 'light', label: 'Light' },
              { id: 'dark', label: 'Dark' },
              { id: 'system', label: 'System' },
            ]}
            value={s.theme}
            onChange={(v) => act(store, 'setSetting', { theme: v })}
            ariaLabel="Theme"
          />
        </Field>
        <Field label="Text size" hint="Makes words bigger across the whole app. Icons stay the same size.">
          <Segmented
            options={[
              { id: 'standard', label: 'Standard' },
              { id: 'large', label: 'Large' },
              { id: 'xl', label: 'Extra large' },
            ]}
            value={s.fontScale || 'standard'}
            onChange={(v) => act(store, 'setSetting', { fontScale: v })}
            ariaLabel="Text size"
          />
        </Field>
      </Card>

      <Card title="Motion & sound" sub="Everything decorative is optional. Reduced motion always wins over animation.">
        <CheckRow
          checked={s.animationsEnabled !== false}
          onChange={() => act(store, 'setSetting', { animationsEnabled: s.animationsEnabled === false })}
          meta="Turning this off stops fades, floating, sparkles and celebrations. Buttons and focus feedback still work."
        >
          Screen animations
        </CheckRow>
        <Field label="Animation intensity" hint="Subtle keeps the same gentle character, just shorter and smaller.">
          <Segmented
            options={[
              { id: 'subtle', label: 'Subtle' },
              { id: 'normal', label: 'Normal' },
            ]}
            value={s.animationIntensity || 'normal'}
            onChange={(v) => act(store, 'setSetting', { animationIntensity: v })}
            ariaLabel="Animation intensity"
          />
        </Field>
        <Field label="Reduced motion" hint="Removes sliding, fading and floating. System follows your device setting.">
          <Segmented
            options={[
              { id: 'system', label: 'System' },
              { id: 'on', label: 'Reduce' },
              { id: 'off', label: 'Full' },
            ]}
            value={s.reducedMotion || 'system'}
            onChange={(v) => act(store, 'setSetting', { reducedMotion: v })}
            ariaLabel="Motion"
          />
        </Field>
        <CheckRow
          checked={s.soundEnabled === true}
          onChange={() => act(store, 'setSetting', { soundEnabled: s.soundEnabled !== true })}
          meta="Off by default. Plays one short local tone when you complete a task, habit or study item. No audio files, no network."
        >
          Sound effects
        </CheckRow>
      </Card>

      <Card title="3D Universe" sub="One optional world. The flat dashboard is always one tap away.">
        <CheckRow
          checked={s.universe3D !== false}
          onChange={() => act(store, 'setSetting', { universe3D: s.universe3D === false })}
          meta="Open the Explore Universe action from Home. When off, Home opens the calm 2D map."
        >
          Allow the 3D Universe
        </CheckRow>
      </Card>

      <Card title="Modules" sub="Turn sections you don't need off. Hair Care, Calendar, Home and Settings always stay on. Disabling a module never deletes its data.">
        <div className="stack-sm">
          <CheckRow checked={s.modules.skincare !== false} onChange={() => setModule('skincare', s.modules.skincare === false)}>
            Skincare module
          </CheckRow>
          <CheckRow checked={s.modules.study !== false} onChange={() => setModule('study', s.modules.study === false)}>
            Study planner
          </CheckRow>
          <CheckRow checked={s.modules.habits !== false} onChange={() => setModule('habits', s.modules.habits === false)}>
            Habits
          </CheckRow>
          <CheckRow checked={s.modules.goals !== false} onChange={() => setModule('goals', s.modules.goals === false)}>
            Goals & Insights
          </CheckRow>
        </div>
      </Card>

      <Card title="Home dashboard" sub="Show, hide and reorder widgets.">
        <WidgetsEditor />
      </Card>

      <Card title="Hair wash schedule" sub="A helper, not a rule. Your hair, your call.">
        <div className="row-between wrap gap">
          <Field label="Plan a wash every…">
            <Stepper
              value={s.washIntervalDays}
              min={1}
              max={30}
              suffix=" days"
              onChange={(v) => {
                act(store, 'setSetting', { washIntervalDays: v })
                toast(`Interval set to ${v} day(s) — next planned wash updated`)
              }}
            />
          </Field>
          <div className="mini-stat">
            <span className="stat-label">Next planned</span>
            <strong>{next ? formatDate(next) : '—'}</strong>
            {next && (
              <span className="row gap-sm mt-xs">
                <Btn variant="ghost" size="sm" onClick={() => act(store, 'setSetting', { nextWashDate: addDays(next, 1) })}>+1 day</Btn>
                <Btn variant="ghost" size="sm" onClick={() => act(store, 'setSetting', { nextWashDate: null })}>Clear</Btn>
              </span>
            )}
          </div>
        </div>
      </Card>

      <SettingsAi />

      <RemindersSection />
      <DataSection />

      <Card title="About">
        <ul className="stat-list">
          <li><span>App</span><strong>{APP_NAME}</strong></li>
          <li><span>Version</span><strong>2.0</strong></li>
          <li><span>Installed as app</span><strong>{isStandalone() ? 'Yes ✓' : 'Not yet'}</strong></li>
        </ul>
        {!isStandalone() && (
          <p className="muted-sm">
            <Lightbulb size={14} style={{ verticalAlign: '-2px' }} /> To install: in your browser menu, choose <em>Add to Home screen</em>.
            Installing gives faster loading and offline support.
          </p>
        )}
        <p className="fineprint mt-sm">
          {APP_NAME} stores your own observations and general care notes. It does not diagnose conditions and does not replace professional
          advice. For persistent or concerning symptoms, consult a qualified professional. This project is a personal journal — treat the
          numbers as information, not verdicts.
        </p>
      </Card>
    </div>
  )
}
