import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../lib/auth'
import { db, must } from '../../lib/db'
import { useCreateOrder, useOrders, useOrdersRealtime, useTrashOrder } from '../../lib/orders'
import { addDays, formatDate, todayIso } from '../../lib/dates'
import StatusBadge from '../../components/StatusBadge'
import type { Van } from '../../lib/types'
import { confirmDialog } from '../../lib/dialog'

export default function VanHome() {
  const { t, i18n } = useTranslation()
  const { profile, session } = useAuth()
  const navigate = useNavigate()
  const vanId = profile?.van_id ?? undefined
  const van = useQuery({
    queryKey: ['van', vanId],
    enabled: Boolean(vanId),
    queryFn: async () => must(await db().from('vans').select('id, plate, group_id, groups(id, name)').eq('id', vanId!).single()) as unknown as Van,
  })
  const orders = useOrders({ vanId, includeDrafts: true, from: addDays(todayIso(), -60) })
  useOrdersRealtime()
  const create = useCreateOrder()
  const trash = useTrashOrder()
  const [[w1, w2], setWorkers] = useState<[string, string]>(['', ''])
  const [date, setDate] = useState(addDays(todayIso(), 1))

  if (!vanId) return <p className="card p-6">{t('van.notLinked')}</p>

  const start = async () => {
    const id = await create.mutateAsync({ vanId, loadDate: date, worker1: w1, worker2: w2, userId: session!.user.id })
    navigate(`/van/order/${id}`)
  }
  const input = 'h-11 w-full rounded-xl border border-neutral-300 bg-white px-3'

  return (
    <div className="space-y-4">
      <section className="card p-4">
        <div className="mb-3 flex items-start justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-wide">{van.data?.plate ?? '…'}</h1>
          {van.data?.groups?.name && (
            <div className="text-right leading-tight">
              <div className="text-xs text-neutral-500">{t('role.leader')}</div>
              <div className="mt-1 rounded-full bg-amber-100 px-3 py-0.5 text-xl font-bold text-amber-900">{van.data.groups.name}</div>
            </div>
          )}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <input className={input} value={w1} placeholder={t('van.worker1')} onChange={(e) => setWorkers([e.target.value, w2])} />
          <input className={input} value={w2} placeholder={t('van.worker2')} onChange={(e) => setWorkers([w1, e.target.value])} />
        </div>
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
        <ul className="divide-y">
          {orders.data?.slice().reverse().map((o) => (
            <li key={o.id} className="flex items-center gap-2">
              <Link to={`/van/order/${o.id}`} className="flex min-w-0 flex-1 items-center justify-between gap-2 py-3">
                <span className="font-medium">{formatDate(o.load_date, i18n.language)}</span>
                <StatusBadge order={o} />
              </Link>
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
        {trash.error && <p className="mt-2 text-sm text-red-700">{trash.error.message}</p>}
      </section>
    </div>
  )
}
