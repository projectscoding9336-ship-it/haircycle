// Deterministic offline provider used by tests and the 'mock' demo mode.
// No network, no key. Tests inject scripted responses; the demo mode falls
// back to a small rule-based responder so the whole UI can be exercised free.
import { ProviderError } from './provider.js'

export class MockProvider {
  constructor(script = [], { failWith = null, chunkSize = 24, delayMs = 0 } = {}) {
    this.name = 'mock'
    this.script = [...script]
    this.failWith = failWith // optional ProviderError to throw
    this.chunkSize = chunkSize
    this.delayMs = delayMs
    this.calls = []
  }

  async streamChat({ messages, onDelta, signal } = {}) {
    this.calls.push(messages)
    if (this.failWith) throw this.failWith
    if (signal?.aborted) throw new ProviderError('aborted', 'Stopped by user')
    const next = this.script.length ? this.script.shift() : { text: demoReply(messages) }
    const text = typeof next === 'string' ? next : next.text
    for (let i = 0; i < text.length; i += this.chunkSize) {
      if (signal?.aborted) throw new ProviderError('aborted', 'Stopped by user')
      const chunk = text.slice(i, i + this.chunkSize)
      onDelta?.(chunk)
      if (this.delayMs) await new Promise((r) => setTimeout(r, this.delayMs))
    }
    if (signal?.aborted) throw new ProviderError('aborted', 'Stopped by user')
    return {
      text,
      usage: { promptTokens: 42, completionTokens: Math.ceil(text.length / 4), totalTokens: 42 + Math.ceil(text.length / 4) },
      finishReason: 'stop',
      model: 'mock/deterministic',
    }
  }
}

// Small rule-based responder for the mock demo mode.
function demoReply(messages) {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content || ''
  const t = lastUser.toLowerCase()
  if (/log my hair wash|washed today|log (a )?wash/.test(t)) {
    const today = new Date()
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    return `That sounds like a nice reset for your hair. 🌸 I'm ready to log a wash for today — here's what I'll save:\n\n\`\`\`json\n{"action":"wash.create","args":{"date":"${iso}"}}\n\`\`\``
  }
  if (/summar|how (did|has)|progress|month/.test(t)) {
    return 'This is the offline demo assistant, so I can\'t read your records yet. In connected mode I would summarize your real logged washes, tasks, habits and study time here — never inventing numbers. To connect me, open Settings → AI assistant and add your Hive key to the site proxy.'
  }
  if (/habit/.test(t)) {
    return 'I can help with habits! This is the offline demo though. Once connected, try: “Create a daily reading habit, 10 pages a day.”'
  }
  return 'Hi! I\'m running in offline demo mode right now, so I can chat but not read your records or save anything. To connect the real assistant, open Settings → AI assistant and follow the two-minute Hive setup. Meanwhile, try “Log my hair wash today” to see me prepare an action.'
}
