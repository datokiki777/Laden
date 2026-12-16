import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../lib/auth'
import { db, must } from '../lib/db'
import { formatDate, formatDateTime } from '../lib/dates'

interface Ev {
  id: number
  type: 'sent' | 'updated' | 'status'
  diff: { to?: string; version?: number }
  created_at: string
  order_id: string
  orders: { load_date: string; vans: { plate: string } | null } | null
}

/** Unseen events since the last visit; shown once when the app opens, mirrored on the app icon badge. */
function useUnseen() {
  const { profile } = useAuth()
  return useQuery({
    queryKey: ['unseen', profile?.id],
    enabled: Boolean(profile),
    refetchInterval: 60_000,
    queryFn: async () => {
      const seen = must(await db().from('seen_state').select('last_seen_at').eq('user_id', profile!.id).maybeSingle()) as { last_seen_at: string } | null
      if (!seen) {
        must(await db().from('seen_state').insert({ user_id: profile!.id }).select('user_id'))
        return [] as Ev[]
      }
      const types = profile!.role === 'van' ? ['status'] : ['sent', 'updated']
      const rows = must(await db().from('order_events')
        .select('id, type, diff, created_at, order_id, orders(load_date, vans(plate))')
        .gt('created_at', seen.last_seen_at)
        .neq('actor_id', profile!.id)
        .in('type', types)
        .order('created_at', { ascending: false })
        .limit(50)) as unknown as Ev[]
      return rows
    },
  })
}

export default function WhatsNew() {
  const { t, i18n } = useTranslation()
  const { profile } = useAuth()
  const qc = useQueryClient()
  const unseen = useUnseen()
  const [dismissed, setDismissed] = useState(false)
  const events = unseen.data ?? []

  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
    if (events.length) void nav.setAppBadge?.(events.length).catch(() => {})
    else void nav.clearAppBadge?.().catch(() => {})
  }, [events.length])

  if (!profile || dismissed || events.length === 0) return null
  const markSeen = async () => {
    setDismissed(true)
    await db().from('seen_state').upsert({ user_id: profile.id, last_seen_at: new Date().toISOString() })
    void qc.invalidateQueries({ queryKey: ['unseen'] })
  }
  const base = profile.role === 'van' ? '/van/order/' : '/orders/'

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 p-3 sm:items-center print:hidden">
      <div className="max-h-[80vh] w-full max-w-md overflow-auto rounded-2xl bg-white p-4 shadow-xl">
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
          <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-red-600 px-1.5 text-sm text-white">{events.length}</span>
          {t('news.title')}
        </h2>
        <ul className="divide-y">
          {events.map((e) => (
            <li key={e.id}>
              <Link to={`${base}${e.order_id}`} onClick={() => void markSeen()} className="flex items-center justify-between gap-2 py-2">
                <span>
                  <b>{e.orders?.vans?.plate}</b> · {e.orders && formatDate(e.orders.load_date, i18n.language)}
                  <span className={`ml-2 text-sm ${e.type === 'updated' ? 'text-red-700' : 'text-neutral-600'}`}>
                    {e.type === 'status' ? t(`status.${e.diff.to}`) : t(`news.${e.type}`)}
                  </span>
                </span>
                <span className="text-xs text-neutral-400">{formatDateTime(e.created_at, i18n.language)}</span>
              </Link>
            </li>
          ))}
        </ul>
        <button onClick={() => void markSeen()} className="mt-3 w-full rounded-lg bg-brand py-3 font-semibold text-white">OK</button>
      </div>
    </div>
  )
}
