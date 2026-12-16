import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { db, must } from '../../lib/db'
import { ORDER_SELECT } from '../../lib/orders'
import { formatDate, formatDateTime } from '../../lib/dates'
import StatusBadge from '../../components/StatusBadge'
import type { Order } from '../../lib/types'
import { Card, ErrorText, btnDanger, btnLight } from './shared'
import { confirmDialog } from '../../lib/dialog'

type TrashRow = Order & { deleter?: { display_name: string | null; role: string } | null }

const KEEP_DAYS = 30
const daysLeft = (deletedAt: string) => Math.max(0, KEEP_DAYS - Math.floor((Date.now() - Date.parse(deletedAt)) / 86_400_000))

/** Admin: lists in the trash. Restore, delete one for good, or empty the whole trash. */
export default function TrashTab() {
  const { t, i18n } = useTranslation()
  const qc = useQueryClient()
  // Old entries are removed when the trash is opened too (in case the daily job is not set up).
  useEffect(() => {
    void db().rpc('purge_old_trash').then(() => qc.invalidateQueries({ queryKey: ['trash'] }))
  }, [qc])
  const trash = useQuery({
    queryKey: ['trash'],
    queryFn: async () => must(await db().from('orders').select(`${ORDER_SELECT}, deleter:profiles!orders_deleted_by_fkey(display_name, role)`).not('deleted_at', 'is', null).order('deleted_at', { ascending: false })) as unknown as TrashRow[],
  })
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['trash'] })
    void qc.invalidateQueries({ queryKey: ['orders'] })
  }
  const restore = useMutation({
    mutationFn: async (id: string) => {
      const r = await db().rpc('restore_order', { p_order: id })
      if (r.error) throw new Error(r.error.message.includes('restore_conflict') ? t('trash.conflict') : r.error.message)
    },
    onSuccess: refresh,
  })
  const del = useMutation({
    mutationFn: async (id: string | null) => must(await db().rpc('delete_trashed', id ? { p_order: id } : {})),
    onSuccess: refresh,
  })
  const rows = trash.data ?? []

  return (
    <Card
      title={`${t('admin.tab.trash')} (${rows.length})`}
      right={rows.length > 0 && (
        <button className={btnDanger} disabled={del.isPending} onClick={async () => (await confirmDialog({ message: t('trash.confirmEmpty', { count: rows.length }), confirmLabel: t('trash.emptyAll'), danger: true })) && del.mutate(null)}>
          🗑 {t('trash.emptyAll')}
        </button>
      )}
    >
      <p className="mb-2 text-sm text-neutral-500">{t('trash.hint')}</p>
      <ErrorText error={trash.error ?? restore.error ?? del.error} />
      {!trash.isLoading && rows.length === 0 && <p className="py-6 text-center text-neutral-500">{t('trash.empty')}</p>}
      <div className="divide-y">
        {rows.map((o) => {
          const left = daysLeft(o.deleted_at!)
          return (
            // Phone: plate + leader, then dates, then buttons. Wide screens: one line.
            <div key={o.id} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/orders/${o.id}`} className="text-lg font-bold tracking-wide underline-offset-2 hover:underline">{o.vans?.plate}</Link>
                  <span className="text-sm">{formatDate(o.load_date, i18n.language)}</span>
                  {o.vans?.groups?.name && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">{o.vans.groups.name}</span>}
                  <StatusBadge order={o} />
                </div>
                <div className="mt-0.5 text-xs text-neutral-500">
                  {t('trash.deletedAt')}: {formatDateTime(o.deleted_at!, i18n.language)}
                  {o.deleter && (o.deleter.role === 'van'
                    ? <> · <span className="font-semibold text-neutral-700">🚐 {t('trash.byVan')}</span></>
                    : <> · {t('trash.deletedBy')}: <span className="font-semibold text-neutral-700">{o.deleter.display_name}</span></>)}
                  {' · '}<span className={left <= 3 ? 'font-semibold text-red-700' : ''}>{t('trash.daysLeft', { count: left })}</span>
                </div>
              </div>
              <div className="flex gap-2 [&>button]:flex-1 sm:[&>button]:flex-none">
                <button className={btnLight} disabled={restore.isPending} onClick={() => restore.mutate(o.id)}>↩ {t('trash.restore')}</button>
                <button className={btnDanger} disabled={del.isPending} onClick={async () => (await confirmDialog({ message: t('trash.confirmDeleteNow', { plate: o.vans?.plate }), confirmLabel: t('trash.deleteNow'), danger: true })) && del.mutate(o.id)}>{t('trash.deleteNow')}</button>
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )
}
