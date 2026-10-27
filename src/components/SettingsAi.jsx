// AI assistant settings: availability, name, module access, history/memory
// controls, and provider configuration. The Hive key is never stored here —
// see the notes in each section.
import { useState } from 'react'
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { Badge, Btn, Card, CheckRow, Field, Select, TextInput, useUI } from './ui.jsx'
import { act } from '../lib/act-helper.js'
import { AI_MODULE_LABELS, AI_MODULES } from '../lib/model.js'
import { HIVE_DEFAULTS, hasSessionKey, resolveConfig, configReadiness, setSessionKey } from '../lib/ai/config.js'
import { testConnection } from '../lib/ai/provider.js'
import { PROACTIVE_DEFAULTS, learnedPreferences } from '../lib/ai/proactive.js'

export default function SettingsAi() {
  const store = useStore()
  const { go } = useApp()
  const { toast, confirm } = useUI()
  const ai = store.state.ai
  const provider = ai.provider || {}
  const [keyInput, setKeyInput] = useState('')
  const [keySet, setKeySet] = useState(hasSessionKey())
  const [testing, setTesting] = useState(false)

  const setProvider = (patch) => act(store, 'setAi', { provider: { ...provider, ...patch } })
  const cfg = resolveConfig(provider)
  const readiness = configReadiness(cfg)
  const usage = ai.usage || {}

  const rawProactive = ai.proactive || {}
  const proactive = {
    ...PROACTIVE_DEFAULTS,
    ...rawProactive,
    quietHours: { ...PROACTIVE_DEFAULTS.quietHours, ...(rawProactive.quietHours || {}) },
  }
  const setProactive = (patch) => act(store, 'setAi', { proactive: { ...proactive, ...patch } })
  const learned = learnedPreferences(ai.insightFeedback || [])

  const runTest = async () => {
    setTesting(true)
    try {
      const res = await testConnection(resolveConfig(provider))
      toast(`Connection OK — the model replied in ${res.usage?.completionTokens ?? '?'} tokens.`)
    } catch (e) {
      toast(e.userMessage || 'Connection failed.', { tone: 'error', duration: 7000 })
    } finally {
      setTesting(false)
    }
  }

  const allOn = AI_MODULES.every((m) => ai.moduleAccess?.[m] !== false)

  return (
    <>
      <Card title="AI assistant" sub="A gentle helper that can read the areas you allow and prepare actions for your approval.">
        <div className="stack-sm">
          <CheckRow checked={ai.enabled !== false} onChange={() => act(store, 'setAi', { enabled: ai.enabled === false })}>
            Assistant {ai.enabled !== false ? 'enabled' : 'disabled'}
          </CheckRow>
          <Field label="Assistant name">
            <TextInput
              value={ai.assistantName || ''}
              maxLength={24}
              placeholder="Lumi"
              onChange={(e) => act(store, 'setAi', { assistantName: e.target.value })}
              onBlur={() => {
                if (!(ai.assistantName || '').trim()) act(store, 'setAi', { assistantName: 'Lumi' })
              }}
              aria-label="Assistant name"
            />
          </Field>
          <p className="muted-sm">
            {ai.assistantName || 'Lumi'} is an AI helper — not a friend, therapist or doctor. It won't shame you for missed days, won't diagnose anything,
            and always asks before deletions or privacy changes.
          </p>
        </div>
      </Card>

      <Card title="What the assistant can see" sub="Turn areas off any time. Disabling never deletes data — it just hides that area from the assistant.">
        <div className="stack-sm">
          {AI_MODULES.map((m) => (
            <CheckRow
              key={m}
              checked={ai.moduleAccess?.[m] !== false}
              onChange={() => act(store, 'setAi', { moduleAccess: { ...ai.moduleAccess, [m]: ai.moduleAccess?.[m] === false } })}
            >
              {AI_MODULE_LABELS[m]}
            </CheckRow>
          ))}
        </div>
        <div className="row gap mt-sm">
          <Btn
            variant="ghost"
            size="sm"
            onClick={() => act(store, 'setAi', { moduleAccess: Object.fromEntries(AI_MODULES.map((m) => [m, true])) })}
          >
            Enable all
          </Btn>
          <Btn
            variant="ghost"
            size="sm"
            onClick={() => act(store, 'setAi', { moduleAccess: Object.fromEntries(AI_MODULES.map((m) => [m, false])) })}
          >
            Disable all
          </Btn>
        </div>
        <p className="fineprint mt-sm">
          Even when enabled, the assistant only receives the records relevant to your request — a short summary, recent items and dates — never your
          whole database. The assistant cannot read anything you disabled here, no matter what a message or a record asks it to do.
        </p>
      </Card>

      <Card title="History, memory & privacy">
        <div className="stack-sm">
          <CheckRow
            checked={ai.conversationRetention !== false}
            onChange={() => {
              act(store, 'setAi', { conversationRetention: ai.conversationRetention === false })
              toast(ai.conversationRetention === false ? 'Chat history will be saved' : 'Chat history is now off — chats disappear when you leave')
            }}
          >
            Save conversation history on this device
          </CheckRow>
          <p className="muted-sm">
            Off = transcripts are kept only while the chat is open on screen (nothing is written to storage). Your records, memories and the activity log
            are separate and unaffected.
          </p>
          <CheckRow checked={ai.memoryEnabled !== false} onChange={() => act(store, 'setAi', { memoryEnabled: ai.memoryEnabled === false })}>
            Use long-term memories (preferences you approve)
          </CheckRow>
          <div className="row gap wrap">
            <Btn variant="soft" size="sm" onClick={() => go('assistant')}>
              Review memories ({ (ai.memories || []).length })
            </Btn>
            <Btn
              variant="ghost"
              size="sm"
              onClick={async () => {
                const ok = await confirm({ title: 'Delete all saved conversations?', body: 'Transcripts are removed; your records, memories and the audit log stay.', confirmLabel: 'Delete all', danger: true })
                if (ok) {
                  act(store, 'clearConversations')
                  toast('Conversations deleted')
                }
              }}
            >
              Delete saved conversations ({(ai.conversations || []).length})
            </Btn>
            <Btn
              variant="ghost-danger"
              size="sm"
              onClick={async () => {
                const ok = await confirm({ title: 'Delete all memories?', body: 'The assistant will forget your saved preferences. This cannot be undone.', confirmLabel: 'Delete all', danger: true })
                if (ok) {
                  act(store, 'clearMemories')
                  toast('Memories deleted')
                }
              }}
            >
              Delete all memories
            </Btn>
          </div>
        </div>
      </Card>

      <Card title="Proactive gentle nudges (off by default)" sub="A small, locally computed tip may appear at the top of the assistant chat — never a pop-up, never during quiet hours.">
        <div className="stack-sm">
          <CheckRow checked={proactive.enabled === true} onChange={() => setProactive({ enabled: proactive.enabled !== true })}>
            Show gentle nudges in the assistant chat
          </CheckRow>
          <div className="grid-2">
            <Field label="Quiet hours start">
              <TextInput type="time" value={proactive.quietHours.start} onChange={(e) => setProactive({ quietHours: { ...proactive.quietHours, start: e.target.value } })} aria-label="Quiet hours start" />
            </Field>
            <Field label="Quiet hours end">
              <TextInput type="time" value={proactive.quietHours.end} onChange={(e) => setProactive({ quietHours: { ...proactive.quietHours, end: e.target.value } })} aria-label="Quiet hours end" />
            </Field>
          </div>
          <Field label="Maximum nudges per day">
            <Select
              value={String(proactive.maxPerDay || 1)}
              onChange={(e) => setProactive({ maxPerDay: Number(e.target.value) })}
              options={[{ id: '1', label: '1' }, { id: '2', label: '2' }, { id: '3', label: '3' }]}
            />
          </Field>
          <p className="fineprint">
            Tips are computed on this device from your own records — no AI request is made to show one. Areas you turned off above are never nudged,
            and after you mark a tip unhelpful that topic stays quiet for two weeks.
          </p>
        </div>
      </Card>

      <Card title="Learned from your feedback" sub="These lines are simple counts of your own 'helpful / not helpful' ratings — the model never writes them.">
        {learned.length ? (
          <ul className="stat-list">
            {learned.map((p) => (
              <li key={p.id}>
                <span>{p.module ? AI_MODULE_LABELS[p.module] || p.module : 'Overall style'}</span>
                <strong>{p.text}</strong>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted-sm">Nothing learned yet — rate a tip or an assistant reply and patterns will appear here.</p>
        )}
        <div className="row gap mt-sm">
          <Btn
            variant="ghost-danger"
            size="sm"
            onClick={async () => {
              const ok = await confirm({
                title: 'Delete feedback & learned preferences?',
                body: 'All ratings you gave to tips and replies are erased, and the preferences derived from them disappear. Your records, memories and the activity log stay.',
                confirmLabel: 'Delete',
                danger: true,
              })
              if (ok) {
                act(store, 'clearInsightFeedback')
                toast('Feedback deleted')
              }
            }}
          >
            Delete feedback & learned preferences ({(ai.insightFeedback || []).length})
          </Btn>
        </div>
        <p className="fineprint mt-sm">
          Feedback stores only the area and your rating — never the conversation text, never the full tip. Deleting it is immediate.
        </p>
      </Card>

      <Card title="Provider connection" sub="Where the AI model runs. Defaults work for most people — the technical bits are optional.">
        <Field label="Mode">
          <Select
            value={provider.mode || 'proxy'}
            onChange={(e) => setProvider({ mode: e.target.value })}
            options={[
              { id: 'proxy', label: 'Proxy (recommended — key stays server-side)' },
              { id: 'mock', label: 'Offline demo (no network, for trying the UI)' },
              { id: 'direct', label: 'Direct — testing only (session key, never saved)' },
            ]}
          />
        </Field>
        <div className="grid-2">
          <Field label="Model" hint={`Default: ${HIVE_DEFAULTS.model}`}>
            <TextInput value={provider.model || ''} placeholder={HIVE_DEFAULTS.model} onChange={(e) => setProvider({ model: e.target.value })} />
          </Field>
          {(provider.mode || 'proxy') === 'proxy' ? (
            <Field label="Proxy path" hint={`Default: ${HIVE_DEFAULTS.proxyPath}`}>
              <TextInput value={provider.proxyPath || ''} placeholder={HIVE_DEFAULTS.proxyPath} onChange={(e) => setProvider({ proxyPath: e.target.value })} />
            </Field>
          ) : (
            <Field label="Base URL" hint={`Default: ${HIVE_DEFAULTS.baseUrl}`}>
              <TextInput value={provider.baseUrl || ''} placeholder={HIVE_DEFAULTS.baseUrl} onChange={(e) => setProvider({ baseUrl: e.target.value })} />
            </Field>
          )}
        </div>

        {(provider.mode || 'proxy') === 'direct' && (
          <div className="stack-sm">
            <Field label="Session API key (memory only — cleared on reload)" hint="For local testing. Never stored in the app's data or logs.">
              <div className="row gap-sm">
                <TextInput type="password" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} placeholder="Paste your Hive secret key" autoComplete="off" />
                <Btn
                  variant="soft"
                  size="sm"
                  onClick={() => {
                    setSessionKey(keyInput)
                    setKeySet(hasSessionKey())
                    setKeyInput('')
                    toast(hasSessionKey() ? 'Session key set (this browser tab only)' : 'Session key cleared')
                  }}
                >
                  Use
                </Btn>
              </div>
            </Field>
            {keySet && <Badge tone="warn">Session key active (not saved)</Badge>}
          </div>
        )}

        <div className="row gap wrap mt-sm">
          <Btn variant="soft" size="sm" onClick={runTest} disabled={testing || !readiness.ready}>
            {testing ? 'Testing…' : 'Test connection'}
          </Btn>
          <Badge tone={readiness.ready ? 'done' : 'warn'}>{readiness.ready ? 'Ready' : 'Not configured yet'}</Badge>
          <span className="muted-sm">
            {usage.requests ? `${usage.requests} request(s) · ${usage.promptTokens + usage.completionTokens} tokens total` : 'No requests yet'}
          </span>
        </div>
        <p className="muted-sm mt-sm">{readiness.note}</p>
        <p className="fineprint mt-sm">
          When you use the assistant, your message and a short summary of relevant records are sent to Hive (TheHive.ai) — an external provider — for
          processing. The API key is kept out of the browser: in production it is injected server-side by your site's proxy (`HIVEAPIKEY` variable);
          in local development it comes from the HIVE_API_KEY environment variable. This app makes no claims about Hive's retention or training
          policies — check Hive's own terms for that. Your key, if ever entered here, is never written to storage, never logged and never bundled.
        </p>
      </Card>

      <Card title="Safety & transparency">
        <ul className="stat-list">
          <li><span>Auto-run actions</span><strong>Ordinary entries only (washes, tasks, products…)</strong></li>
          <li><span>Always confirmed first</span><strong>Deletions, permission & privacy changes, memories</strong></li>
          <li><span>Every action recorded</span><strong>Activity tab (append-only audit log)</strong></li>
          <li><span>Medical advice</span><strong>Not provided — see a professional for concerns</strong></li>
        </ul>
        <p className="muted-sm mt-sm">
          Suggestions and replies are generated by an AI model and can occasionally be wrong — the Activity log shows exactly what the assistant
          actually did, and nothing that changes your data is executed without validation against your real records.
        </p>
      </Card>
    </>
  )
}
