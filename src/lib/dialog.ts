import { useSyncExternalStore } from 'react'

/** In-app replacement for window.confirm / window.prompt (the native ones look bad on Android).
 *  Promise based: `if (await confirmDialog({ message })) ...`. Rendered by <DialogHost />. */
export type DialogRequest = {
  kind: 'confirm' | 'prompt'
  title?: string
  message: string
  confirmLabel?: string
  danger?: boolean
  defaultValue?: string
  inputMode?: 'text' | 'numeric'
  inputType?: 'text' | 'password'
  resolve: (value: string | null) => void
}

let current: DialogRequest | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

const open = (req: Omit<DialogRequest, 'resolve'>) =>
  new Promise<string | null>((resolve) => {
    current?.resolve(null) // a new dialog cancels an open one
    current = { ...req, resolve }
    emit()
  })

export const closeDialog = (value: string | null) => {
  const req = current
  current = null
  emit()
  req?.resolve(value)
}

export const confirmDialog = async (opts: Omit<DialogRequest, 'kind' | 'resolve' | 'defaultValue' | 'inputMode' | 'inputType'>) =>
  (await open({ ...opts, kind: 'confirm' })) !== null

export const promptDialog = (opts: Omit<DialogRequest, 'kind' | 'resolve'>) => open({ ...opts, kind: 'prompt' })

export const useDialog = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    () => current,
  )
