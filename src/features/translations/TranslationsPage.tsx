import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { db, must } from '../../lib/db'
import { useAuth } from '../../lib/auth'
import { LANGUAGES } from '../../lib/types'

interface Entry { entity: 'location' | 'container' | 'category' | 'item'; id: string; de: string; extra?: string; group: string }
interface Tr { entity: string; entity_id: string; text: string; status: 'auto' | 'verified' }

const field = 'w-full rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-sm'

/** Admin and group leaders correct the second-column texts. German stays the source. */
export default function TranslationsPage() {
  const { t, i18n } = useTranslation()
  const { profile } = useAuth()
  const qc = useQueryClient()
  const [lang, setLang] = useState(() => (i18n.resolvedLanguage && i18n.resolvedLanguage !== 'de' ? i18n.resolvedLanguage : 'ka'))
  const [filter, setFilter] = useState<'all' | 'missing' | 'auto'>('all')
  const [search, setSearch] = useState('')

  const source = useQuery({
    queryKey: ['tr-source'],
    queryFn: async () => {
      const [l, c, i] = await Promise.all([
        db().from('locations').select('id, name_de').eq('active', true).order('sort_order'),
        db().from('containers').select('id, location_id, name_de').eq('active', true).order('sort_order'),
        db().from('items').select('id, container_id, name_de, spec, category_de').eq('active', true).order('sort_order'),
      ])
      const locs = must(l) as { id: string; name_de: string }[]
      const conts = must(c) as { id: string; location_id: string; name_de: string }[]
      const items = must(i) as { id: string; container_id: string; name_de: string; spec: string | null; category_de: string | null }[]
      const entries: Entry[] = []
      const cats = [...new Set(items.map((x) => x.category_de).filter(Boolean))] as string[]
      for (const x of cats) entries.push({ entity: 'category', id: x, de: x, group: 'Kategorie' })
      for (const loc of locs) {
        entries.push({ entity: 'location', id: loc.id, de: loc.name_de, group: loc.name_de })
        for (const ct of conts.filter((x) => x.location_id === loc.id)) {
          entries.push({ entity: 'container', id: ct.id, de: ct.name_de, group: loc.name_de })
          for (const it of items.filter((x) => x.container_id === ct.id)) {
            entries.push({ entity: 'item', id: it.id, de: it.name_de, extra: it.spec ?? undefined, group: `${loc.name_de} › ${ct.name_de}` })
          }
        }
      }
      return entries
    },
  })
  const trs = useQuery({
    queryKey: ['tr', lang],
    queryFn: async () => {
      const rows = must(await db().from('translations').select('entity, entity_id, text, status').eq('lang', lang)) as Tr[]
      return new Map(rows.map((r) => [`${r.entity}:${r.entity_id}`, r]))
    },
  })
  const save = useMutation({
    mutationFn: async (v: { e: Entry; text: string }) => {
      if (!v.text.trim()) {
        must(await db().from('translations').delete().match({ entity: v.e.entity, entity_id: v.e.id, lang }).select('entity'))
        return
      }
      must(await db().from('translations').upsert(
        { entity: v.e.entity, entity_id: v.e.id, lang, text: v.text.trim(), status: 'verified', updated_by: profile!.id, updated_at: new Date().toISOString() },
        { onConflict: 'entity,entity_id,lang' },
      ).select('entity'))
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tr', lang] })
      void qc.invalidateQueries({ queryKey: ['catalog', lang] })
    },
  })

  const rows = useMemo(() => {
    const s = search.trim().toLowerCase()
    return (source.data ?? []).filter((e) => {
      const tr = trs.data?.get(`${e.entity}:${e.id}`)
      if (filter === 'missing' && tr) return false
      if (filter === 'auto' && tr?.status !== 'auto') return false
      return !s || `${e.de} ${e.extra ?? ''} ${tr?.text ?? ''}`.toLowerCase().includes(s)
    })
  }, [source.data, trs.data, filter, search])

  const missing = (source.data ?? []).filter((e) => !trs.data?.has(`${e.entity}:${e.id}`)).length
  const auto = [...(trs.data?.values() ?? [])].filter((r) => r.status === 'auto').length

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3 shadow-sm">
        <select className="rounded-lg border px-2 py-2" value={lang} onChange={(e) => setLang(e.target.value)}>
          {LANGUAGES.filter((l) => l !== 'de').map((l) => <option key={l} value={l}>DE → {l.toUpperCase()}</option>)}
        </select>
        {(['all', 'missing', 'auto'] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`rounded-lg px-3 py-2 text-sm ${filter === f ? 'bg-brand text-white' : 'border'}`}>
            {t(`tr.${f}`)}{f === 'missing' ? ` (${missing})` : f === 'auto' ? ` (${auto})` : ''}
          </button>
        ))}
        <input type="search" className="min-w-40 flex-1 rounded-lg border px-2 py-2" placeholder={t('order.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <p className="text-xs text-neutral-500">{t('tr.hint')}</p>
      {save.error && <p className="text-sm text-red-700">{save.error.message}</p>}

      <div className="overflow-hidden rounded-xl bg-white shadow-sm">
        {rows.map((e, i) => {
          const tr = trs.data?.get(`${e.entity}:${e.id}`)
          const header = i === 0 || rows[i - 1].group !== e.group
          return (
            <div key={`${e.entity}:${e.id}:${lang}`}>
              {header && <div className="bg-neutral-100 px-3 py-1 text-xs font-semibold text-neutral-600">{e.group}</div>}
              <div className="grid grid-cols-1 items-center gap-1 border-b px-3 py-2 sm:grid-cols-[1fr_1fr_auto] sm:gap-3">
                <span className={`text-sm ${e.entity === 'item' ? '' : 'font-semibold'}`}>
                  {e.de}{e.extra && <span className="text-neutral-500"> · {e.extra}</span>}
                </span>
                <input
                  className={`${field} ${tr?.status === 'auto' ? 'border-amber-400 bg-amber-50' : ''}`}
                  defaultValue={tr?.text ?? ''}
                  onBlur={(ev) => ev.target.value.trim() !== (tr?.text ?? '') && save.mutate({ e, text: ev.target.value })}
                />
                <span className="w-8 text-center">
                  {tr?.status === 'auto' ? (
                    <button title={t('tr.confirm')} className="text-lg text-green-700" onClick={() => save.mutate({ e, text: tr.text })}>✓</button>
                  ) : tr ? <span className="text-green-700">●</span> : null}
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
