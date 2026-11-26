// Reminders Centre: one honest place for the reminders this app can actually
// deliver. Browsers cannot send background notifications without a push
// service, so these appear while the app is open (as toasts or system notices).
import { useState } from 'react'
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { act } from '../lib/act-helper.js'
import { configuredReminders, dueReminders, markNotified } from '../lib/reminders.js'
import { todayISO } from '../lib/dates.js'
import { Badge, Btn, Card, EmptyState, useUI } from './ui.jsx'
import { BellRing, ArrowRight } from './icons.jsx'

export default function Reminders() {
  const store = useStore()
  const { go } = useApp()
  const { toast } = useUI()
  const [, refresh] = useState(0)
  const r = store.state.settings.reminders || {}
  const permission = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  const due = dueReminders(store.state)
  const configured = configuredReminders(store.state, todayISO())

  const requestPermission = async () => {
    try {
      const result = await Notification.requestPermission()
      toast(result === 'granted' ? 'System notifications enabled' : 'No system permission — reminders will appear as in-app notices',
        { tone: result === 'granted' ? 'success' : 'info' })
    } catch {
      toast('This browser does not allow notification permission requests.', { tone: 'error' })
    }
  }

  const testNotice = () => {
    const title = 'LifeOS reminder test'
    if (permission === 'granted') {
      try { new Notification(title, { body: 'This is a local test — nothing was sent anywhere.' }) }
      catch { toast('This is a local test — nothing was sent anywhere.', { tone: 'info' }) }
    } else {
      toast('This is a local test — nothing was sent anywhere.', { tone: 'info' })
    }
  }

  return (
    <div className="stack">
      <Card title="Reminders" sub="Gentle nudges from your own records. No push service, no tracking, no messages sent to anyone.">
        <p className="muted-sm">
          {r.enabled ? 'Reminders are on while this app is open.' : 'Reminders are off — turn them on below.'}
          {' '}When a browser tab is closed, nothing can be delivered; that is an honest browser limit, not a missing feature.
        </p>
        <div className="row gap wrap mt-sm">
          <Btn variant={r.enabled ? 'soft' : 'primary'} size="sm" onClick={() => act(store, 'setSetting', { reminders: { ...r, enabled: !r.enabled } })}>
            <BellRing size={15} /> {r.enabled ? 'Turn reminders off' : 'Turn reminders on'}
          </Btn>
          {permission === 'default' && <Btn variant="soft" size="sm" onClick={requestPermission}>Allow system notices</Btn>}
          <Btn variant="ghost" size="sm" onClick={testNotice}>Send a local test</Btn>
        </div>
        <p className="field-hint mt-sm">System permission: {permission === 'unsupported' ? 'not available here' : permission}. Test notices never leave this device.</p>
      </Card>

      <Card title="Due now" sub="Computed from records you entered.">
        {due.length ? (
          <div className="stack-sm">
            {due.map((d) => (
              <div key={d.id} className="row-between wrap gap">
                <span className="row gap-sm"><Badge tone="warn">Due</Badge><strong>{d.title}</strong></span>
                <Btn variant="ghost" size="sm" onClick={() => { markNotified(d.id); refresh((n) => n + 1); toast('Silenced for today', { tone: 'info' }) }}>
                  Silence for today
                </Btn>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="Nothing due right now" text="A free moment is a valid plan." />
        )}
      </Card>

      <Card title="What can remind you" sub="Only reminders you configured — from routines, habits, study dates, washes and sunscreen.">
        {configured.length ? (
          <div className="stack-sm">
            {configured.map((c) => (
              <div key={c.id} className="row-between wrap gap">
                <span className="row gap-sm wrap">
                  <strong>{c.title}</strong>
                  <span className="muted-sm">{c.time || 'time not set'}{c.detail ? ` · ${c.detail}` : ''}</span>
                </span>
                <Btn variant="ghost" size="sm" onClick={() => go(c.route)}>Open <ArrowRight size={13} /></Btn>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No reminders configured" text="Set a reminder time on a routine step or habit, or add a study deadline." />
        )}
      </Card>
    </div>
  )
}
