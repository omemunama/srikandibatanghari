import { useCallback, useState } from 'react'

const PREFIX = 'sbi-draft:'
// Records which admin owns the drafts in this tab. Deliberately outside PREFIX.
const OWNER_KEY = 'sbi-draft-owner'

// Used when sessionStorage is unavailable or full; lives as long as the page.
const memory = new Map<string, string>()

function readRaw(key: string): string | null {
  // A quota error may leave an older, readable copy in storage.
  if (memory.has(key)) return memory.get(key)!
  try {
    return window.sessionStorage.getItem(PREFIX + key)
  } catch {
    return null
  }
}

function writeRaw(key: string, raw: string): void {
  try {
    window.sessionStorage.setItem(PREFIX + key, raw)
    memory.delete(key)
  } catch {
    removeRaw(key)
    memory.set(key, raw)
  }
}

function removeRaw(key: string): void {
  memory.delete(key)
  try {
    window.sessionStorage.removeItem(PREFIX + key)
  } catch {
    // Storage unavailable: the in-memory copy is already gone.
  }
}

function load<T>(key: string, initial: T): T {
  const raw = readRaw(key)
  if (raw === null) return initial
  try {
    return JSON.parse(raw) as T
  } catch {
    removeRaw(key)
    return initial
  }
}

/** Removes every draft this module created (explicit logout, different user). */
export function clearAllDrafts(): void {
  memory.clear()
  try {
    const keys: string[] = []
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i)
      if (k?.startsWith(PREFIX)) keys.push(k)
    }
    for (const k of keys) window.sessionStorage.removeItem(k)
  } catch {
    // Storage unavailable: nothing persisted to remove.
  }
}

/**
 * Called after each successful session check. Drafts survive a session expiry for the
 * same admin, but never carry over to a different admin signing in in the same tab.
 */
export function claimDrafts(email: string): void {
  try {
    const owner = window.sessionStorage.getItem(OWNER_KEY)
    if (owner !== email) {
      if (owner !== null) clearAllDrafts()
      window.sessionStorage.setItem(OWNER_KEY, email)
    }
  } catch {
    // Storage unavailable: drafts live in memory only and die with the page.
  }
}

/** Forgets draft ownership; called together with clearAllDrafts on logout. */
export function releaseDrafts(): void {
  clearAllDrafts()
  try {
    window.sessionStorage.removeItem(OWNER_KEY)
  } catch {
    // ignore
  }
}

/**
 * Form state mirrored to sessionStorage under `sbi-draft:<key>` so unsaved input survives
 * a session expiry and re-login. Returns [value, setValue, clear]; clear drops the stored
 * draft and resets the value to `initial` (call it after a successful save).
 * `initial` must be JSON-serialisable.
 */
export function useFormDraft<T>(key: string, initial: T): [T, (v: T) => void, () => void] {
  const [state, setState] = useState(() => ({ key, value: load(key, initial) }))

  // A different key means a different form: load that key's draft (render-time reset).
  let value = state.value
  if (state.key !== key) {
    value = load(key, initial)
    setState({ key, value })
  }

  const setValue = useCallback(
    (next: T) => {
      setState({ key, value: next })
      writeRaw(key, JSON.stringify(next))
    },
    [key],
  )

  const clear = useCallback(() => {
    removeRaw(key)
    setState({ key, value: initial })
  }, [key, initial])

  return [value, setValue, clear]
}
