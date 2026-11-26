// The AI assistant screen: chat with structured proposal forms, sensitive
// action confirmations, an append-only activity log, and memory controls.
// All execution goes through lib/ai/orchestrator.js — this component only
// renders state and asks the orchestrator to do things.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store.jsx'
import { useApp } from '../appctx.js'
import { Badge, Btn, Card, CheckRow, Chip, EmptyState, Field, IconBtn, Select, Tabs, TextInput, useUI } from './ui.jsx'
import { ArtAssistant } from './Art.jsx'
import { AlertTriangle, Download, FileText, Heart, Icon, Lock, Plus, Shield, Sparkles, Square, ThumbsDown, ThumbsUp, Trash2, Wand2, X } from './icons.jsx'
import { act } from '../lib/act-helper.js'
import * as A from '../lib/actions.js'
import { uid } from '../lib/id.js'
import { formatDate } from '../lib/dates.js'
import { configReadiness, resolveConfig } from '../lib/ai/config.js'
import { runTurn, confirmPending, denyPending, executeValidated, createPendingFromProposal, cancelProposal } from '../lib/ai/orchestrator.js'
import { validateProposal } from '../lib/ai/proposal.js'
import { guessModule } from '../lib/ai/context.js'
import { dueInsight, recordInsightFeedback, recordInsightShown, setMessageFeedback as setMessageFbLocal } from '../lib/ai/proactive.js'
import { AI_MODULE_LABELS } from '../lib/model.js'

const TABS = [
  { id: 'chat', label: 'Chat' },
  { id: 'activity', label: 'Activity' },
  { id: 'memories', label: 'Memories' },
]

const SUGGESTIONS = [
  'Summarize my progress this month',
  'Log my hair wash today',
  'Plan a revision session for tomorrow',
  'Create a daily reading habit',
  'How are my habits doing?',
  'What if I move my wash two days later?',
  'Can my deadlines fit in the next 3 days?',
]

const MODULE_SHORT = {
  hair: 'Hair', skincare: 'Skin', study: 'Study', habits: 'Habits', goals: 'Goals',
  calendar: 'Calendar', products: 'Products', routines: 'Routines', journal: 'Journal', settings: 'Settings',
}

function timeLabel(ts) {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

function Message({ m, streaming, onStop, onRate, onFollowUp, fbStage }) {
  const isUser = m.role === 'user'
  const isNote = m.role === 'note'
  if (isNote) {
    return (
      <div className="chat-note">
        <span>{m.text}</span>
      </div>
    )
  }
  const showFb = !isUser && m.role === 'assistant' && !streaming && !!onRate
  return (
    <div className={`bubble-row ${isUser ? 'me' : 'ai'}`}>
      <div className={`bubble ${isUser ? 'me' : 'ai'} ${streaming ? 'streaming' : ''}`}>
        <span className="bubble-text">{m.text}</span>
        {streaming && <span className="caret" aria-hidden="true" />}
        {streaming && onStop && (
          <button type="button" className="btn-mini stop-btn" onClick={onStop}>
            <Icon icon={Square} size={12} strokeWidth={2.5} /> Stop
          </button>
        )}
      </div>
      <span className="bubble-time">{timeLabel(m.ts)}</span>
      {showFb && (
        <div className="msg-fb">
          {!m.fb ? (
            <>
              <span className="muted-sm">Was this helpful?</span>
              <button type="button" className="fb-btn" onClick={() => onRate(m, 'helpful')}>
                <ThumbsUp size={12} /> Helpful
              </button>
              <button type="button" className="fb-btn" onClick={() => onRate(m, 'partly')}>
                Partly
              </button>
              <button type="button" className="fb-btn" onClick={() => onRate(m, 'not_helpful')}>
                <ThumbsDown size={12} /> Not helpful
              </button>
            </>
          ) : m.fb.followUp ? (
            <span className="muted-sm">
              Noted — thank you ({m.fb.followUp === 'resolved' ? 'glad it helped' : m.fb.followUp === 'remains' ? 'still open, I\'ll adjust' : 'you changed something'}).
            </span>
          ) : fbStage === m.id ? (
            <>
              <span className="muted-sm">Thanks — is it handled now?</span>
              <button type="button" className="fb-btn" onClick={() => onFollowUp(m, 'resolved')}>
                Resolved
              </button>
              <button type="button" className="fb-btn" onClick={() => onFollowUp(m, 'remains')}>
                Still remains
              </button>
              <button type="button" className="fb-btn" onClick={() => onFollowUp(m, 'changed')}>
                I changed something
              </button>
            </>
          ) : (
            <span className="muted-sm">Thanks — noted.</span>
          )}
        </div>
      )}
    </div>
  )
}

// Renders a form for the fields the model couldn't fill — user completes them.
function MissingFieldsForm({ proposal, onChange }) {
  const { missing } = proposal
  return (
    <div className="stack-sm">
      {missing.map((fld) => {
        const set = (v) => onChange(fld.key, v)
        if (fld.kind === 'enum') {
          return (
            <Field key={fld.key} label={fld.label}>
              <Select value={proposal.formValues[fld.key] ?? ''} onChange={(e) => set(e.target.value)} options={[{ id: '', label: 'Choose…' }, ...fld.values.map((v) => ({ id: v, label: v }))]} />
            </Field>
          )
        }
        if (fld.kind === 'date') {
          return (
            <Field key={fld.key} label={fld.label}>
              <TextInput type="date" value={proposal.formValues[fld.key] ?? ''} onChange={(e) => set(e.target.value)} />
            </Field>
          )
        }
        if (fld.kind === 'time') {
          return (
            <Field key={fld.key} label={fld.label}>
              <TextInput type="time" value={proposal.formValues[fld.key] ?? ''} onChange={(e) => set(e.target.value)} />
            </Field>
          )
        }
        if (fld.kind === 'int') {
          return (
            <Field key={fld.key} label={fld.label}>
              <TextInput type="number" value={proposal.formValues[fld.key] ?? ''} onChange={(e) => set(e.target.value)} />
            </Field>
          )
        }
        if (fld.kind === 'bool') {
          return (
            <Field key={fld.key} label={fld.label}>
              <Select value={proposal.formValues[fld.key] ?? ''} onChange={(e) => set(e.target.value)} options={[{ id: '', label: 'Choose…' }, { id: 'true', label: 'Yes' }, { id: 'false', label: 'No' }]} />
            </Field>
          )
        }
        if (fld.kind === 'stringList' || fld.kind === 'intlist') {
          return (
            <Field key={fld.key} label={`${fld.label} (comma-separated)`}>
              <TextInput value={proposal.formValues[fld.key] ?? ''} onChange={(e) => set(e.target.value)} placeholder={fld.kind === 'intlist' ? 'e.g. 1, 3, 5' : 'e.g. read, water'} />
            </Field>
          )
        }
        return (
          <Field key={fld.key} label={fld.label} hint={fld.hint}>
            <TextInput value={proposal.formValues[fld.key] ?? ''} onChange={(e) => set(e.target.value)} placeholder={fld.kind === 'ref' ? 'Type the name exactly as it appears in the app' : ''} />
          </Field>
        )
      })}
    </div>
  )
}

function coerceFormValues(missing, formValues) {
  const out = {}
  for (const fld of missing) {
    const raw = formValues[fld.key]
    if (raw === undefined || raw === '') continue
    switch (fld.kind) {
      case 'int':
        out[fld.key] = Number(raw)
        break
      case 'bool':
        out[fld.key] = raw === 'true'
        break
      case 'stringList':
        out[fld.key] = String(raw).split(',').map((s) => s.trim()).filter(Boolean)
        break
      case 'intlist':
        out[fld.key] = String(raw).split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n))
        break
      default:
        out[fld.key] = typeof raw === 'string' ? raw.trim() : raw
    }
  }
  return out
}

export default function Assistant() {
  const store = useStore()
  const { go } = useApp()
  const { toast, confirm } = useUI()
  const st = store.state
  const ai = st.ai
  const cfg = useMemo(() => resolveConfig(ai.provider), [ai.provider])
  const readiness = useMemo(() => configReadiness(cfg), [cfg])

  const [tab, setTab] = useState('chat')
  const [conversationId, setConversationId] = useState(() => `chat-${uid()}`)
  const [ephemeral, setEphemeral] = useState([])
  // A suggestion from the AI hub arrives as #/assistant?prompt=... so it can
  // be reviewed and edited in the composer before the user sends anything.
  const [input, setInput] = useState(() => {
    try {
      const query = (window.location.hash.split('?')[1] || '')
      return new URLSearchParams(query).get('prompt') || ''
    } catch {
      return ''
    }
  })
  const [sending, setSending] = useState(false)
  const [streamText, setStreamText] = useState('')
  const [error, setError] = useState(null)
  const [proposalCard, setProposalCard] = useState(null) // { raw:{action,args}, validated, formValues, busy }
  const [simulationCard, setSimulationCard] = useState(null) // { validated, result } — never writes
  const [nudge, setNudge] = useState(null) // one locally computed tip per visit (opt-in)
  const [nudgeFb, setNudgeFb] = useState(null) // { rating } chosen on the nudge → follow-up stage
  const [nudgeHidden, setNudgeHidden] = useState(false)
  const [fbStage, setFbStage] = useState(null) // message id awaiting a follow-up rating
  const [editingMemory, setEditingMemory] = useState(null) // {id, text}
  const abortRef = useRef(null)
  const endRef = useRef(null)

  const retention = ai.conversationRetention !== false
  const persisted = (ai.conversations || []).find((c) => c.id === conversationId)
  const messages = retention ? persisted?.messages || [] : ephemeral
  const pendings = (ai.pendingConfirmations || []).filter((p) => new Date(p.expiresAt).getTime() > Date.now())

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' })
  }, [messages.length, streamText, proposalCard, pendings.length])

  // One nudge per visit, computed locally from real records — never sent to
  // the provider, never shown when proactive is off or during quiet hours.
  useEffect(() => {
    if (!ai.enabled) return
    let ins = null
    try {
      ins = dueInsight(store.state, {})
    } catch {
      ins = null
    }
    if (ins) {
      setNudge(ins)
      store.replace(recordInsightShown(store.state, ins, {}))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const append = (role, text, kind) => {
    if (retention) store.act(A.appendMessage, conversationId, { role, text, kind })
    else setEphemeral((m) => [...m, { id: uid(), role, text, ts: new Date().toISOString(), kind }])
  }

  const send = async (textArg) => {
    const text = (textArg ?? input).trim()
    if (!text || sending) return
    setError(null)
    setProposalCard(null)
    setSimulationCard(null)
    // Build the state WITH the user's message locally, then commit it in one
    // replace — this guarantees the later replace(stateAfter) can never wipe
    // the user's message (queued act() + later replace() would race).
    const baseState = retention ? A.appendMessage(store.state, conversationId, { role: 'user', text, ts: new Date().toISOString() }) : store.state
    if (retention) store.replace(baseState)
    else setEphemeral((m) => [...m, { id: uid(), role: 'user', text, ts: new Date().toISOString() }])
    setInput('')
    setSending(true)
    setStreamText('')
    const ctrl = new AbortController()
    abortRef.current = ctrl
    const history = messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({ role: m.role, text: m.text }))
    try {
      const res = await runTurn({
        state: baseState,
        userText: text,
        conversation: history,
        signal: ctrl.signal,
        onDelta: (d) => setStreamText((prev) => prev + d),
      })
      store.replace(res.stateAfter)
      if (res.error) {
        if (res.error.code === 'aborted') {
          append('note', 'Stopped — nothing was changed.')
        } else {
          append('assistant', res.error.message)
          setError({ ...res.error, retryText: text })
        }
      } else {
        if (res.reply) append('assistant', res.reply)
        if (res.parseWarning) append('note', res.parseWarning)
        if (res.executed) append('note', `Done — ${res.executed.text}`)
        if (res.pending) append('note', 'I\'ve prepared that action — it needs your confirmation below.')
        if (res.simulation) {
          if (res.simulation.result) {
            setSimulationCard(res.simulation)
            append('note', 'Here\'s the simulation — nothing has changed yet. Apply it only if it looks right.')
          } else {
            res.simulation.validated.errors.forEach((e) => append('note', `Needs fixing: ${e}`))
            if (res.simulation.validated.missing.length) {
              append('note', `I still need: ${res.simulation.validated.missing.map((m) => m.label).join(', ')}.`)
            }
          }
        }
        if (res.proposal && !res.proposal.valid) {
          if (res.proposal.errors.length) {
            res.proposal.errors.forEach((e) => append('note', `Needs fixing: ${e}`))
          } else if (res.proposal.missing.length) {
            setProposalCard({ raw: { action: res.proposal.actionId, args: res.proposal.args }, validated: res.proposal, formValues: {}, busy: false })
          }
        }
      }
    } catch (e) {
      append('note', `Something went wrong: ${e?.message || 'unknown error'}. Nothing was changed.`)
    } finally {
      setSending(false)
      setStreamText('')
      abortRef.current = null
    }
  }

  const stop = () => abortRef.current?.abort()

  const submitProposalForm = () => {
    if (!proposalCard) return
    const { raw, validated, formValues } = proposalCard
    const merged = { ...raw.args, ...coerceFormValues(validated.missing, formValues) }
    const vp = validateProposal({ action: raw.action, args: merged }, store.state, { moduleAccess: store.state.ai.moduleAccess || {} })
    if (vp.valid) {
      if (vp.sensitivity === 'sensitive') {
        const { state: s2 } = createPendingFromProposal(store.state, vp)
        store.replace(s2)
        append('note', 'Prepared — please confirm below.')
      } else {
        const r = executeValidated(store.state, vp)
        store.replace(r.state)
        if (r.ok) {
          append('note', `Done — ${r.executed.text}`)
          toast('Done')
        } else {
          append('note', `Action failed: ${r.error}`)
        }
      }
      setProposalCard(null)
      return
    }
    if (vp.missing.length) {
      setProposalCard({ ...proposalCard, validated: vp })
      return
    }
    setProposalCard({ ...proposalCard, validated: vp })
    vp.errors.forEach((e) => toast(e, { tone: 'error' }))
  }

  const discardProposal = () => {
    if (proposalCard) store.replace(cancelProposal(store.state, proposalCard.validated))
    setProposalCard(null)
    append('note', 'Okay — I won\'t do that. Nothing was changed.')
  }

  // Applies the action behind a what-if simulation — through the SAME
  // validation + execution pipeline as any other action (re-checked here).
  const applySimulation = () => {
    if (!simulationCard?.result?.mappedAction) return
    const vp = validateProposal(simulationCard.result.mappedAction, store.state, { moduleAccess: store.state.ai.moduleAccess || {} })
    if (!vp.valid) {
      vp.errors.forEach((e) => append('note', `Couldn't apply it: ${e}`))
      setSimulationCard(null)
      return
    }
    if (vp.sensitivity === 'sensitive') {
      const { state: s2 } = createPendingFromProposal(store.state, vp)
      store.replace(s2)
      append('note', 'Prepared — please confirm below.')
    } else {
      const r = executeValidated(store.state, vp)
      store.replace(r.state)
      if (r.ok) {
        append('note', `Done — ${r.executed.text}`)
        toast('Done')
      } else {
        append('note', `Action failed: ${r.error}`)
      }
    }
    setSimulationCard(null)
  }

  const discardSimulation = () => {
    setSimulationCard(null)
    append('note', 'Understood — the simulation changed nothing.')
  }

  // ---------- feedback ("was this helpful?") --------------------------------
  // Both paths build the new state locally and commit ONE replace — no queued
  // act() + replace() race (same pattern as send()).
  const rateMessage = (m, rating) => {
    const next = retention
      ? A.setMessageFeedback(store.state, conversationId, m.id, { rating })
      : store.state
    store.replace(recordInsightFeedback(next, { id: `msg:${m.id}`, module: guessModule(m.text), rating }, {}))
    if (!retention) setEphemeral((msgs) => setMessageFbLocal(msgs, m.id, { rating }))
    setFbStage(m.id)
  }

  const followUpMessage = (m, followUp) => {
    const rating = m.fb?.rating || 'partly'
    const next = retention
      ? A.setMessageFeedback(store.state, conversationId, m.id, { rating, followUp })
      : store.state
    store.replace(recordInsightFeedback(next, { id: `msg:${m.id}`, module: guessModule(m.text), rating, followUp }, {}))
    if (!retention) setEphemeral((msgs) => setMessageFbLocal(msgs, m.id, { rating, followUp }))
    setFbStage(null)
  }

  const rateNudge = (rating) => {
    store.replace(recordInsightFeedback(store.state, { id: nudge.id, module: nudge.module, rating }, {}))
    setNudgeFb({ rating })
  }

  const followUpNudge = (followUp) => {
    store.replace(recordInsightFeedback(store.state, { id: nudge.id, module: nudge.module, rating: nudgeFb?.rating || 'partly', followUp }, {}))
    setNudgeHidden(true)
    toast('Thanks — that helps me adjust future tips')
  }

  const onConfirm = (p) => {
    const r = confirmPending(store.state, p.id)
    store.replace(r.state)
    if (r.ok) {
      append('note', `Done — ${r.result.text}`)
      toast('Done')
    } else {
      append('note', `Action failed: ${r.error}`)
    }
  }

  const onDeny = (p) => {
    store.replace(denyPending(store.state, p.id))
    append('note', 'No problem — I won\'t do that.')
  }

  const newChat = () => {
    setConversationId(`chat-${uid()}`)
    setEphemeral([])
    setProposalCard(null)
    setFbStage(null)
    setError(null)
  }

  const deleteCurrentChat = async () => {
    if (!retention) {
      newChat()
      return
    }
    const ok = await confirm({ title: 'Delete this conversation?', body: 'Messages will be removed from storage. Audit records of executed actions are kept.', confirmLabel: 'Delete', danger: true })
    if (!ok) return
    store.act(A.deleteConversation, conversationId)
    newChat()
  }

  const clearAllChats = async () => {
    const ok = await confirm({ title: 'Delete all conversations?', body: 'Saved transcripts will be removed. Your app records and the audit log stay.', confirmLabel: 'Delete all', danger: true })
    if (!ok) return
    store.act(A.clearConversations)
    newChat()
    toast('Conversations deleted')
  }

  // ---------- Activity tab ----------
  const [auditFilter, setAuditFilter] = useState('all')
  const audit = ai.auditLog || []
  const auditShown = audit.filter((e) => {
    if (auditFilter === 'actions') return e.category === 'execution'
    if (auditFilter === 'confirmations') return e.category === 'confirmation'
    if (auditFilter === 'errors') return !!e.error
    return true
  })
  const exportAudit = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), auditLog: audit }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `haircycle-life-ai-activity-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    toast('Activity log exported')
  }

  const enabledCount = Object.values(ai.moduleAccess || {}).filter(Boolean).length

  return (
    <div className="page assistant-page">
      <header className="page-head">
        <div>
          <h1 className="page-title row gap-sm"><Sparkles size={20} style={{ color: 'var(--rose-ink)' }} /> {ai.assistantName || 'Lumi'}</h1>
          <p className="page-sub">
            {readiness.mode === 'mock' ? 'Offline demo mode' : readiness.mode === 'proxy' ? 'Connected through your site proxy' : 'Direct (testing) mode'}
            {' · '}can see {enabledCount}/10 areas · actions you approve are logged
          </p>
        </div>
        <div className="row gap-sm">
          <Btn variant="ghost" size="sm" onClick={() => go('settings')}>AI settings</Btn>
          <Btn variant="soft" size="sm" onClick={newChat}><Plus size={15} /> New chat</Btn>
        </div>
      </header>

      {!ai.enabled && (
        <Card>
          <p className="banner warn-banner">The assistant is turned off. You can enable it in Settings → AI assistant.</p>
        </Card>
      )}

      <Tabs tabs={TABS} value={tab} onChange={setTab} />

      {tab === 'chat' && (
        <>
          <div className="assistant-meta">
            <span className="chips">
              {Object.entries(ai.moduleAccess || {}).map(([k, on]) => (
                <Chip key={k} on={on} onClick={() => go('settings')} title={on ? 'Access on (change in Settings)' : 'Access off (change in Settings)'}>
                  {MODULE_SHORT[k] || k}
                </Chip>
              ))}
            </span>
            <span className="row gap-sm">
              {retention ? (
                <Btn variant="ghost" size="sm" onClick={clearAllChats}>Clear history</Btn>
              ) : (
                <Badge tone="soft">History off</Badge>
              )}
              {retention && (ai.conversations || []).length > 1 && (
                <Select
                  aria-label="Switch conversation"
                  value={conversationId}
                  onChange={(e) => setConversationId(e.target.value)}
                  options={[
                    ...(persisted ? [{ id: conversationId, label: 'Current chat' }] : [{ id: conversationId, label: 'New chat' }]),
                    ...(ai.conversations || []).filter((c) => c.id !== conversationId).map((c) => ({ id: c.id, label: `${c.title.slice(0, 30)} · ${formatDate(c.updatedAt?.slice(0, 10) || '', 'short')}` })),
                  ]}
                />
              )}
              {retention && persisted && (
                <IconBtn label="Delete this conversation" onClick={deleteCurrentChat}><Trash2 size={16} /></IconBtn>
              )}
            </span>
          </div>
          {!retention && (
            <p className="muted-sm">Conversation history saving is off — chats disappear when you leave or reload (your records and the activity log are unaffected).</p>
          )}

          <Card className="chat-card">
            <div className="chat-scroll" role="log" aria-live="polite">
              {nudge && !nudgeHidden && (
                <div className="proposal-card nudge-card">
                  <p className="proposal-title row gap-sm"><Heart size={15} /> A gentle note from {ai.assistantName || 'Lumi'}</p>
                  <p className="confirm-summary">{nudge.title}</p>
                  <ul className="sim-list">
                    {(nudge.facts || []).slice(0, 3).map((f, i) => (
                      <li key={`nf${i}`} className="muted-sm">{f}</li>
                    ))}
                    {(nudge.options || []).slice(0, 2).map((o, i) => (
                      <li key={`no${i}`}>
                        <span><strong>{o.label}</strong> — {o.pros} Trade-off: {o.cons}</span>
                      </li>
                    ))}
                  </ul>
                  {!nudgeFb ? (
                    <div className="row gap-sm mt-sm wrap">
                      <span className="muted-sm">Helpful?</span>
                      <Btn variant="ghost" size="sm" onClick={() => rateNudge('helpful')}>Yes</Btn>
                      <Btn variant="ghost" size="sm" onClick={() => rateNudge('partly')}>Somewhat</Btn>
                      <Btn variant="ghost" size="sm" onClick={() => rateNudge('not_helpful')}>No</Btn>
                      <Btn variant="ghost" size="sm" onClick={() => setNudgeHidden(true)}>Not now</Btn>
                      <Btn variant="soft" size="sm" onClick={() => setInput(`Tell me more about: ${nudge.title}`)}>
                        Ask {ai.assistantName || 'Lumi'}
                      </Btn>
                    </div>
                  ) : (
                    <div className="row gap-sm mt-sm wrap">
                      <span className="muted-sm">Thanks — noted. Is it handled?</span>
                      <Btn variant="ghost" size="sm" onClick={() => followUpNudge('resolved')}>Resolved</Btn>
                      <Btn variant="ghost" size="sm" onClick={() => followUpNudge('remains')}>Still remains</Btn>
                      <Btn variant="ghost" size="sm" onClick={() => followUpNudge('changed')}>I changed something</Btn>
                    </div>
                  )}
                </div>
              )}
              {messages.length === 0 && !sending && (
                <EmptyState art={<ArtAssistant />} title={`Hi! I'm ${ai.assistantName || 'Lumi'}`} text="A calm helper for your hair care, routines, study and habits. Try one of these, or just type below — I'll always ask before doing anything sensitive.">
                  <div className="chips">
                    {SUGGESTIONS.map((s) => (
                      <Chip key={s} onClick={() => send(s)}>
                        {s}
                      </Chip>
                    ))}
                  </div>
                </EmptyState>
              )}
              {messages.map((m) => (
                <Message key={m.id} m={m} onRate={rateMessage} onFollowUp={followUpMessage} fbStage={fbStage} />
              ))}
              {(sending || streamText) && (
                <Message m={{ role: 'assistant', text: streamText || '…', ts: new Date().toISOString() }} streaming onStop={stop} />
              )}

              {proposalCard && (
                <div className="proposal-card">
                  <p className="proposal-title row gap-sm"><FileText size={15} /> {proposalCard.validated.label || proposalCard.validated.actionId}</p>
                  {proposalCard.validated.errors.length > 0 && (
                    <ul className="error-list">
                      {proposalCard.validated.errors.map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  )}
                  {proposalCard.validated.missing.length > 0 && (
                    <>
                      <p className="muted-sm">I still need a few details before I can do this:</p>
                      <MissingFieldsForm
                        proposal={proposalCard}
                        onChange={(key, value) => setProposalCard((pc) => ({ ...pc, formValues: { ...pc.formValues, [key]: value } }))}
                      />
                    </>
                  )}
                  <div className="row gap-sm mt-sm">
                    {proposalCard.validated.missing.length > 0 && (
                      <Btn variant="primary" size="sm" onClick={submitProposalForm} disabled={proposalCard.busy}>
                        Continue
                      </Btn>
                    )}
                    <Btn variant="ghost" size="sm" onClick={discardProposal}>
                      Discard
                    </Btn>
                  </div>
                </div>
              )}

              {pendings.map((p) => (
                <div key={p.id} className="confirm-card">
                  <p className="confirm-title row gap-sm"><Lock size={15} /> Please confirm — this is a sensitive action</p>
                  <p className="confirm-summary">{p.summary}</p>
                  <p className="muted-sm">Prepared {timeLabel(p.createdAt)} · expires {timeLabel(p.expiresAt)} · if anything changes in the meantime I'll re-check and ask again.</p>
                  <div className="row gap-sm mt-sm">
                    <Btn variant="danger" size="sm" onClick={() => onConfirm(p)}>
                      Yes, do it
                    </Btn>
                    <Btn variant="ghost" size="sm" onClick={() => onDeny(p)}>
                      Not now
                    </Btn>
                  </div>
                </div>
              ))}

              {simulationCard?.result && (
                <div className="proposal-card sim-card">
                  <p className="proposal-title row gap-sm"><Wand2 size={15} /> What-if — a simulation. Nothing has changed yet.</p>
                  <p className="confirm-summary">{simulationCard.result.summary}</p>
                  <ul className="sim-list">
                    {simulationCard.result.changes.map((c, i) => (
                      <li key={`c${i}`}><strong>{c}</strong></li>
                    ))}
                    {simulationCard.result.consequences.map((c, i) => (
                      <li key={`n${i}`} className="muted-sm">{c}</li>
                    ))}
                    {simulationCard.result.conflicts.map((c, i) => (
                      <li key={`f${i}`} className="sim-conflict"><AlertTriangle size={13} /> {c}</li>
                    ))}
                    {simulationCard.result.uncertainty.map((c, i) => (
                      <li key={`u${i}`} className="sim-uncertain">{c}</li>
                    ))}
                  </ul>
                  {simulationCard.result.estimate?.verdict && (
                    <p className="muted-sm">
                      Fit check: {simulationCard.result.estimate.verdict === 'fits' ? 'fits your recorded pattern' : simulationCard.result.estimate.verdict === 'tight' ? 'tight, with little margin' : simulationCard.result.estimate.verdict === 'does_not_fit' ? 'does not fit your recorded pattern — something needs to give' : 'cannot be estimated yet from your records'}
                    </p>
                  )}
                  <div className="row gap-sm mt-sm">
                    {simulationCard.result.mappedAction && (
                      <Btn variant="primary" size="sm" onClick={applySimulation}>
                        Apply it
                      </Btn>
                    )}
                    <Btn variant="ghost" size="sm" onClick={discardSimulation}>
                      Not now
                    </Btn>
                  </div>
                </div>
              )}

              {error && (
                <div className="error-banner">
                  <span className="row gap-sm"><AlertTriangle size={15} /> {error.message}</span>
                  <Btn variant="ghost" size="sm" onClick={() => send(error.retryText)}>
                    Retry
                  </Btn>
                </div>
              )}
              <div ref={endRef} />
            </div>

            <form
              className="composer"
              onSubmit={(e) => {
                e.preventDefault()
                send()
              }}
            >
              <textarea
                className="input composer-input"
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`Message ${ai.assistantName || 'Lumi'}… (e.g. "move my 5pm task to tomorrow")`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    send()
                  }
                }}
                aria-label="Message the assistant"
              />
              {sending ? (
                <Btn variant="ghost" onClick={stop}><Square size={12} strokeWidth={2.5} /> Stop</Btn>
              ) : (
                <Btn variant="primary" type="submit" disabled={!input.trim() || !ai.enabled}>
                  Send
                </Btn>
              )}
            </form>
            <p className="fineprint mt-sm">
              Your message and a short summary of relevant records are sent to Hive (TheHive.ai) for processing when you use the assistant. Don't include
              information you wouldn't share with that provider. {ai.assistantName || 'Lumi'} is an AI helper, not a medical professional — and nothing
              is ever deleted or shared without your explicit confirmation.
            </p>
          </Card>
        </>
      )}

      {tab === 'activity' && (
        <div className="stack">
          <Card
            title="Activity log"
            sub={`${audit.length} recorded event(s) — append-only. Actions show what was requested, whether it was confirmed, and the real outcome.`}
            actions={<Btn variant="soft" size="sm" onClick={exportAudit}><Download size={14} /> Export</Btn>}
          >
            <div className="chips mb-sm">
              {[
                { id: 'all', label: 'All' },
                { id: 'actions', label: 'Executed actions' },
                { id: 'confirmations', label: 'Confirmations' },
                { id: 'errors', label: 'Errors' },
              ].map((fchip) => (
                <Chip key={fchip.id} on={auditFilter === fchip.id} onClick={() => setAuditFilter(fchip.id)}>
                  {fchip.label}
                </Chip>
              ))}
            </div>
            {auditShown.length === 0 ? (
              <p className="muted-sm">Nothing here yet.</p>
            ) : (
              <ul className="list">
                {auditShown.slice(0, 60).map((e) => (
                  <li key={e.id} className="list-row">
                    <div className="list-main as-div">
                      <span className="record-head">
                        <Badge tone={e.execution === 'succeeded' ? 'done' : e.error ? 'danger' : 'soft'}>
                          {e.category}{e.execution ? ` · ${e.execution}` : ''}
                        </Badge>
                        {e.actionId && <Badge tone="soft">{e.actionId}</Badge>}
                        {e.confirmation === 'required' && <Badge tone="warn">needs confirmation</Badge>}
                        {e.confirmation === 'granted' && <Badge tone="done">confirmed</Badge>}
                        {e.error && <Badge tone="danger">{e.error}</Badge>}
                        <span className="muted-sm">{new Date(e.ts).toLocaleString()}</span>
                      </span>
                      {e.summary && <span className="muted-sm">{e.summary}</span>}
                      {(e.provider || e.usage) && (
                        <span className="muted-sm">
                          {e.provider ? `${e.provider}/${e.model || '—'}` : ''}
                          {e.usage?.totalTokens ? ` · ${e.usage.totalTokens} tokens` : ''}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="fineprint mt-sm">
              Log entries can't be edited or deleted from the app (that's the point of an audit log). They never contain full records, secrets or
              tokens — only short redacted summaries. A full data erase in Settings removes everything, including this log.
            </p>
          </Card>
        </div>
      )}

      {tab === 'memories' && (
        <div className="stack">
          <Card title="Long-term memories" sub="Only what YOU choose to save — separate from chat transcripts.">
            <CheckRow
              checked={ai.memoryEnabled !== false}
              onChange={() => act(store, 'setAi', { memoryEnabled: ai.memoryEnabled === false })}
            >
              Let the assistant use saved memories
            </CheckRow>
            <p className="muted-sm mt-sm">
              Memories are visible here, editable, and deletable at any time. When disabled, existing memories are ignored and the assistant won't
              propose new ones. The assistant can only propose a memory — it takes your confirmation to save one.
            </p>
            <form
              className="row gap-sm mt-sm"
              onSubmit={(e) => {
                e.preventDefault()
                const f = e.target.elements.memory
                const text = f.value.trim()
                if (!text) return
                act(store, 'addMemory', text)
                f.value = ''
                toast('Memory saved')
              }}
            >
              <TextInput name="memory" placeholder="e.g. “I prefer washing my hair every 3 days”" aria-label="New memory" />
              <Btn type="submit" variant="soft" size="sm">Add</Btn>
            </form>
          </Card>
          <Card title={`Saved memories (${(ai.memories || []).length})`}>
            {(ai.memories || []).length === 0 ? (
              <p className="muted-sm">Nothing saved yet. Memories help the assistant remember your preferences between chats.</p>
            ) : (
              <ul className="list">
                {(ai.memories || []).map((m) => (
                  <li key={m.id} className="list-row">
                    {editingMemory?.id === m.id ? (
                      <form
                        className="row gap-sm list-main"
                        onSubmit={(e) => {
                          e.preventDefault()
                          act(store, 'updateMemory', m.id, editingMemory.text)
                          setEditingMemory(null)
                          toast('Memory updated')
                        }}
                      >
                        <TextInput value={editingMemory.text} onChange={(e) => setEditingMemory({ id: m.id, text: e.target.value })} aria-label="Edit memory" />
                        <Btn type="submit" variant="soft" size="sm">Save</Btn>
                        <Btn variant="ghost" size="sm" onClick={() => setEditingMemory(null)}>Cancel</Btn>
                      </form>
                    ) : (
                      <>
                        <div className="list-main as-div">
                          <span>{m.text}</span>
                          <span className="muted-sm">{m.source === 'assistant' ? 'saved via assistant (you confirmed)' : 'added by you'} · {formatDate(m.createdAt?.slice(0, 10) || '')}</span>
                        </div>
                        <span className="row gap-sm">
                          <Btn variant="ghost" size="sm" onClick={() => setEditingMemory({ id: m.id, text: m.text })}>Edit</Btn>
                          <IconBtn
                            label="Delete memory"
                            onClick={async () => {
                              const ok = await confirm({ title: 'Delete this memory?', body: 'The assistant will stop using it.', confirmLabel: 'Delete', danger: true })
                              if (ok) {
                                act(store, 'deleteMemory', m.id)
                                toast('Memory deleted')
                              }
                            }}
                          >
                            <X size={15} />
                          </IconBtn>
                        </span>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}
