import { db, must } from './db'
import { LANGUAGES } from './types'

/**
 * Automatic translation of new catalog names (German -> the other UI languages).
 * Runs in the browser with free services that need no key: Google's public web endpoint first,
 * MyMemory as a fallback. Results are stored as status 'auto' ("to check"), so leaders see them
 * highlighted on the translations page. Confirmed ('verified') translations are never overwritten.
 */
export type TrEntity = 'location' | 'container' | 'item' | 'category'

const TARGETS = LANGUAGES.filter((l) => l !== 'de')
/** Placeholder names the app gives new rows: nothing to translate yet. */
export const PLACEHOLDERS = new Set(['Neuer Ort', 'Neue Kiste', 'Neuer Artikel'])

async function google(text: string, to: string) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=de&tl=${to}&dt=t&q=${encodeURIComponent(text)}`
  const r = await fetch(url)
  if (!r.ok) throw new Error(`google ${r.status}`)
  const j = (await r.json()) as [[string, ...unknown[]][]]
  const out = j[0].map((s) => s[0]).join('').trim()
  if (!out) throw new Error('google empty')
  return out
}

async function myMemory(text: string, to: string) {
  const r = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=de|${to}`)
  const j = (await r.json()) as { responseStatus: number; responseData?: { translatedText?: string } }
  const out = j.responseData?.translatedText?.trim()
  if (j.responseStatus !== 200 || !out) throw new Error('mymemory failed')
  return out
}

export async function translateFromGerman(text: string, to: string) {
  try {
    return await google(text, to)
  } catch {
    return myMemory(text, to)
  }
}

/**
 * Fill the translations of one catalog row. `replace`: also redo earlier automatic ones
 * (after the German name changed). Returns how many languages could not be translated.
 */
export async function autoTranslate(entity: TrEntity, entityId: string, textDe: string, replace = false) {
  const text = textDe.trim()
  if (!text || PLACEHOLDERS.has(text)) return 0
  const existing = must(await db().from('translations').select('lang, status').eq('entity', entity).eq('entity_id', entityId)) as { lang: string; status: string }[]
  const todo = TARGETS.filter((lang) => {
    const row = existing.find((e) => e.lang === lang)
    return !row || (replace && row.status === 'auto')
  })
  const results = await Promise.allSettled(todo.map(async (lang) => ({ lang, text: await translateFromGerman(text, lang) })))
  const rows = results.flatMap((r) => (r.status === 'fulfilled' ? [{ entity, entity_id: entityId, lang: r.value.lang, text: r.value.text, status: 'auto' as const }] : []))
  if (rows.length) must(await db().from('translations').upsert(rows).select('lang'))
  return todo.length - rows.length
}
