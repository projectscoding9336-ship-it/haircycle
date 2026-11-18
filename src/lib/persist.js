// Browser persistence. All localStorage access is guarded so this module can
// also be imported in Node tests without touching browser globals.
import { BACKUP_KEY, migrate, PREIMPORT_KEY, STORAGE_KEY } from './model.js'

export function storageAvailable() {
  try {
    const k = '__hcl_test__'
    localStorage.setItem(k, '1')
    localStorage.removeItem(k)
    return true
  } catch {
    return false
  }
}

function readRaw() {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

function writeRaw(value) {
  try {
    localStorage.setItem(STORAGE_KEY, value)
    return { ok: true }
  } catch (e) {
    const quota = e && (e.name === 'QuotaExceededError' || e.code === 22)
    return {
      ok: false,
      error: quota
        ? 'Storage is full — export a backup, then delete old records.'
        : 'Could not save to this browser (private mode or blocked storage?).',
    }
  }
}

// Loads + migrates. A one-time backup is stored before any migration.
export function loadState() {
  const raw = readRaw()
  if (!raw) return migrate(null).state
  try {
    const parsed = JSON.parse(raw)
    const res = migrate(parsed)
    if (res.migrated) {
      try {
        if (!localStorage.getItem(BACKUP_KEY)) localStorage.setItem(BACKUP_KEY, raw)
      } catch {
        /* backup is best-effort */
      }
      // Persist the migrated shape right away: without this, a v1/v2 store
      // would re-migrate on every load and never be saved until first edit.
      writeRaw(JSON.stringify(res.state))
    }
    return res.state
  } catch {
    // Corrupted JSON: keep a copy, start clean rather than crash.
    try {
      localStorage.setItem(BACKUP_KEY, raw)
    } catch {
      /* ignore */
    }
    return migrate(null).state
  }
}

export function saveState(state) {
  return writeRaw(JSON.stringify(state))
}

export function exportJSON(state) {
  return JSON.stringify(
    { app: 'haircycle-life', version: state.version, exportedAt: new Date().toISOString(), data: state },
    null,
    2,
  )
}

export function importJSON(text) {
  try {
    const obj = JSON.parse(text)
    const raw = obj && obj.data ? obj.data : obj
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('shape')
    // Only accept things that look like a HairCycle Life state: a schema
    // version, settings, or one of the record arrays. Random JSON objects
    // must never reach the replace-confirmation dialog.
    const recognizable =
      raw.version !== undefined ||
      raw.settings !== undefined ||
      Array.isArray(raw.washes) ||
      Array.isArray(raw.products) ||
      Array.isArray(raw.routines) ||
      Array.isArray(raw.routineItems) ||
      Array.isArray(raw.tasks)
    if (!recognizable) throw new Error('shape')
    const res = migrate(raw)
    return { ok: true, state: res.state, migrated: res.migrated }
  } catch {
    return { ok: false, error: 'That file does not look like a HairCycle Life backup.' }
  }
}

export function eraseAll() {
  try {
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(BACKUP_KEY)
    localStorage.removeItem(PREIMPORT_KEY)
    return true
  } catch {
    return false
  }
}

// ------------------------------------------------------------ import safety
// Written immediately before an import replaces the current data, so a
// mistaken restore can be downloaded (and re-imported) afterwards.
// Returns false when storage is full — the caller should tell the user.
export function snapshotBeforeImport(state) {
  try {
    localStorage.setItem(PREIMPORT_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

// Returns the saved snapshot as a plain state object, or null when there is
// nothing usable there (missing or corrupted — never throws).
export function readPreimport() {
  try {
    const raw = localStorage.getItem(PREIMPORT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    return parsed
  } catch {
    return null
  }
}

export function storedBytes() {
  const raw = readRaw()
  return raw ? raw.length : 0
}
