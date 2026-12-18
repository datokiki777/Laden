import { useEffect, useRef } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useCatalog } from '../../lib/catalog'
import { db, must } from '../../lib/db'
import { useOrders } from '../../lib/orders'
import { formatDate, fileDay } from '../../lib/dates'
import BackButton from '../../components/BackButton'
import LinesTable, { type Row } from './LinesTable'
import type { OrderLine } from '../../lib/types'
import { useDocTitle } from '../../lib/prefs'
import GermanOnlyToggle from './GermanOnlyToggle'

/** Everything for one loading date: a totals pick list, then one page per van. */
export default function PrintDay() {
  const { date } = useParams()
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage ?? 'de'
  const catalog = useCatalog(lang)
  const orders = useOrders({ from: date, to: date })
  const ids = (orders.data ?? []).map((o) => o.id)
  const lines = useQuery({
    queryKey: ['lines', ids],
    enabled: ids.length > 0,
    queryFn: async () => must(await db().from('order_lines').select('order_id, item_id, requested_qty, issued_qty, picked').in('order_id', ids)) as OrderLine[],
  })
  const leaders = [...new Set((orders.data ?? []).map((o) => o.vans?.groups?.name).filter(Boolean))]
  useDocTitle(orders.data ? `Laden - ${leaders.length ? leaders.join(', ') : ''}${leaders.length ? ' - ' : ''}${date ? fileDay(date) : ''}` : null)

  const ready = Boolean(catalog.data) && !orders.isLoading && !(ids.length > 0 && lines.isLoading)
  // "Print all" on the board opens this page with ?auto: the print dialog opens by itself once everything is loaded.
  // The flag is removed right away, so going back or reloading does not print again; the button stays for a reprint.
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const printed = useRef(false)
  const auto = params.has('auto')
  useEffect(() => {
    if (!auto || !ready || printed.current) return
    printed.current = true
    navigate(`/print/${date}`, { replace: true })
    // not cleared on re-render: removing ?auto above re-runs this effect
    window.setTimeout(() => window.print(), 300)
  }, [auto, ready, date, navigate])

  if (!catalog.data || orders.isLoading || (ids.length > 0 && lines.isLoading)) return <p className="p-6 text-center text-neutral-500">…</p>
  const all = (lines.data ?? []).filter((l) => l.requested_qty > 0)
  const totals = new Map<string, { qty: number; vans: number }>()
  for (const l of all) {
    const cur = totals.get(l.item_id) ?? { qty: 0, vans: 0 }
    totals.set(l.item_id, { qty: cur.qty + Number(l.requested_qty), vans: cur.vans + 1 })
  }
  const totalRows: Row[] = [...totals].map(([itemId, v]) => ({ itemId, qty: v.qty, extra: t('print.fromVans', { count: v.vans }) }))

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <BackButton to="/orders" />
        <div className="flex items-center gap-2">
          <GermanOnlyToggle />
          <button onClick={() => window.print()} className="btn btn-primary" title={t('order.print')}><span aria-hidden>🖨</span> {t('order.print')}</button>
        </div>
      </div>

      <section className="card p-4 print:break-after-page print:p-0 print:shadow-none">
        <h1 className="text-xl font-bold">{t('print.totals')} · {formatDate(date!, lang)}</h1>
        <p className="text-sm text-neutral-500">{orders.data?.map((o) => o.vans?.plate).join(', ')}</p>
        {/* What the small text after each total means, also on paper. */}
        <p className="mb-2 text-xs text-neutral-500">{t('print.totalsHint')}</p>
        <LinesTable rows={totalRows} catalog={catalog.data} compact />
      </section>

      {orders.data?.map((o) => (
        <section key={o.id} className="card p-4 print:break-after-page print:p-0 print:shadow-none">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl font-bold tracking-wide">{o.vans?.plate}</h2>
            <span className="text-sm">{formatDate(o.load_date, lang)} · {o.vans?.groups?.name} · v{o.version}</span>
          </div>
          <p className="mb-2 text-sm text-neutral-600">{[o.worker1, o.worker2].filter(Boolean).join(', ')}</p>
          {o.comment && <p className="mb-2 rounded-xl border-2 border-amber-400 bg-amber-100 p-3 text-base font-medium text-amber-950 print:rounded-none print:border-black"><b>💬 {t('order.comment')}:</b> {o.comment}</p>}
          <LinesTable
            rows={all.filter((l) => l.order_id === o.id).map((l) => ({ itemId: l.item_id, qty: Number(l.requested_qty) }))}
            catalog={catalog.data!}
            compact
          />
        </section>
      ))}
    </div>
  )
}
