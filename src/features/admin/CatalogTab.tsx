import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { db, must } from '../../lib/db'
import { formatQty, itemImageUrl } from '../../lib/catalog'
import { shrinkImage } from '../../lib/image'
import type { Container, Item, Location } from '../../lib/types'
import { ErrorText, btnDanger, btnLight, field } from './shared'
import { confirmDialog } from '../../lib/dialog'

type Row = Item & { active: boolean }
type Cont = Container & { active: boolean }
type Loc = Location & { active: boolean }

/** Admin catalog editor: every row, active or not. Inactive rows disappear from van lists but stay in old orders. */
export default function CatalogTab() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const data = useQuery({
    queryKey: ['admin-catalog'],
    queryFn: async () => {
      const [l, c, i] = await Promise.all([
        db().from('locations').select('id, name_de, sort_order, active').order('sort_order'),
        db().from('containers').select('id, location_id, name_de, sort_order, active').order('sort_order'),
        db().from('items').select('id, container_id, category_de, name_de, spec, norm_qty, unit, image_path, sort_order, active').order('sort_order'),
      ])
      return { locations: must(l) as Loc[], containers: must(c) as Cont[], items: must(i) as Row[] }
    },
  })
  const [openLoc, setOpenLoc] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin-catalog'] })
    void qc.invalidateQueries({ queryKey: ['catalog'] })
  }
  const save = useMutation({
    mutationFn: async (v: { table: 'items' | 'containers' | 'locations'; id?: string; values: Record<string, unknown> }) =>
      v.id
        ? must(await db().from(v.table).update(v.values).eq('id', v.id).select('id'))
        : must(await db().from(v.table).insert(v.values).select('id')),
    onSuccess: refresh,
  })
  const upload = useMutation({
    mutationFn: async (v: { item: Row; file: File }) => {
      const blob = await shrinkImage(v.file)
      const path = `items/${v.item.id}-${Date.now()}.jpg`
      const up = await db().storage.from('item-images').upload(path, blob, { contentType: 'image/jpeg' })
      if (up.error) throw new Error(up.error.message)
      if (v.item.image_path) await db().storage.from('item-images').remove([v.item.image_path])
      must(await db().from('items').update({ image_path: path }).eq('id', v.item.id).select('id'))
    },
    onSuccess: refresh,
  })

  // Delete for good. Items already used in a list cannot go (the database refuses), so nothing in old lists breaks.
  const remove = useMutation({
    mutationFn: async (v: { kind: 'items' | 'containers' | 'locations'; id: string }) => {
      const d = data.data!
      const contIds = v.kind === 'containers' ? [v.id] : v.kind === 'locations' ? d.containers.filter((c) => c.location_id === v.id).map((c) => c.id) : []
      const doomed = v.kind === 'items' ? d.items.filter((it) => it.id === v.id) : d.items.filter((it) => contIds.includes(it.container_id))
      const step = async (table: 'items' | 'containers' | 'locations', ids: string[]) => {
        if (!ids.length) return
        const r = await db().from(table).delete().in('id', ids)
        if (r.error) throw new Error(r.error.code === '23503' ? t('admin.catalog.inUse') : r.error.message)
      }
      await step('items', doomed.map((it) => it.id))
      await step('containers', contIds)
      if (v.kind === 'locations') await step('locations', [v.id])
      const ids = [...doomed.map((it) => it.id), ...contIds, ...(v.kind === 'locations' ? [v.id] : [])]
      await db().from('translations').delete().in('entity_id', ids)
      const images = doomed.map((it) => it.image_path).filter((p): p is string => Boolean(p))
      if (images.length) await db().storage.from('item-images').remove(images)
    },
    onSuccess: refresh,
  })
  const askDelete = (kind: 'items' | 'containers' | 'locations', id: string, name: string) => {
    const d = data.data!
    const contIds = kind === 'containers' ? [id] : kind === 'locations' ? d.containers.filter((c) => c.location_id === id).map((c) => c.id) : []
    const count = kind === 'items' ? 0 : d.items.filter((it) => contIds.includes(it.container_id)).length
    void confirmDialog({
      title: t('admin.confirmDelete', { name }),
      message: count ? t('admin.catalog.deleteAlso', { count }) : name,
      confirmLabel: t('admin.delete'),
      danger: true,
    }).then((ok) => ok && remove.mutate({ kind, id }))
  }
  const delBtn = (kind: 'items' | 'containers' | 'locations', id: string, name: string) => (
    <button className={`${btnDanger} px-2.5`} title={t('admin.delete')} aria-label={t('admin.delete')} disabled={remove.isPending} onClick={() => askDelete(kind, id, name)}>🗑</button>
  )

  if (!data.data) return <ErrorText error={data.error} />
  const { locations, containers, items } = data.data
  const s = search.trim().toLowerCase()
  const nextOrder = (rows: { sort_order: number }[]) => (rows.length ? Math.max(...rows.map((r) => r.sort_order)) + 1 : 0)
  // items are shown per container, so sort_order only has to grow inside one container
  const edit = (table: 'items' | 'containers' | 'locations', id: string, key: string, value: unknown) => save.mutate({ table, id, values: { [key]: value } })
  const txt = (row: { id: string }, table: 'items' | 'containers' | 'locations', key: string, value: string | null, cls = '') => (
    <input
      className={`${field} ${cls}`}
      defaultValue={value ?? ''}
      onBlur={(e) => e.target.value !== (value ?? '') && edit(table, row.id, key, e.target.value.trim() || null)}
    />
  )

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input type="search" className={`${field} flex-1`} placeholder={t('order.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className={btnLight} onClick={() => save.mutate({ table: 'locations', values: { name_de: 'Neuer Ort', sort_order: nextOrder(locations) } })}>+ {t('admin.catalog.location')}</button>
      </div>
      <ErrorText error={save.error ?? upload.error ?? remove.error} />
      <p className="text-xs text-neutral-500">{t('admin.catalog.hint')}</p>

      {locations.map((l) => {
        const conts = containers.filter((c) => c.location_id === l.id)
        const matches = (it: Row) => !s || `${it.name_de} ${it.spec ?? ''}`.toLowerCase().includes(s)
        const open = openLoc === l.id || Boolean(s)
        if (s && !conts.some((c) => items.some((it) => it.container_id === c.id && matches(it)))) return null
        return (
          <section key={l.id} className={`overflow-hidden rounded-xl border border-black bg-white ${l.active ? '' : 'opacity-50'}`}>
            <div className="flex items-center gap-2 bg-pdf-location p-2">
              <button className="px-2 font-bold" onClick={() => setOpenLoc(open ? null : l.id)}>{open ? '▲' : '▼'}</button>
              {txt(l, 'locations', 'name_de', l.name_de, 'min-w-0 flex-1 font-semibold')}
              <button className={btnLight} onClick={() => edit('locations', l.id, 'active', !l.active)}>{l.active ? t('admin.deactivate') : t('admin.activate')}</button>
              {delBtn('locations', l.id, l.name_de)}
            </div>
            {open && (
              <div>
                {conts.map((c) => (
                  <div key={c.id} className={c.active ? '' : 'opacity-50'}>
                    <div className="flex items-center gap-2 border-y border-black bg-pdf-container p-2">
                      {txt(c, 'containers', 'name_de', c.name_de, 'min-w-0 flex-1 font-semibold')}
                      <button className={btnLight} onClick={() => edit('containers', c.id, 'active', !c.active)}>{c.active ? t('admin.deactivate') : t('admin.activate')}</button>
                      {delBtn('containers', c.id, c.name_de)}
                    </div>
                    {items.filter((it) => it.container_id === c.id && matches(it)).map((it) => (
                      <div key={it.id} className={`flex flex-wrap items-center gap-1 border-b p-2 ${it.active ? '' : 'bg-neutral-100 opacity-60'}`}>
                        <label className="relative h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded border border-dashed border-neutral-400 text-center text-xs leading-10 text-neutral-400">
                          {it.image_path ? <img src={itemImageUrl(it.image_path)} alt="" className="h-full w-full object-cover" /> : '📷'}
                          <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && upload.mutate({ item: it, file: e.target.files[0] })} />
                        </label>
                        {txt(it, 'items', 'name_de', it.name_de, 'min-w-40 flex-[2]')}
                        {txt(it, 'items', 'spec', it.spec, 'w-28')}
                        {txt(it, 'items', 'category_de', it.category_de, 'w-28')}
                        <input
                          className={`${field} w-16 text-center`}
                          defaultValue={formatQty(it.norm_qty)}
                          title={t('order.norm')}
                          onBlur={(e) => {
                            const n = e.target.value.trim() === '' ? null : Number(e.target.value.replace(',', '.'))
                            if (n !== it.norm_qty && (n === null || !Number.isNaN(n))) edit('items', it.id, 'norm_qty', n)
                          }}
                        />
                        {it.image_path && <button className="text-xs text-red-700" onClick={() => edit('items', it.id, 'image_path', null)}>✕📷</button>}
                        <button className={btnLight} onClick={() => edit('items', it.id, 'active', !it.active)}>{it.active ? t('admin.deactivate') : t('admin.activate')}</button>
                        {delBtn('items', it.id, it.name_de)}
                      </div>
                    ))}
                    <button
                      className="m-2 text-sm text-blue-700"
                      onClick={() => {
                        const last = items.filter((it) => it.container_id === c.id).at(-1)
                        save.mutate({ table: 'items', values: { container_id: c.id, name_de: 'Neuer Artikel', category_de: last?.category_de ?? null, sort_order: last ? last.sort_order + 1 : 0 } })
                      }}
                    >
                      + {t('admin.catalog.item')}
                    </button>
                  </div>
                ))}
                <button className="m-2 text-sm text-blue-700" onClick={() => save.mutate({ table: 'containers', values: { location_id: l.id, name_de: 'Neue Kiste', sort_order: nextOrder(containers) } })}>
                  + {t('admin.catalog.container')}
                </button>
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}
