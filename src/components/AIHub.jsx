// AI destination: honest status plus ready-to-send questions built from the
// user's own records. The chat itself stays on the existing Assistant page.
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { act } from '../lib/act-helper.js'
import { todayISO } from '../lib/dates.js'
import { suggestPrompts, assistantHashFor } from '../lib/ai/suggestions.js'
import { configReadiness, resolveConfig } from '../lib/ai/config.js'
import { Badge, Btn, Card } from './ui.jsx'
import { ArrowRight, Lock, Settings, Shield, Sparkles } from './icons.jsx'

export default function AIHub() {
  const store = useStore()
  const { go } = useApp()
  const ai = store.state.ai || {}
  const readiness = configReadiness(resolveConfig(ai.provider || {}))
  const enabledCount = Object.values(ai.moduleAccess || {}).filter(Boolean).length
  const suggestions = ai.enabled === false ? [] : suggestPrompts(store.state, { today: todayISO() })

  return (
    <div className="stack">
      <Card title="AI assistant" sub="Optional, private and always under your control.">
        <p className="muted-sm">
          {readiness.mode === 'mock'
            ? 'Offline demo mode — answers are generated locally, with no network calls.'
            : readiness.mode === 'proxy'
              ? 'Connected through this site’s server-side proxy. Your key never enters the app bundle.'
              : 'Direct testing mode. Any session key stays in memory for this browser tab only.'}
        </p>
        <p className="muted-sm mt-sm">
          {ai.enabled === false ? 'The assistant is switched off.' : `It can read ${enabledCount} area(s) you have allowed. Every change you approve is logged.`}
        </p>
        <div className="row gap wrap mt-sm">
          <Btn variant="primary" size="sm" onClick={() => go('assistant')}><Sparkles size={15} /> Open chat <ArrowRight size={14} /></Btn>
          <Btn variant="soft" size="sm" onClick={() => go('settings')}><Settings size={15} /> AI settings</Btn>
          <Btn
            variant="ghost"
            size="sm"
            onClick={() => act(store, 'setAi', { enabled: ai.enabled === false })}
          >
            {ai.enabled === false ? 'Turn assistant on' : 'Turn assistant off'}
          </Btn>
        </div>
      </Card>

      <Card title="Things you could ask" sub="Built from your own records, right here on your device. Nothing is sent until you press send in chat.">
        {suggestions.length ? (
          <div className="stack-sm">
            {suggestions.map((s) => (
              <button
                key={s.id}
                type="button"
                className="ai-suggest"
                onClick={() => go(assistantHashFor(s.prompt))}
              >
                <span className="ai-suggest-top">
                  <Badge tone={s.severity === 'attention' ? 'warn' : 'soft'}>{s.area}</Badge>
                  <span className="muted-sm">Prepared locally</span>
                </span>
                <strong>{s.title}</strong>
                <span className="ai-suggest-cta">Ask about this <ArrowRight size={14} /></span>
              </button>
            ))}
          </div>
        ) : (
          <p className="muted-sm">Turn the assistant on to see suggestions based on your journal.</p>
        )}
      </Card>

      <Card title="Privacy by design">
        <ul className="stat-list">
          <li><span>API key in the app bundle</span><strong>Never</strong></li>
          <li><span>Conversations</span><strong>{ai.conversationRetention ? 'Saved in this browser' : 'This session only'}</strong></li>
          <li><span>Approved actions</span><strong>Redacted audit log</strong></li>
        </ul>
        <p className="muted-sm mt-sm"><Shield size={14} style={{ verticalAlign: '-2px' }} /> <Lock size={13} style={{ verticalAlign: '-2px' }} /> You can clear history and memories any time in AI settings.</p>
      </Card>
    </div>
  )
}
