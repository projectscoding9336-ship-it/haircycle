// Profile: your identity, a quick way back through the welcome, and a safe
// way to remove the starter examples. No account, no cloud — just this browser.
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { act } from '../lib/act-helper.js'
import { Btn, Card, EmptyState, Field, TextInput, useUI } from './ui.jsx'
import { Download, Icon, User } from './icons.jsx'
import { exportJSON } from '../lib/persist.js'
import { todayISO } from '../lib/dates.js'

export default function Profile() {
  const store = useStore()
  const { go, openModal } = useApp()
  const { toast, confirm } = useUI()
  const s = store.state.settings
  const name = (s.displayName || '').trim()
  const initials = name
    ? name.split(/\s+/).slice(0, 2).map((w) => w[0].toUpperCase()).join('')
    : '✦'
  const examples =
    store.state.products.filter((p) => p.isExample === true).length +
    store.state.routines.filter((r) => r.isExample === true).length

  const downloadBackup = () => {
    const blob = new Blob([exportJSON(store.state)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `haircycle-life-backup-${todayISO()}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    toast('Backup downloaded — keep this file somewhere safe')
  }

  const removeExamples = async () => {
    const ok = await confirm({
      title: 'Remove the example items?',
      body: `This removes ${examples} starter product(s)/routine(s) marked as examples. Anything you created yourself is kept. This cannot be undone — export a backup first if you are unsure.`,
      confirmLabel: 'Remove examples',
      danger: true,
    })
    if (!ok) return
    act(store, 'clearExampleData')
    toast('Example items removed')
  }

  return (
    <div className="stack">
      <Card title="Your space" sub="This profile lives only in this browser.">
        <div className="profile-hero">
          <span className="profile-avatar" aria-hidden="true"><Icon icon={User} size={28} /></span>
          <div>
            <strong className="profile-name">{name || 'Friend'}</strong>
            <span className="muted-sm">{initials} · local-only profile</span>
          </div>
        </div>
        <Field label="Display name" hint="Used in the home-page greeting.">
          <TextInput
            value={s.displayName || ''}
            maxLength={40}
            placeholder="Friend"
            onChange={(e) => act(store, 'setSetting', { displayName: e.target.value })}
            aria-label="Display name"
          />
        </Field>
        <div className="row gap wrap mt-sm">
          <Btn variant="soft" size="sm" onClick={downloadBackup}><Download size={14} /> Backup</Btn>
          <Btn variant="ghost" size="sm" onClick={() => openModal('onboarding')}>Replay welcome</Btn>
          <Btn variant="ghost" size="sm" onClick={() => go('settings')}>All settings</Btn>
        </div>
      </Card>

      <Card title="Starter examples" sub="A few sample products and routines help a new journal get going. They are always optional.">
        {examples > 0 ? (
          <>
            <p className="muted-sm">{examples} example item(s) are still in your journal. Removing them never deletes your own records.</p>
            <Btn variant="ghost-danger" size="sm" onClick={removeExamples}>Remove example items…</Btn>
          </>
        ) : (
          <EmptyState
            title="No example items"
            text="Everything currently in your journal was added by you."
          />
        )}
      </Card>
    </div>
  )
}
