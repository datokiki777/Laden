import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { db, must } from '../../lib/db'
import { useGroups } from '../admin/shared'

interface VanRow { id: string; plate: string; group_id: string | null; active: boolean }

/** Read-only: which group leader has which vans (for the warehouse). */
export default function VansOverview() {
  const { t } = useTranslation()
  const groups = useGroups()
  const vans = useQuery({
    queryKey: ['admin-vans'],
    queryFn: async () => must(await db().from('vans').select('id, plate, group_id, active').order('plate')) as VanRow[],
  })
  const [search, setSearch] = useState('')
  const s = search.trim().toLowerCase()
  const nameOf = new Map((groups.data ?? []).map((g) => [g.id, g.name]))
  const led = new Set((groups.data ?? []).filter((g) => g.leader_id).map((g) => g.id))

  const blocks = new Map<string, VanRow[]>()
  for (const v of vans.data ?? []) {
    const key = v.group_id && led.has(v.group_id) ? v.group_id : '~none'
    const leaderName = nameOf.get(key) ?? ''
    if (s && !v.plate.toLowerCase().includes(s) && !leaderName.toLowerCase().includes(s)) continue
    blocks.set(key, [...(blocks.get(key) ?? []), v])
  }
  const ordered = [...blocks.entries()].sort(([a], [b]) =>
    a === '~none' ? 1 : b === '~none' ? -1 : (nameOf.get(a) ?? '').localeCompare(nameOf.get(b) ?? ''))
  const total = vans.data?.filter((v) => v.active).length ?? 0

  return (
    <div className="space-y-3">
      <div className="card flex flex-wrap items-center gap-2 p-3">
        <h1 className="mr-auto text-lg font-semibold">{t('nav.vans')} <span className="font-normal text-neutral-500">({total})</span></h1>
        <input type="search" className="h-10 w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm sm:w-72" placeholder={t('admin.vans.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {vans.error && <p className="text-red-700">{vans.error.message}</p>}
      {/* One card per leader: a single column on phones, two or three side by side on wider screens. */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ordered.map(([key, rows]) => (
          <section key={key} className="card overflow-hidden">
            <div className={`flex items-center justify-between px-4 py-2.5 ${key === '~none' ? 'bg-red-50 text-red-800' : 'bg-amber-100 text-amber-900'}`}>
              <span className="text-lg font-bold">{key === '~none' ? t('admin.vans.noLeader') : nameOf.get(key)}</span>
              <span className="rounded-full bg-white/70 px-2 text-sm font-semibold">{rows.filter((v) => v.active).length}</span>
            </div>
            <ul className="flex flex-wrap gap-2 p-3">
              {rows.map((v) => (
                <li key={v.id} className={`rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1 font-bold tracking-wide ${v.active ? '' : 'text-neutral-400 line-through'}`}>{v.plate}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {vans.data?.length === 0 && <p className="card p-6 text-center text-neutral-500">{t('admin.vans.empty')}</p>}
    </div>
  )
}
