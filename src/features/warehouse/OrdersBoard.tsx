import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../lib/auth'
import { db, must } from '../../lib/db'
import { useOrders, useOrdersRealtime } from '../../lib/orders'
import { addDays, formatDate, formatDateTime, todayIso } from '../../lib/dates'
import StatusBadge from '../../components/StatusBadge'
import { exportOrdersXlsx } from '../../lib/exportExcel'
import { readPref, writePref } from '../../lib/prefs'
import { isUpdated, type Group, type Order, type OrderStatus } from '../../lib/types'

const STATUSES: (OrderStatus | 'updated' | '')[] = ['', 'sent', 'updated', 'preparing', 'ready', 'issued']

export default function OrdersBoard() {
  const { t, i18n } = useTranslation()
  const { profile } = useAuth()
  const isLeader = profile?.role === 'leader'
  const today = todayIso()
  // The chosen range is kept on this device, also after the app is closed.
  // "Today" and "Upcoming" stay relative to the current day; hand-picked dates stay as picked.
  const mode = readPref('board.mode')
  const [from, setFromState] = useState(() => (mode === 'custom' ? readPref('board.from') : null) ?? today)
  const [to, setToState] = useState(() => (mode === 'custom' ? readPref('board.to') ?? '' : mode === 'today' ? today : addDays(today, 21)))
  const setRange = (f: string, tt: string, m: 'today' | 'upcoming' | 'custom') => {
    setFromState(f)
    setToState(tt)
    writePref('board.mode', m)
    writePref('board.from', m === 'custom' ? f : null)
    writePref('board.to', m === 'custom' ? tt : null)
  }
  const setFrom = (v: string) => setRange(v || today, to, 'custom')
  const setTo = (v: string) => setRange(from, v, 'custom')
  const todayOnly = from === today && to === today
  const upcoming = from === today && to === addDays(today, 21)
  const showToday = () => setRange(today, today, 'today')
  const showUpcoming = () => setRange(today, addDays(today, 21), 'upcoming')
  const [groupId, setGroupId] = useState('')
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('')
  const groups = useQuery({
    queryKey: ['groups'],
    enabled: !isLeader,
    queryFn: async () => must(await db().from('groups').select('id, name').order('sort_order').order('name')) as Group[],
  })
  const orders = useOrders({ from, to: to || undefined, groupId: groupId || undefined })
  useOrdersRealtime()

  const list = (orders.data ?? []).filter((o) =>
    !status ? true : status === 'updated' ? isUpdated(o) : o.status === status && !(status === 'sent' && isUpdated(o)),
  )
  const byDate = new Map<string, Order[]>()
  for (const o of list) byDate.set(o.load_date, [...(byDate.get(o.load_date) ?? []), o])
  const field = 'rounded-lg border border-neutral-300 bg-white px-2 py-2 text-sm'
  const [exporting, setExporting] = useState(false)
  const doExport = async () => {
    setExporting(true)
    try {
      await exportOrdersXlsx(list, `Laden_${from}_${to || from}.xlsx`)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2 rounded-xl bg-white p-3 shadow-sm">
        {/* Quick range: phones get it full width on top, wider screens keep it inline with the filters. */}
        <div className="flex w-full overflow-hidden rounded-lg border border-brand text-sm font-semibold sm:w-auto sm:self-end">
          <button onClick={showToday} className={`flex-1 px-4 py-2 ${todayOnly ? 'bg-brand text-white' : 'bg-white text-brand'}`}>{t('board.today')}</button>
          <button onClick={showUpcoming} className={`flex-1 border-l border-brand px-4 py-2 ${upcoming ? 'bg-brand text-white' : 'bg-white text-brand'}`}>{t('board.upcoming')}</button>
        </div>
        <label className="text-xs text-neutral-500">{t('board.from')}<input type="date" className={`${field} mt-1 block`} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-xs text-neutral-500">{t('board.to')}<input type="date" className={`${field} mt-1 block`} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        {!isLeader && (
          <label className="text-xs text-neutral-500">{t('role.leader')}
            <select className={`${field} mt-1 block`} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              <option value="">{t('board.all')}</option>
              {groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </label>
        )}
        <label className="text-xs text-neutral-500">{t('board.status')}
          <select className={`${field} mt-1 block`} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            {STATUSES.map((s) => <option key={s} value={s}>{s ? t(`status.${s}`) : t('board.all')}</option>)}
          </select>
        </label>
        <button onClick={() => void doExport()} disabled={exporting || list.length === 0} className="ml-auto rounded-lg border border-green-700 px-3 py-2 text-sm font-semibold text-green-800 disabled:opacity-40">
          ⬇ Excel
        </button>
      </div>

      {orders.isLoading && <p className="text-center text-neutral-500">…</p>}
      {orders.error && <p className="text-red-700">{orders.error.message}</p>}
      {!orders.isLoading && list.length === 0 && <p className="rounded-xl bg-white p-6 text-center text-neutral-500">{t('board.empty')}</p>}

      {[...byDate.entries()].map(([date, os]) => (
        <section key={date} className="overflow-hidden rounded-xl bg-white shadow-sm">
          <div className="flex items-center justify-between bg-brand px-4 py-2 text-white">
            <span className="font-semibold">{formatDate(date, i18n.language)} · {os.length}</span>
            <Link to={`/print/${date}`} className="rounded bg-white/15 px-3 py-1 text-sm">🖨 {t('board.printAll')}</Link>
          </div>
          <ul className="divide-y">
            {os.map((o) => (
              <li key={o.id}>
                {/* Phone: plate + workers | leader, then status | time. Wide screens: one line with the leader at the far right. */}
                <Link to={`/orders/${o.id}`} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_minmax(6rem,auto)] ${isUpdated(o) ? 'bg-red-50' : ''}`}>
                  <span className="min-w-0 sm:order-1">
                    <span className="text-lg font-bold tracking-wide">{o.vans?.plate}</span>
                    <span className="ml-2 text-sm text-neutral-500">{[o.worker1, o.worker2].filter(Boolean).join(', ')}</span>
                  </span>
                  <span className="justify-self-end sm:order-4">{o.vans?.groups?.name && <span className="rounded-full bg-amber-100 px-3 py-0.5 text-base font-bold text-amber-900">{o.vans.groups.name}</span>}</span>
                  <span className="sm:order-3"><StatusBadge order={o} /></span>
                  <span className="text-right text-xs text-neutral-400 sm:order-2">{o.last_sent_at ? formatDateTime(o.last_sent_at, i18n.language) : ''}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
