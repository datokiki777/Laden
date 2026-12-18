import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../lib/auth'
import { useOrders, useOrdersRealtime, useTrashOrder } from '../../lib/orders'
import { confirmDialog } from '../../lib/dialog'
import { addDays, fileDay, formatDate, formatDateTime, todayIso } from '../../lib/dates'
import StatusBadge from '../../components/StatusBadge'
import { exportOrdersXlsx } from '../../lib/exportExcel'
import { readPref, writePref } from '../../lib/prefs'
import { isUpdated, type Order, type OrderStatus } from '../../lib/types'
import { useGroups } from '../admin/shared'
import Select from '../../components/Select'
import { PrintDaySheets } from './PrintDay'

const STATUSES: (OrderStatus | 'updated' | '')[] = ['', 'sent', 'updated', 'preparing', 'ready', 'issued']

export default function OrdersBoard() {
  const { t, i18n } = useTranslation()
  const { profile } = useAuth()
  const isLeader = profile?.role === 'leader'
  const isAdmin = profile?.role === 'admin'
  // "Print all" prints right here: the day's sheets are rendered for paper only and the print dialog opens
  // once they are loaded, so no in-between page shows up and "back" stays on the board.
  // The sheets stay mounted afterwards (phones may still be reading them for the preview); printing the same day again prints at once.
  const [printDate, setPrintDate] = useState<string | null>(null)
  const [preparing, setPreparing] = useState(false)
  const onPrintReady = useCallback(() => {
    setPreparing(false)
    window.setTimeout(() => window.print(), 100)
  }, [])
  const printDay = (d: string) => {
    if (d === printDate) return window.print()
    setPreparing(true)
    setPrintDate(d)
  }
  const trash = useTrashOrder()
  // Trash straight from the board: admin any list, a leader only before the warehouse starts on it (the database checks too).
  const canTrash = (o: Order) => isAdmin || (isLeader && (o.status === 'draft' || o.status === 'sent'))
  const onTrash = async (o: Order) => {
    if (await confirmDialog({
      title: `${o.vans?.plate ?? ''} · ${formatDate(o.load_date, i18n.language)}`,
      message: t(isAdmin ? 'trash.confirmMove' : 'trash.confirmMoveVan'),
      confirmLabel: t(isAdmin ? 'trash.move' : 'trash.delete'),
      danger: true,
    })) trash.mutate(o.id)
  }
  const today = todayIso()
  // The chosen view is kept on this device, also after the app is closed.
  // "Today" and "Upcoming" stay relative to the current day; a hand-picked period stays as picked.
  type Mode = 'today' | 'upcoming' | 'period' | 'all'
  const MODES: Mode[] = ['today', 'upcoming', 'period', 'all']
  const [mode, setModeState] = useState<Mode>(() => {
    const m = readPref('board.mode')
    return m === 'custom' ? 'period' : MODES.includes(m as Mode) ? (m as Mode) : 'today'
  })
  const [pFrom, setPFrom] = useState(() => readPref('board.from') ?? today)
  const [pTo, setPTo] = useState(() => readPref('board.to') ?? addDays(today, 7))
  const setMode = (m: Mode) => {
    setModeState(m)
    writePref('board.mode', m)
  }
  const setPeriod = (f: string, tt: string) => {
    setPFrom(f)
    setPTo(tt)
    writePref('board.from', f)
    writePref('board.to', tt)
  }
  const from = mode === 'all' ? undefined : mode === 'period' ? pFrom || undefined : today
  const to = mode === 'today' ? today : mode === 'period' ? pTo || undefined : undefined
  const [groupId, setGroupId] = useState('')
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('')
  // Same query (and cache entry) as everywhere else: a narrower select under the same key once made the
  // warehouse "vans" page show every van without a leader until the cache refreshed.
  const groups = useGroups(!isLeader)
  const orders = useOrders({ from, to, groupId: groupId || undefined })
  useOrdersRealtime()

  const list = (orders.data ?? []).filter((o) =>
    !status ? true : status === 'updated' ? isUpdated(o) : o.status === status && !(status === 'sent' && isUpdated(o)),
  )
  const byDate = new Map<string, Order[]>()
  for (const o of list) byDate.set(o.load_date, [...(byDate.get(o.load_date) ?? []), o])
  // "All": newest day first; otherwise the next loading day first.
  const days = [...byDate.entries()]
  if (mode === 'all') days.reverse()
  const field = 'h-10 rounded-xl border border-neutral-300 bg-white px-3 text-sm'
  const [exporting, setExporting] = useState(false)
  const doExport = async () => {
    setExporting(true)
    try {
      await exportOrdersXlsx(list, `Laden_${mode === 'all' ? 'alle' : `${from ? fileDay(from) : ''}_${to ? fileDay(to) : 'offen'}`}.xlsx`)
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
    {printDate && <div className="hidden print:block"><PrintDaySheets key={printDate} date={printDate} onReady={onPrintReady} /></div>}
    <div className={`space-y-4 ${printDate ? 'print:hidden' : ''}`}>
      <div className="card space-y-3 p-3">
        {/* Phone: the four views full width on top, then filters two by two. Wide screens: one row. */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-end">
          <div role="tablist" className="col-span-2 grid h-11 grid-cols-4 gap-1 rounded-xl bg-neutral-100 p-1 text-sm font-semibold sm:inline-grid sm:w-auto">
            {MODES.map((m) => (
              <button
                key={m}
                role="tab"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className={`truncate rounded-lg px-1 text-[13px] transition-all duration-200 sm:px-4 sm:text-sm ${mode === m ? 'bg-brand text-white shadow-sm' : 'text-neutral-600 hover:bg-white/70'}`}
              >
                {m === 'period' && <span className="hidden sm:inline">📅 </span>}{t(`board.${m === 'all' ? 'everything' : m}`)}
              </button>
            ))}
          </div>
          {!isLeader && (
            <label className="min-w-0 text-xs text-neutral-500">{t('role.leader')}
              <Select className={`${field} mt-1 block w-full sm:w-auto`} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                <option value="">{t('board.all')}</option>
                {groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </Select>
            </label>
          )}
          <label className={`min-w-0 text-xs text-neutral-500 ${isLeader ? 'col-span-2 sm:col-span-1' : ''}`}>{t('board.status')}
            <Select className={`${field} mt-1 block w-full sm:w-auto`} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
              {STATUSES.map((s) => <option key={s} value={s}>{s ? t(`status.${s}`) : t('board.all')}</option>)}
            </Select>
          </label>
          <button onClick={() => void doExport()} disabled={exporting || list.length === 0} className="btn col-span-2 border border-green-700/30 bg-green-50 text-green-800 hover:bg-green-100 sm:ml-auto">
            ⬇ Excel
          </button>
        </div>
        {/* Dates only when "Period" is chosen. */}
        {mode === 'period' && (
          <div className="grid animate-[dlg-in_.2s_ease-out] grid-cols-2 gap-2 rounded-xl border border-neutral-200 bg-neutral-50 p-2 sm:flex sm:items-end sm:gap-3">
            <label className="min-w-0 text-xs text-neutral-500">{t('board.from')}
              <input type="date" className={`${field} mt-1 block w-full`} value={pFrom} max={pTo || undefined} onChange={(e) => setPeriod(e.target.value, pTo)} />
            </label>
            <label className="min-w-0 text-xs text-neutral-500">{t('board.to')}
              <input type="date" className={`${field} mt-1 block w-full`} value={pTo} min={pFrom || undefined} onChange={(e) => setPeriod(pFrom, e.target.value)} />
            </label>
            <div className="col-span-2 flex flex-wrap gap-1 sm:pb-1">
              {[7, 14, 30].map((n) => (
                <button key={n} onClick={() => setPeriod(today, addDays(today, n))} className="rounded-full bg-white px-3 py-1 text-xs font-medium ring-1 ring-neutral-200 hover:bg-neutral-100">
                  +{n} {t('board.days')}
                </button>
              ))}
              <button onClick={() => setPeriod(addDays(today, -30), today)} className="rounded-full bg-white px-3 py-1 text-xs font-medium ring-1 ring-neutral-200 hover:bg-neutral-100">
                −30 {t('board.days')}
              </button>
            </div>
          </div>
        )}
      </div>

      {orders.isLoading && <p className="text-center text-neutral-500">…</p>}
      {orders.error && <p className="text-red-700">{orders.error.message}</p>}
      {trash.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{trash.error.message}</p>}
      {!orders.isLoading && list.length === 0 && <p className="card p-6 text-center text-neutral-500">{t('board.empty')}</p>}

      {days.map(([date, os]) => (
        <section key={date} className="overflow-hidden card">
          <div className="flex items-center justify-between bg-brand px-4 py-2 text-white">
            <span className="font-semibold">{formatDate(date, i18n.language)} · {os.length}</span>
            <button type="button" onClick={() => printDay(date)} disabled={preparing} className="rounded-lg bg-white/15 px-3 py-1.5 text-sm font-medium transition hover:bg-white/25 disabled:opacity-60">🖨 {preparing && printDate === date ? '…' : t('board.printAll')}</button>
          </div>
          <ul className="divide-y divide-neutral-200">
            {os.map((o) => (
              <li key={o.id} className={`flex items-stretch ${isUpdated(o) ? 'bg-red-50' : ''}`}>
                {/* Phone: plate + workers | leader, then status | time. Wide screens: one line with the leader at the far right. */}
                <Link to={`/orders/${o.id}`} className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_minmax(6rem,auto)]">
                  <span className="min-w-0 sm:order-1">
                    <span className="text-lg font-bold tracking-wide">{o.vans?.plate}</span>
                    <span className="ml-2 text-sm text-neutral-500">{[o.worker1, o.worker2].filter(Boolean).join(', ')}</span>
                  </span>
                  <span className="justify-self-end sm:order-4">{o.vans?.groups?.name && <span className="rounded-full bg-amber-100 px-3 py-0.5 text-base font-bold text-amber-900">{o.vans.groups.name}</span>}</span>
                  <span className="sm:order-3"><StatusBadge order={o} /></span>
                  <span className="text-right text-xs text-neutral-400 sm:order-2">{o.last_sent_at ? formatDateTime(o.last_sent_at, i18n.language) : ''}</span>
                </Link>
                {canTrash(o) && (
                  <button
                    type="button"
                    className="w-12 shrink-0 border-l border-neutral-100 text-lg text-neutral-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                    aria-label={t(isAdmin ? 'trash.move' : 'trash.delete')}
                    title={t(isAdmin ? 'trash.move' : 'trash.delete')}
                    disabled={trash.isPending}
                    onClick={() => void onTrash(o)}
                  >🗑</button>
                )}
                {/* keeps the columns lined up on rows that can no longer be deleted */}
                {isLeader && !canTrash(o) && <span className="w-12 shrink-0 border-l border-neutral-100" title={t('trash.vanLocked')} />}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
    </>
  )
}
