import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { formatQty, isFitting, itemImageUrl, useCatalog, type CatalogLocation } from '../../lib/catalog'
import { useOrder, useOrdersRealtime, useSaveOrder, useTrashOrder } from '../../lib/orders'
import { formatDate, formatDateTime, todayIso } from '../../lib/dates'
import { setUnsaved } from '../../lib/unsaved'
import { clearDraft, loadDraft, loadReviewed, saveDraft, saveReviewed, type OrderDraft } from '../../lib/draft'
import BackButton from '../../components/BackButton'
import { useKeyboardOpen } from '../../lib/keyboard'
import StatusBadge from '../../components/StatusBadge'
import { confirmDialog } from '../../lib/dialog'

export default function OrderEditor() {
  const { id } = useParams()
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage ?? 'de'
  const catalog = useCatalog(lang)
  const order = useOrder(id)
  const save = useSaveOrder()
  const trash = useTrashOrder()
  // The save/send bar steps aside while the phone keyboard is open, so there is room to type.
  // Input is not lost meanwhile: it is kept on the device as a draft.
  const keyboard = useKeyboardOpen()
  const navigate = useNavigate()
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
  const [reviewed, setReviewed] = useState<Record<string, true>>(() => (id ? loadReviewed(id) : {}))
  const pending = useRef<OrderDraft | null>(null)

  // Load server state into the form (and again after a save or a remote change, unless the user is mid-edit).
  // An unsaved draft on this device that is newer than the server copy wins, e.g. after the phone closed the app.
  useEffect(() => {
    if (!order.data || dirty) return
    const o = order.data.order
    const draft = loadDraft(o.id)
    if (draft && ['draft', 'sent'].includes(o.status) && (draft.base === o.updated_at || draft.savedAt > Date.parse(o.updated_at))) {
      setQty(draft.qty)
      setComment(draft.comment)
      setW1(draft.w1)
      setW2(draft.w2)
      setLoadDate(draft.loadDate)
      setDirty(true)
      setFlash(t('order.draftRestored'))
      setTimeout(() => setFlash(null), 4000)
      return
    }
    if (draft) clearDraft(o.id)
    setQty(Object.fromEntries(order.data.lines.map((l) => [l.item_id, Number(l.requested_qty)])))
    setComment(o.comment ?? '')
    setW1(o.worker1 ?? '')
    setW2(o.worker2 ?? '')
    setLoadDate(o.load_date)
  }, [order.data, dirty, t])

  useEffect(() => {
    setUnsaved('order', dirty)
    return () => void setUnsaved('order', false)
  }, [dirty])

  // Keep unsaved input on the device: written half a second after typing stops, and at once when the app goes to the background.
  useEffect(() => {
    if (!dirty || !id) return
    pending.current = { qty, comment, w1, w2, loadDate, savedAt: Date.now(), base: order.data?.order.updated_at }
    const timer = setTimeout(() => {
      if (pending.current) saveDraft(id, { ...pending.current, savedAt: Date.now() })
    }, 500)
    return () => clearTimeout(timer)
  }, [dirty, id, qty, comment, w1, w2, loadDate, order.data?.order.updated_at])

  useEffect(() => {
    if (!id) return
    const flush = () => {
      if (document.visibilityState === 'hidden' && pending.current) saveDraft(id, { ...pending.current, savedAt: Date.now() })
    }
    document.addEventListener('visibilitychange', flush)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', flush)
      window.removeEventListener('pagehide', flush)
    }
  }, [id])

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
    await save.mutateAsync({ orderId: o.id, qty, comment, worker1: w1, worker2: w2, loadDate, send })
    pending.current = null
    clearDraft(o.id)
    setDirty(false)
    setFlash(send ? t('order.sentOk') : t('order.savedOk'))
    setTimeout(() => setFlash(null), 3000)
  }

  const isOpen = (locId: string) => (search || onlyFilled ? true : (open[locId] ?? false))
  // Closing a section that was open marks it as looked through, even when nothing was needed there.
  const closeSection = (locId: string) => {
    setOpen((st) => ({ ...st, [locId]: false }))
    if (!reviewed[locId]) {
      const next = { ...reviewed, [locId]: true as const }
      setReviewed(next)
      saveReviewed(o.id, next)
    }
  }
  const input = 'rounded-xl border border-neutral-300 px-3 py-2'

  return (
    <div className="space-y-3 pb-28">
      <BackButton to="/van" />

      <section className="space-y-3 card p-4">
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

      <div className="sticky top-[58px] z-10 flex gap-2 bg-canvas py-2">
        <input type="search" className={`${input} min-w-0 flex-1 bg-white`} placeholder={t('order.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
        <button onClick={() => setOnlyFilled((v) => !v)} className={`max-w-[42%] shrink-0 rounded-xl px-3 py-1 text-sm leading-tight font-medium shadow-sm ${onlyFilled ? 'bg-brand text-white' : 'bg-white ring-1 ring-black/10'}`}>
          {t('order.onlyFilled')} ({filledCount})
        </button>
      </div>

      {visible.map((loc) => {
        const locFilled = loc.containers.reduce((n, c) => n + c.items.filter((it) => (qty[it.id] ?? 0) > 0).length, 0)
        const cols = showSecond ? 'grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_2.5rem_4.75rem]' : 'grid-cols-[minmax(0,1fr)_2.5rem_4.75rem]'
        const cell = 'border-r border-black px-1.5 last:border-r-0 break-words'
        return (
          // Same colors and order as the paper lists: green place, grey box, blue column header, orange fittings.
          <section key={loc.id} id={`loc-${loc.id}`} className="scroll-mt-32 overflow-hidden border border-black bg-white text-black">
            <button
              onClick={() => (isOpen(loc.id) ? (search || onlyFilled ? undefined : closeSection(loc.id)) : setOpen((s) => ({ ...s, [loc.id]: true })))}
              className="relative flex w-full items-center justify-center bg-pdf-location px-16 py-2.5 text-center font-semibold"
            >
              <span>
                {loc.name_de}
                {showSecond && loc.label && <span className="font-normal"> · {loc.label}</span>}
              </span>
              <span className="absolute right-2 flex items-center gap-1 text-sm">
                {locFilled > 0 ? (
                  <span className="rounded-full bg-white px-2 font-bold">{locFilled}</span>
                ) : reviewed[loc.id] ? (
                  <span title={t('order.reviewed')} aria-label={t('order.reviewed')} className="flex h-6 w-6 items-center justify-center rounded-full bg-white font-bold text-green-700">✓</span>
                ) : null}
                {isOpen(loc.id) ? '▲' : '▼'}
              </span>
            </button>
            {isOpen(loc.id) && loc.containers.map((c) => (
              <div key={c.id} className="border-t border-black">
                <div className={`grid ${cols} border-b border-black bg-pdf-container text-[13px] font-semibold`}>
                  <span className={`${cell} py-1 ${showSecond ? '' : 'col-span-3'}`}>{c.name_de}</span>
                  {showSecond && <span className={`${cell} col-span-3 py-1 font-normal`}>{c.label}</span>}
                </div>
                {c.items.map((it, idx) => {
                  const v = qty[it.id] ?? 0
                  const newCategory = idx === 0 || c.items[idx - 1].category_de !== it.category_de
                  return (
                    <div key={it.id}>
                      {newCategory && (
                        <div className={`grid ${cols} border-b border-black bg-pdf-header text-[10px] font-semibold leading-tight`}>
                          <span className={`${cell} py-0.5`}>{it.category_de || 'Deutsch'}</span>
                          {showSecond && <span className={`${cell} py-0.5`}>{(it.category_de && catalog.data?.categoryLabel.get(it.category_de)) || t('order.translation')}</span>}
                          <span className={`${cell} !px-0 py-0.5 text-center whitespace-nowrap`}>{t('order.norm')}</span>
                          <span className={`${cell} !px-0 py-0.5 text-center whitespace-nowrap`}>{t('order.needed')}</span>
                        </div>
                      )}
                      <div className={`grid ${cols} items-stretch border-b border-black text-[13px] ${isFitting(it.category_de) ? 'bg-pdf-fitting' : 'bg-white'}`}>
                        <span className={`${cell} flex items-center gap-1.5 py-1`}>
                          {it.image_path && (
                            <img src={itemImageUrl(it.image_path)} alt="" className="h-8 w-8 shrink-0 cursor-zoom-in rounded object-cover" onClick={() => setZoom(it.image_path)} />
                          )}
                          <span lang="de" className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">{it.name_de}{it.spec && !showSecond && <span> · {it.spec}</span>}</span>
                        </span>
                        {showSecond && <span className={`${cell} flex min-w-0 items-center py-1 [overflow-wrap:anywhere]`}>{it.spec ? <span>{it.spec}{it.label && <span className="text-neutral-700"> · {it.label}</span>}</span> : it.label}</span>}
                        <span className={`${cell} flex items-center justify-center py-1`}>{formatQty(it.norm_qty)}</span>
                        <span className={`${cell} p-0.5`}>
                          <input
                            inputMode="decimal"
                            disabled={!editable}
                            value={v ? formatQty(v) : ''}
                            onChange={(e) => setItem(it.id, e.target.value)}
                            className={`h-full w-full rounded-sm border px-1 py-1.5 text-center text-base font-bold disabled:opacity-70 ${v > 0 ? 'border-black bg-yellow-200' : 'border-neutral-400 bg-white'}`}
                          />
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            ))}
            {isOpen(loc.id) && !search && !onlyFilled && (
              <button
                onClick={() => {
                  closeSection(loc.id)
                  requestAnimationFrame(() => document.getElementById(`loc-${loc.id}`)?.scrollIntoView({ block: 'start' }))
                }}
                className="flex w-full items-center justify-center gap-2 border-t border-black bg-pdf-location py-2.5 font-semibold"
              >
                ▲ {loc.name_de}{showSecond && loc.label && <span className="font-normal"> · {loc.label}</span>}
              </button>
            )}
          </section>
        )
      })}

      <section className="card p-4">
        <label className="mb-1 block font-semibold">{t('order.comment')}</label>
        <textarea disabled={!editable} rows={3} className={`${input} w-full`} placeholder={t('order.commentHint')} value={comment} onChange={(e) => { setComment(e.target.value); setDirty(true) }} />
      </section>

      {/* Own list can be deleted (to the trash) until the warehouse starts on it. */}
      {editable && (
        <div className="flex flex-col items-stretch gap-1 sm:items-end">
          <button
            className="btn border border-red-200 bg-white font-medium text-red-700 hover:bg-red-50"
            disabled={trash.isPending}
            onClick={async () => {
              if (!(await confirmDialog({ title: t('trash.delete'), message: t('trash.confirmMoveVan'), confirmLabel: t('trash.delete'), danger: true }))) return
              trash.mutate(o.id, { onSuccess: () => { pending.current = null; setDirty(false); setUnsaved('order', false); navigate('/van') } })
            }}
          >
            🗑 {t('trash.delete')}
          </button>
          {trash.error && <p className="text-sm text-red-700">{trash.error.message}</p>}
        </div>
      )}

      {editable && (
        <div className={`fixed inset-x-0 bottom-0 z-20 border-t bg-white p-3 shadow-lg transition-transform duration-200 ${keyboard ? 'pointer-events-none translate-y-full' : ''}`}>
          <div className="mx-auto flex max-w-5xl items-center gap-2">
            <span className="flex-1 text-sm text-neutral-600">{flash ?? (save.error ? <span className="text-red-700">{save.error.message}</span> : dirty ? t('order.unsaved') : '')}</span>
            <button onClick={() => void submit(false)} disabled={save.isPending} className="btn btn-secondary h-12 px-5 text-base">{t('order.save')}</button>
            <button onClick={() => void submit(true)} disabled={save.isPending || filledCount === 0} className="btn btn-primary h-12 px-6 text-base disabled:opacity-40">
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
