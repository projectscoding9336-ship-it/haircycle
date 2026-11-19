// First-run welcome. Shown once on a brand-new profile; it collects a name,
// lets the user switch modules off, and explains local-only storage. Nothing is
// uploaded and no records are changed unless the user explicitly asks.
import { useState } from 'react'
import { useStore } from '../store.jsx'
import { act } from '../lib/act-helper.js'
import { ArtSprout } from './Art.jsx'
import { Btn, CheckRow, Field, Modal, TextInput } from './ui.jsx'

const MODULE_CHOICES = [
  { id: 'skincare', label: 'Skincare' },
  { id: 'study', label: 'Study planner' },
  { id: 'habits', label: 'Habits' },
  { id: 'goals', label: 'Goals & insights' },
]

export default function Onboarding({ onDone }) {
  const store = useStore()
  const s = store.state.settings
  const [name, setName] = useState(s.displayName || '')
  const [keepExamples, setKeepExamples] = useState(true)
  const exampleCount =
    store.state.products.filter((p) => p.isExample === true).length +
    store.state.routines.filter((r) => r.isExample === true).length

  const finish = (apply) => {
    if (apply) {
      act(store, 'setSetting', { displayName: name.trim() || '' })
      if (!keepExamples) act(store, 'clearExampleData')
    }
    act(store, 'completeOnboarding')
    onDone()
  }

  return (
    <Modal
      title="Welcome to your LifeOS"
      onClose={() => finish(false)}
      wide
      footer={
        <>
          <Btn variant="ghost" onClick={() => finish(false)}>Maybe later</Btn>
          <Btn variant="primary" data-autofocus onClick={() => finish(true)}>Get started</Btn>
        </>
      }
    >
      <div className="welcome">
        <div className="welcome-intro">
          <ArtSprout size={92} />
          <div>
            <p className="welcome-lead">A calm place for your hair, skin, study, habits and goals — all in one gentle routine journal.</p>
            <p className="muted-sm">Everything you enter stays in this browser. No account, no tracking, nothing uploaded. You can export a backup any time from Settings.</p>
          </div>
        </div>

        <Field label="What should we call you?" hint="Only used in the greeting on your home page. Leave blank if you prefer.">
          <TextInput
            value={name}
            maxLength={40}
            placeholder="Friend"
            onChange={(e) => setName(e.target.value)}
            aria-label="Your name"
          />
        </Field>

        <div className="welcome-modules">
          <span className="field-label">Sections to show</span>
          {MODULE_CHOICES.map((m) => (
            <CheckRow
              key={m.id}
              checked={s.modules?.[m.id] !== false}
              onChange={() => act(store, 'setSetting', {
                modules: { ...s.modules, [m.id]: s.modules?.[m.id] === false },
              })}
              meta="You can change this later in Settings."
            >
              {m.label}
            </CheckRow>
          ))}
        </div>

        {exampleCount > 0 && (
          <CheckRow checked={keepExamples} onChange={() => setKeepExamples(!keepExamples)}>
            Keep the {exampleCount} example products & routines
          </CheckRow>
        )}
        <p className="field-hint">Examples are clearly marked and can be removed any time from Profile — your own records are never touched.</p>
      </div>
    </Modal>
  )
}
