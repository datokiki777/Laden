import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../lib/auth'
import { useCatalog, formatQty } from '../../lib/catalog'
import { latestChanges, useOrder, useOrdersRealtime, useSetStatus, useTogglePicked } from '../../lib/orders'
import { formatDate, formatDateTime } from '../../lib/dates'
import BackButton from '../../components/BackButton'
import StatusBadge from '../../components/StatusBadge'
import LinesTable, { type Row } from './LinesTable'
import type { OrderStatus } from '../../lib/types'
import { useDocTitle } from '../../lib/prefs'
import GermanOnlyToggle from './GermanOnlyToggle'

const NEXT: OrderStatus[] = ['sent', 'preparing', 'ready', 'issued']

export default function OrderView() {
  const { id } = useParams()
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage ?? 'de'
  const { profile } = useAuth()
  const staff = profile?.role === 'warehouse' || profile?.role === 'admin'
  const catalog = useCatalog(lang)
  const q = useOrder(id)
  const setStatus = useSetStatus()
  const pick = useTogglePicked()
  useOrdersRealtime()
  const leader = q.data?.order.vans?.groups?.name
  useDocTitle(q.data ? `Laden - ${leader ?? q.data.order.vans?.plate ?? ''}` : null)

  if (q.isLoading || catalog.isLoading) return <p className="p-6 text-center text-neutral-500">…</p>
  if (!q.data || !catalog.data) return <p className="p-6 text-red-700">{q.error?.message}</p>
  const { order: o, lines, events } = q.data
  const changes = latestChanges(events)
  const rows: Row[] = lines
    .filter((l) => l.requested_qty > 0)
    .map((l) => ({ itemId: l.item_id, qty: Number(l.requested_qty), picked: l.picked, ...(l.item_id in changes ? { old: changes[l.item_id][0] } : {}) }))
  const removed = Object.entries(changes).filter(([, [, now]]) => now == null)
  const pickedCount = rows.filter((r) => r.picked).length

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between print:hidden">
        <BackButton to="/orders" />
        <div className="flex items-center gap-2">
          <GermanOnlyToggle />
          <button onClick={() => window.print()} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">🖨 {t('order.print')}</button>
        </div>
      </div>

      <section className="rounded-xl bg-white p-4 shadow-sm print:rounded-none print:p-0 print:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold tracking-wide">{o.vans?.plate}</h1>
          <StatusBadge order={o} />
        </div>
        <div className="mt-1 grid gap-x-6 text-sm text-neutral-600 sm:grid-cols-2">
          <span>{t('order.loadDate')}: <b>{formatDate(o.load_date, lang)}</b></span>
          <span>{t('role.leader')}: {o.vans?.groups?.name ?? '—'}</span>
          <span>{t('van.workers')}: {[o.worker1, o.worker2].filter(Boolean).join(', ') || '—'}</span>
          {o.last_sent_at && <span>{t('order.lastSent')}: {formatDateTime(o.last_sent_at, lang)} (v{o.version})</span>}
        </div>
        {o.comment && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm"><b>{t('order.comment')}:</b> {o.comment}</p>}
      </section>

      {Object.keys(changes).length > 0 && (
        <section className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm print:border-black print:bg-white">
          <b className="text-red-700">{t('order.changedSince', { version: o.version - 1 })}</b>
          {removed.length > 0 && (
            <ul className="mt-1 list-inside list-disc">
              {removed.map(([itemId, [old]]) => {
                const it = catalog.data!.itemsById.get(itemId)
                return <li key={itemId}><span className="line-through">{it?.name_de} {it?.spec}</span> ({formatQty(old)} → 0)</li>
              })}
            </ul>
          )}
        </section>
      )}

      {staff && (
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {NEXT.map((s) => (
            <button
              key={s}
              disabled={o.status === s || setStatus.isPending}
              onClick={() => setStatus.mutate({ orderId: o.id, status: s })}
              className={`rounded-lg px-3 py-2 text-sm font-semibold ${o.status === s ? 'bg-brand text-white' : 'border border-neutral-300 bg-white'}`}
            >
              {t(`status.${s}`)}
            </button>
          ))}
          <span className="ml-auto text-sm text-neutral-500">{t('order.picked')}: {pickedCount}/{rows.length}</span>
        </div>
      )}
      {setStatus.error && <p className="text-sm text-red-700">{setStatus.error.message}</p>}

      <section className="overflow-x-auto rounded-xl bg-white p-2 shadow-sm print:p-0 print:shadow-none">
        <LinesTable
          rows={rows}
          catalog={catalog.data}
          onPick={staff ? (itemId, picked) => pick.mutate({ orderId: o.id, itemId, picked }) : undefined}
        />
      </section>
    </div>
  )
}
