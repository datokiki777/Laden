import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../lib/auth'
import { db, must } from '../../lib/db'
import { useCreateOrder, useOrders, useOrdersRealtime, useSendOrder, useTrashOrder } from '../../lib/orders'
import { addDays, formatDate, formatDateTime, todayIso } from '../../lib/dates'
import { loadDraft } from '../../lib/draft'
import StatusBadge from '../../components/StatusBadge'
import type { Order, Van } from '../../lib/types'
import { confirmDialog } from '../../lib/dialog'

export default function VanHome() {
  const { t, i18n } = useTranslation()
  const { profile, session } = useAuth()
  const navigate = useNavigate()
  const vanId = profile?.van_id ?? undefined
  const van = useQuery({
    queryKey: ['van', vanId],
    enabled: Boolean(vanId),
    queryFn: async () => must(await db().from('vans').select('*, groups(id, name)').eq('id', vanId!).single()) as unknown as Van,
  })
  const orders = useOrders({ vanId, includeDrafts: true, from: addDays(todayIso(), -60) })
  useOrdersRealtime()
  const create = useCreateOrder()
  const trash = useTrashOrder()
  const send = useSendOrder()
  const [showCrew, setShowCrew] = useState(false)
  const [[w1, w2], setWorkers] = useState<[string, string]>(['', ''])
  const [date, setDate] = useState(addDays(todayIso(), 1))
  // The leader keeps the van's fitters; they fill the fields until someone here types other names.
  const [crewFrom, setCrewFrom] = useState<Van | undefined>(undefined)
  if (van.data && van.data !== crewFrom) {
    setCrewFrom(van.data)
    if (!w1 && !w2) setWorkers([van.data.worker1 ?? '', van.data.worker2 ?? ''])
  }

  if (!vanId) return <p className="card p-6">{t('van.notLinked')}</p>

  const start = async () => {
    const id = await create.mutateAsync({ vanId, loadDate: date, worker1: w1, worker2: w2, userId: session!.user.id })
    navigate(`/van/order/${id}`)
  }
  const input = 'h-11 w-full rounded-xl border border-neutral-300 bg-white px-3'

  // Tapping the status capsule: a draft can be sent from here, other lists show what their status means.
  const onStatus = async (o: Order) => {
    const day = formatDate(o.load_date, i18n.language)
    if (o.status === 'draft') {
      if (loadDraft(o.id)) {
        // unsaved input on this device: it has to be looked at in the list first
        if (await confirmDialog({ title: day, message: t('van.sendUnsaved'), confirmLabel: t('van.openList') })) navigate(`/van/order/${o.id}`)
        return
      }
      if (await confirmDialog({ title: day, message: t('van.sendConfirm'), confirmLabel: `📤 ${t('order.send')}` })) send.mutate(o.id)
      return
    }
    const info = o.status === 'sent'
      ? t('van.statusSent', { time: o.last_sent_at ? formatDateTime(o.last_sent_at) : '' })
      : t(`van.statusInfo.${o.status}`)
    if (await confirmDialog({ title: `${day} · ${t(`status.${o.status}`)}`, message: info, confirmLabel: t('van.openList') })) navigate(`/van/order/${o.id}`)
  }

  return (
    <div className="space-y-4">
      {/* Van, leader and crew: folded by default to one line; tap to enter the worker names. */}
      <section className="card overflow-hidden">
        <button type="button" onClick={() => setShowCrew((v) => !v)} aria-expanded={showCrew} className="flex w-full items-center gap-3 px-4 py-3 text-left">
          <span className="text-2xl font-bold tracking-wide">{van.data?.plate ?? '…'}</span>
          {van.data?.groups?.name && <span className="truncate rounded-full bg-amber-100 px-3 py-0.5 text-base font-bold text-amber-900">{van.data.groups.name}</span>}
          <span className="ml-auto flex min-w-0 items-center gap-2 text-sm text-neutral-500">
            <span className="truncate">{[w1, w2].filter(Boolean).join(', ') || `👷 ${t('van.crew')}`}</span>
            <span className={`transition-transform duration-200 ${showCrew ? 'rotate-180' : ''}`}>▾</span>
          </span>
        </button>
        {showCrew && (
          <div className="grid animate-[dlg-in_.15s_ease-out] gap-2 border-t border-neutral-100 p-4 pt-3 sm:grid-cols-2">
            {van.data?.groups?.name && <p className="text-xs text-neutral-500 sm:col-span-2">{t('role.leader')}: <b className="text-neutral-800">{van.data.groups.name}</b></p>}
            <input className={input} value={w1} placeholder={t('van.worker1')} onChange={(e) => setWorkers([e.target.value, w2])} />
            <input className={input} value={w2} placeholder={t('van.worker2')} onChange={(e) => setWorkers([w1, e.target.value])} />
          </div>
        )}
      </section>

      <section className="card p-4">
        <h2 className="mb-2 font-semibold">{t('van.newOrder')}</h2>
        <div className="flex gap-2">
          <label className="flex-1">
            <span className="mb-1 block text-xs text-neutral-500">{t('order.loadDate')}</span>
            <input type="date" className={input} value={date} min={todayIso()} onChange={(e) => setDate(e.target.value)} />
          </label>
          <button onClick={() => void start()} disabled={!date || create.isPending} className="btn btn-primary h-11 self-end px-5 text-base">
            {t('van.open')}
          </button>
        </div>
        {create.error && <p className="mt-2 text-sm text-red-700">{create.error.message}</p>}
      </section>

      <section className="card p-4">
        <h2 className="mb-2 font-semibold">{t('van.myOrders')}</h2>
        {orders.data?.length === 0 && <p className="text-sm text-neutral-500">{t('van.noOrders')}</p>}
        <ul className="divide-y divide-neutral-200">
          {orders.data?.slice().reverse().map((o) => (
            <li key={o.id} className="flex items-center gap-2">
              <Link to={`/van/order/${o.id}`} className="min-w-0 flex-1 py-3 font-medium">{formatDate(o.load_date, i18n.language)}</Link>
              {/* Status as a capsule button: a draft can be sent from here. */}
              <button
                type="button"
                onClick={() => void onStatus(o)}
                disabled={send.isPending}
                className="shrink-0 rounded-full p-0.5 transition hover:ring-2 hover:ring-neutral-300 active:scale-95 [&>span]:px-3 [&>span]:py-1.5 [&>span]:text-sm"
              >
                <StatusBadge order={o} />
              </button>
              {/* Own list can be deleted until the warehouse starts on it. */}
              {(o.status === 'draft' || o.status === 'sent') ? (
                <button
                  aria-label={t('trash.delete')}
                  title={t('trash.delete')}
                  disabled={trash.isPending}
                  onClick={async () => (await confirmDialog({ title: `${t('trash.delete')}: ${formatDate(o.load_date, i18n.language)}`, message: t('trash.confirmMoveVan'), confirmLabel: t('trash.delete'), danger: true })) && trash.mutate(o.id)}
                  className="btn h-10 w-10 shrink-0 border border-red-200 bg-white p-0 text-red-700 hover:bg-red-50 sm:w-auto sm:px-3"
                >
                  🗑<span className="hidden text-sm font-medium sm:inline">{t('trash.delete')}</span>
                </button>
              ) : <span className="w-10 shrink-0 sm:w-[7.5rem]" />}
            </li>
          ))}
        </ul>
        {(trash.error ?? send.error) && <p className="mt-2 text-sm text-red-700">{(trash.error ?? send.error)?.message}</p>}
        {send.isSuccess && <p className="mt-2 text-sm text-green-700">✓ {t('order.sentOk')}</p>}
      </section>
    </div>
  )
}
