import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { formatQty, itemImageUrl, useCatalog, type CatalogLocation } from '../../lib/catalog'
import { useOrder, useOrdersRealtime, useSaveOrder } from '../../lib/orders'
import { formatDate, formatDateTime, todayIso } from '../../lib/dates'
import { saveWorkers } from '../../lib/workers'
import StatusBadge from '../../components/StatusBadge'

export default function OrderEditor() {
  const { id } = useParams()
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage ?? 'de'
  const catalog = useCatalog(lang)
  const order = useOrder(id)
  const save = useSaveOrder()
  useOrdersRealtime()

  const [qty, setQty] = useState<Record<string, number>>({})
  const [comment, setComment] = useState('')
  const [w1, setW1] = useState('')
  const [w2, setW2] = useState('')
  const [loadDate, setLoadDate] = useState('')
  const [dirty, setDirty] = useState(false)
  const [search, setSearch] = useState('')
  const [onlyFilled, setOnlyFilled] = useState(false)
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [zoom, setZoom] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)

  // Load server state into the form (and again after a save or a remote change, unless the user is mid-edit).
  useEffect(() => {
    if (!order.data || dirty) return
    const o = order.data.order
    setQty(Object.fromEntries(order.data.lines.map((l) => [l.item_id, Number(l.requested_qty)])))
    setComment(o.comment ?? '')
    setW1(o.worker1 ?? '')
    setW2(o.worker2 ?? '')
    setLoadDate(o.load_date)
  }, [order.data, dirty])

  const editable = order.data ? ['draft', 'sent'].includes(order.data.order.status) : false
  const filledCount = Object.values(qty).filter((q) => q > 0).length

  const visible = useMemo(() => {
    const s = search.trim().toLowerCase()
    const match = (txt: string) => !s || txt.toLowerCase().includes(s)
    return (catalog.data?.locations ?? [])
      .map((l): CatalogLocation => ({
        ...l,
        containers: l.containers
          .map((c) => ({
            ...c,
            items: c.items.filter((it) => (!onlyFilled || (qty[it.id] ?? 0) > 0) && match(`${it.name_de} ${it.spec ?? ''} ${it.label}`)),
          }))
          .filter((c) => c.items.length > 0),
      }))
      .filter((l) => l.containers.length > 0)
  }, [catalog.data, search, onlyFilled, qty])

  if (order.isLoading || catalog.isLoading) return <p className="p-6 text-center text-neutral-500">…</p>
  if (order.error || !order.data) return <p className="p-6 text-red-700">{String(order.error?.message ?? 'not found')}</p>
  const o = order.data.order
  const showSecond = lang !== 'de'

  const setItem = (itemId: string, raw: string) => {
    const n = raw === '' ? 0 : Math.max(0, Number(raw.replace(',', '.')))
    if (Number.isNaN(n)) return
    setQty((q) => ({ ...q, [itemId]: n }))
    setDirty(true)
  }

  const submit = async (send: boolean) => {
    saveWorkers(w1, w2)
    await save.mutateAsync({ orderId: o.id, qty, comment, worker1: w1, worker2: w2, loadDate, send })
    setDirty(false)
    setFlash(send ? t('order.sentOk') : t('order.savedOk'))
    setTimeout(() => setFlash(null), 3000)
  }

  const isOpen = (locId: string) => (search || onlyFilled ? true : (open[locId] ?? false))
  const input = 'rounded-lg border border-neutral-300 px-3 py-2'

  return (
    <div className="space-y-3 pb-28">
      <Link to="/van" className="text-sm text-blue-700">← {t('back')}</Link>

      <section className="space-y-3 rounded-xl bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-semibold">{o.vans?.plate} · {formatDate(o.load_date, lang)}</h1>
          <StatusBadge order={o} />
        </div>
        {o.last_sent_at && <p className="text-xs text-neutral-500">{t('order.lastSent')}: {formatDateTime(o.last_sent_at, lang)}</p>}
        {!editable && <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">{t('order.locked')}</p>}
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="text-xs text-neutral-500">
            {t('order.loadDate')}
            <input type="date" disabled={!editable} min={todayIso()} className={`${input} mt-1 w-full text-base text-neutral-900`} value={loadDate} onChange={(e) => { setLoadDate(e.target.value); setDirty(true) }} />
          </label>
          <label className="text-xs text-neutral-500">
            {t('van.worker1')}
            <input disabled={!editable} className={`${input} mt-1 w-full text-base text-neutral-900`} value={w1} onChange={(e) => { setW1(e.target.value); setDirty(true) }} />
          </label>
          <label className="text-xs text-neutral-500">
            {t('van.worker2')}
            <input disabled={!editable} className={`${input} mt-1 w-full text-base text-neutral-900`} value={w2} onChange={(e) => { setW2(e.target.value); setDirty(true) }} />
          </label>
        </div>
      </section>

      <div className="sticky top-[52px] z-10 flex gap-2 bg-neutral-100 py-2">
        <input type="search" className={`${input} flex-1 bg-white`} placeholder={t('order.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
        <button onClick={() => setOnlyFilled((v) => !v)} className={`rounded-lg px-3 text-sm ${onlyFilled ? 'bg-brand text-white' : 'bg-white'}`}>
          {t('order.onlyFilled')} ({filledCount})
        </button>
      </div>

      {visible.map((loc) => {
        const locFilled = loc.containers.reduce((n, c) => n + c.items.filter((it) => (qty[it.id] ?? 0) > 0).length, 0)
        return (
          <section key={loc.id} className="overflow-hidden rounded-xl bg-white shadow-sm">
            <button onClick={() => setOpen((s) => ({ ...s, [loc.id]: !isOpen(loc.id) }))} className="flex w-full items-center justify-between bg-brand px-4 py-3 text-left text-white">
              <span className="font-semibold">
                {loc.name_de}
                {showSecond && loc.label && <span className="font-normal text-neutral-300"> · {loc.label}</span>}
              </span>
              <span className="flex items-center gap-2 text-sm">
                {locFilled > 0 && <span className="rounded-full bg-accent px-2 text-neutral-900">{locFilled}</span>}
                {isOpen(loc.id) ? '▲' : '▼'}
              </span>
            </button>
            {isOpen(loc.id) && loc.containers.map((c) => (
              <div key={c.id}>
                <div className="border-b bg-neutral-100 px-3 py-1.5 text-sm font-semibold">
                  {c.name_de}{showSecond && c.label && <span className="font-normal text-neutral-500"> · {c.label}</span>}
                </div>
                <div className={`grid items-center gap-x-2 px-3 py-1 text-[11px] uppercase text-neutral-400 ${showSecond ? 'grid-cols-[1fr_1fr_2.5rem_4rem]' : 'grid-cols-[1fr_2.5rem_4rem]'}`}>
                  <span>Deutsch</span>{showSecond && <span>{t('order.translation')}</span>}<span className="text-center">{t('order.norm')}</span><span className="text-center">{t('order.needed')}</span>
                </div>
                {c.items.map((it) => {
                  const v = qty[it.id] ?? 0
                  return (
                    <div key={it.id} className={`grid items-center gap-x-2 border-t px-3 py-1.5 text-[13px] ${showSecond ? 'grid-cols-[1fr_1fr_2.5rem_4rem]' : 'grid-cols-[1fr_2.5rem_4rem]'} ${v > 0 ? 'bg-amber-50' : ''}`}>
                      <span className="flex items-center gap-2 font-medium">
                        {it.image_path && (
                          <img src={itemImageUrl(it.image_path)} alt="" className="h-8 w-8 shrink-0 cursor-zoom-in rounded object-cover" onClick={() => setZoom(it.image_path)} />
                        )}
                        <span>{it.name_de}{it.spec && <span className="text-neutral-500"> {it.spec}</span>}</span>
                      </span>
                      {showSecond && <span className="text-neutral-600">{it.label}</span>}
                      <span className="text-center text-neutral-500">{formatQty(it.norm_qty)}</span>
                      <input
                        inputMode="decimal"
                        disabled={!editable}
                        value={v ? formatQty(v) : ''}
                        onChange={(e) => setItem(it.id, e.target.value)}
                        className="w-full rounded-md border border-neutral-300 px-1 py-2 text-center text-base font-semibold disabled:bg-neutral-50"
                      />
                    </div>
                  )
                })}
              </div>
            ))}
          </section>
        )
      })}

      <section className="rounded-xl bg-white p-4 shadow-sm">
        <label className="mb-1 block font-semibold">{t('order.comment')}</label>
        <textarea disabled={!editable} rows={3} className={`${input} w-full`} placeholder={t('order.commentHint')} value={comment} onChange={(e) => { setComment(e.target.value); setDirty(true) }} />
      </section>

      {editable && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-white p-3 shadow-lg">
          <div className="mx-auto flex max-w-5xl items-center gap-2">
            <span className="flex-1 text-sm text-neutral-600">{flash ?? (save.error ? <span className="text-red-700">{save.error.message}</span> : dirty ? t('order.unsaved') : '')}</span>
            <button onClick={() => void submit(false)} disabled={save.isPending} className="rounded-lg border border-neutral-300 px-4 py-3 font-semibold">{t('order.save')}</button>
            <button onClick={() => void submit(true)} disabled={save.isPending || filledCount === 0} className="rounded-lg bg-brand px-5 py-3 font-semibold text-white disabled:opacity-40">
              {o.status === 'sent' ? t('order.resend') : t('order.send')}
            </button>
          </div>
        </div>
      )}

      {zoom && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-4" onClick={() => setZoom(null)}>
          <img src={itemImageUrl(zoom)} alt="" className="max-h-full max-w-full rounded-lg" />
        </div>
      )}
    </div>
  )
}
