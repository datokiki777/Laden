// Unsaved order input kept on the device, so it survives the phone closing the app in the background.
// A few KB of JSON per open list; written at most every half second while typing.

export type OrderDraft = {
  qty: Record<string, number>
  comment: string
  w1: string
  w2: string
  loadDate: string
  savedAt: number
  /** Server updated_at the draft was started from. */
  base?: string
}

const draftKey = (orderId: string) => `laden.draft.${orderId}`
const reviewedKey = (orderId: string) => `laden.reviewed.${orderId}`

const read = <T,>(key: string): T | null => {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // storage full or blocked: nothing else to do
  }
}

export const loadDraft = (orderId: string) => read<OrderDraft>(draftKey(orderId))
export const saveDraft = (orderId: string, d: OrderDraft) => write(draftKey(orderId), d)
export const clearDraft = (orderId: string) => {
  try {
    localStorage.removeItem(draftKey(orderId))
  } catch {
    // ignore
  }
}

/** Sections the van already opened and closed again ("checked"). */
export const loadReviewed = (orderId: string) => read<Record<string, true>>(reviewedKey(orderId)) ?? {}
export const saveReviewed = (orderId: string, r: Record<string, true>) => write(reviewedKey(orderId), r)
