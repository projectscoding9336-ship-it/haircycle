// Appearance decisions: light/dark theme, text size and reduced motion.
// Pure functions (no DOM, no storage) so every rule is unit-testable; the DOM
// writes happen in main.jsx before first paint and in App.jsx when Settings
// change. Settings values are always normalised — unknown values fall back to
// the safe default rather than being trusted.
import { ANIMATION_INTENSITIES, FONT_SCALES, MOTION_MODES } from './model.js'

export function resolveAnimationIntensity(value) {
  return ANIMATION_INTENSITIES.includes(value) ? value : 'normal'
}

export function isDarkTheme(theme, prefersDark) {
  return theme === 'dark' || (theme !== 'light' && !!prefersDark)
}

export function resolveFontScale(scale) {
  return FONT_SCALES.includes(scale) ? scale : 'standard'
}

// 'on'  → always reduce motion
// 'off' → never reduce motion (user overrides the OS)
// 'system' → follow the OS preference
export function reduceMotionOn(mode, osReduce) {
  const m = MOTION_MODES.includes(mode) ? mode : 'system'
  return m === 'on' || (m !== 'off' && !!osReduce)
}

// The attributes written onto <html>, computed from settings + OS.
// `anim` drives decorative screen animation; `sound` is reserved for the
// optional local tone (default off) so nothing can play without consent.
export function appearanceAttrs(settings = {}, os = {}) {
  return {
    theme: isDarkTheme(settings.theme, os.prefersDark) ? 'dark' : 'light',
    fontscale: resolveFontScale(settings.fontScale),
    motion: reduceMotionOn(settings.reducedMotion, os.prefersReducedMotion) ? 'on' : 'off',
    anim: settings.animationsEnabled === false ? 'off' : resolveAnimationIntensity(settings.animationIntensity),
    sound: settings.soundEnabled === true ? 'on' : 'off',
  }
}

export function applyAppearance(root, attrs) {
  if (!root || !attrs) return
  root.dataset.theme = attrs.theme
  root.dataset.fontscale = attrs.fontscale
  root.dataset.motion = attrs.motion
  root.dataset.anim = attrs.anim
  root.dataset.sound = attrs.sound
}
