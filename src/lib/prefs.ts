import { useEffect, useSyncExternalStore } from 'react'

// Small per-device settings kept in localStorage; every component using the same key stays in sync.
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

export const readPref = (key: string): string | null => {
  try {
    return localStorage.getItem(`laden.${key}`)
  } catch {
    return null
  }
}
export const writePref = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(`laden.${key}`)
    else localStorage.setItem(`laden.${key}`, value)
  } catch {
    // storage blocked: setting just isn't remembered
  }
  emit()
}

/** Warehouse: show only the German column (lists and print). */
export function useGermanOnly() {
  const on = useSyncExternalStore(subscribe, () => readPref('germanOnly') === '1')
  return [on, (v: boolean) => writePref('germanOnly', v ? '1' : null)] as const
}

/** Page title while a view is open; browsers use it as the name of a saved PDF. */
export function useDocTitle(title: string | null) {
  useEffect(() => {
    if (!title) return
    const before = document.title
    document.title = title
    return () => void (document.title = before)
  }, [title])
}
