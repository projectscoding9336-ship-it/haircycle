// Optional local completion tone. No audio files, no network, no autoplay:
// a tone is only created from a real user action and only when explicitly on.
export function playCompletionTone(enabled) {
  if (!enabled || typeof window === 'undefined') return false
  const Ctx = window.AudioContext || window.webkitAudioContext
  if (!Ctx) return false
  try {
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const t = ctx.currentTime
    osc.type = 'sine'
    osc.frequency.setValueAtTime(523.25, t) // a soft C5
    osc.frequency.linearRampToValueAtTime(659.25, t + 0.12)
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.05, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.19)
    osc.onended = () => { ctx.close().catch(() => {}) }
    return true
  } catch {
    return false
  }
}
