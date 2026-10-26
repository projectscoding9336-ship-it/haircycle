// Transparent, evidence-cautious care suggestions.
// Rules only use the user's own reports. Each suggestion explains WHY it is
// shown, can be dismissed, and never claims medical certainty.
import { addDays, compareISO, todayISO } from './dates.js'
import { averageGap, sortedWashes, lastWash } from './stats.js'

function recentJournals(state, type, n, todayIso) {
  const from = addDays(todayIso, -21)
  return (state.journals || [])
    .filter((j) => j.type === type && compareISO(j.date, from) >= 0)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, n)
}

function countLevel(entries, key, values) {
  return entries.filter((e) => values.includes(e.answers?.[key])).length
}

/**
 * Returns the active suggestions for this state:
 * [{id, title, body, why, tone, actionHint}]
 */
export function suggestionsFor(state, todayIso = todayISO()) {
  const out = []
  const dismissed = new Set(state.suggestionsDismissed || [])
  const washes = sortedWashes(state.washes || [])
  const recentWashes = washes.slice(0, 6)
  const scalp = recentJournals(state, 'scalp', 4, todayIso)
  const hair = recentJournals(state, 'hair', 2, todayIso)
  const skin = recentJournals(state, 'skin', 4, todayIso)
  const gap = averageGap(washes)

  const add = (s) => {
    if (!dismissed.has(s.id)) out.push(s)
  }

  // 1) Persistent itching reported across several entries
  const itchCount =
    countLevel(scalp, 'itching', ['Mild', 'Moderate']) +
    recentWashes.filter((w) => w.itching && w.itching !== 'None').length
  if (itchCount >= 2) {
    add({
      id: 'itch-persistent',
      tone: 'care',
      title: 'Itching keeps showing up in your notes',
      body:
        'Your records mention itching on more than one occasion. A gentle, non-stripping wash routine and avoiding scratching with nails are commonly recommended first steps. If itching is constant, painful, or comes with a rash, a doctor or dermatologist can assess it properly.',
      why: `You reported itching in ${itchCount} recent record(s).`,
      actionHint: 'Consider reviewing your wash-day steps or logging another journal entry.',
    })
  }

  // 2) Flaking reported as moderate
  const flakeCount = countLevel(scalp, 'flaking', ['Moderate']) + recentWashes.filter((w) => w.dandruff === 'Moderate').length
  if (flakeCount >= 1) {
    add({
      id: 'flaking-moderate',
      tone: 'care',
      title: 'You noted moderate flaking',
      body:
        'Flaking can have many unrelated causes (dryness, product buildup, irritation, or conditions a clinician can identify). Simple steps some people find helpful: rinse well, avoid very hot water, and give your scalp a few days without new products. Persistent or worsening flaking deserves a professional opinion rather than more products.',
      why: 'Based on your most recent reports of moderate flaking.',
      actionHint: 'Keep observing — journal entries help you (and any clinician) see patterns.',
    })
  }

  // 3) Oiliness heavy while interval is long
  const oilyCount = countLevel(scalp, 'oiliness', ['Heavy']) + recentWashes.filter((w) => w.oiliness === 'Heavy').length
  const interval = state.settings.washIntervalDays || 3
  if (oilyCount >= 2 && interval >= 4) {
    add({
      id: 'oil-long-interval',
      tone: 'info',
      title: 'Oiliness vs. your planned interval',
      body: `You reported heavy oiliness in ${oilyCount} recent record(s) while your planned wash interval is ${interval} days. Some people find a shorter interval more comfortable; others prefer dry shampoo or gentle rinsing in between. This is entirely personal — adjust only if it suits you.`,
      why: `${oilyCount} recent heavy-oiliness reports with a ${interval}-day plan.`,
      actionHint: 'You can change the interval in Hair Care → Schedule.',
    })
  }

  // 4) Dryness with frequent washing
  const dryCount = countLevel(scalp, 'dryness', ['Mild', 'Moderate']) + countLevel(hair, 'environment', ['Dry climate'])
  if (dryCount >= 2 && gap !== null && gap <= 2) {
    add({
      id: 'dryness-frequent-wash',
      tone: 'info',
      title: 'Dryness with frequent washes',
      body: `Your average wash gap is about ${gap} day(s) and your records mention dryness. Some people with dryness find that stretching the interval slightly, using lukewarm (not hot) water, and moving conditioner away from the scalp helps. Skip this if your current routine already feels right.`,
      why: `Average gap ≈ ${gap} days (from ${state.washes.length} wash records) plus dryness reports.`,
      actionHint: 'The interval control lives in Hair Care → Schedule.',
    })
  }

  // 5) Redness / irritation reported — extra caution
  const redness = countLevel(scalp, 'redness', ['Mild', 'Moderate']) + countLevel(scalp, 'tenderness', ['Mild', 'Moderate'])
  if (redness >= 1) {
    add({
      id: 'redness-caution',
      tone: 'caution',
      title: 'Redness or tenderness was recorded',
      body:
        'Because you recorded irritation, it is worth pausing new products and keeping your routine minimal for a few days. Irritation that persists, spreads, or feels painful is a reason to see a doctor or dermatologist — the app cannot tell you what is causing it.',
      why: 'Based on your own recent journal reports of redness/tenderness.',
      actionHint: 'You may want to pause products that were recently introduced (Products → Pause).',
    })
  }

  // 6) Skin reaction reported
  const reactions = countLevel(skin, 'reactivity', ['Mild', 'Moderate']) + (state.products || []).filter((p) => p.reactions && p.reactions.trim()).length
  if (reactions >= 1) {
    add({
      id: 'skin-reaction',
      tone: 'caution',
      title: 'A skin reaction was noted',
      body:
        'You recorded a reaction. A common approach is to stop the suspected product for several days and reintroduce one thing at a time. If a reaction is severe, spreading, or includes swelling or breathing trouble, seek medical help immediately.',
      why: 'Reactions recorded in your skin journal or product notes.',
      actionHint: 'You can pause a suspected product without deleting its history.',
    })
  }

  // 7) First-time user gentle hint (only until they have records)
  if (washes.length === 0) {
    add({
      id: 'getting-started',
      tone: 'info',
      title: 'Start where you are',
      body:
        'You do not need to answer every question. Log a wash when you feel like it, and journal only what feels useful. The schedule is a helper, not a rule — every hair type is different.',
      why: 'Shown because you have no wash records yet.',
      actionHint: null,
    })
  }

  return out
}

export const DISCLAIMER =
  'HairCycle Life stores your own observations and general care notes. It does not diagnose conditions, and no product listed here is endorsed for your scalp or skin. For persistent or concerning symptoms, consult a qualified professional.'
