import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import i18n from 'i18next'
import { db, must } from './db'
import { clearDraft } from './draft'
import type { Order, OrderEvent, OrderLine, OrderStatus } from './types'

// '*' also brings deleted_at once the trash migration ran; trashed lists are filtered out in the app.
export const ORDER_SELECT = '*, vans(id, plate, group_id, groups(id, name))'

export interface OrderFilter { from?: string; to?: string; groupId?: string; vanId?: string; includeDrafts?: boolean }

/** RLS decides what each role sees; filters only narrow it. */
export function useOrders(f: OrderFilter) {
  return useQuery({
    queryKey: ['orders', f],
    queryFn: async () => {
      let q = db().from('orders').select(f.groupId ? ORDER_SELECT.replace('vans(', 'vans!inner(') : ORDER_SELECT)
      if (f.from) q = q.gte('load_date', f.from)
      if (f.to) q = q.lte('load_date', f.to)
      if (f.vanId) q = q.eq('van_id', f.vanId)
      if (f.groupId) q = q.eq('vans.group_id', f.groupId)
      if (!f.includeDrafts) q = q.neq('status', 'draft')
      const rows = must(await q.order('load_date').order('updated_at', { ascending: false })) as unknown as Order[]
      return rows.filter((o) => !o.deleted_at)
    },
  })
}

export function useOrder(id: string | undefined) {
  return useQuery({
    queryKey: ['order', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const [o, lines, events] = await Promise.all([
        db().from('orders').select(ORDER_SELECT).eq('id', id!).single(),
        db().from('order_lines').select('order_id, item_id, requested_qty, issued_qty, picked').eq('order_id', id!),
        db().from('order_events').select('id, order_id, type, diff, created_at').eq('order_id', id!).order('created_at', { ascending: false }),
      ])
      return {
        order: must(o) as unknown as Order,
        lines: must(lines) as OrderLine[],
        events: must(events) as OrderEvent[],
      }
    },
  })
}

/** Changes of the latest send, item id -> [old, new]. Empty for a first send. */
export function latestChanges(events: OrderEvent[]) {
  const last = events.find((e) => e.type === 'sent' || e.type === 'updated')
  return last?.type === 'updated' ? (last.diff.changes ?? {}) : {}
}

export function useCreateOrder() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { vanId: string; loadDate: string; worker1: string; worker2: string; userId: string }) => {
      const res = await db().from('orders')
        .insert({ van_id: v.vanId, load_date: v.loadDate, worker1: v.worker1, worker2: v.worker2, created_by: v.userId })
        .select('id').single()
      if (res.error?.code === '23505') {
        const rows = must(await db().from('orders').select('*').eq('van_id', v.vanId).eq('load_date', v.loadDate)) as { id: string; deleted_at?: string | null }[]
        return (rows.find((r) => !r.deleted_at) ?? rows[0]).id
      }
      return (must(res) as { id: string }).id
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['orders'] }),
  })
}

export interface SaveOrderInput {
  orderId: string
  qty: Record<string, number>
  comment: string
  worker1: string
  worker2: string
  loadDate: string
  send: boolean
}

export function useSaveOrder() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: SaveOrderInput) => {
      must(await db().from('orders')
        .update({ comment: v.comment || null, worker1: v.worker1, worker2: v.worker2, load_date: v.loadDate })
        .eq('id', v.orderId).select('id'))
      const rows = Object.entries(v.qty).filter(([, q]) => q > 0)
        .map(([item_id, requested_qty]) => ({ order_id: v.orderId, item_id, requested_qty }))
      const keep = rows.map((r) => r.item_id)
      let del = db().from('order_lines').delete().eq('order_id', v.orderId)
      if (keep.length) del = del.not('item_id', 'in', `(${keep.join(',')})`)
      must(await del.select('item_id'))
      if (rows.length) must(await db().from('order_lines').upsert(rows, { onConflict: 'order_id,item_id' }).select('item_id'))
      if (v.send) must(await db().rpc('submit_order', { p_order: v.orderId }))
    },
    onSuccess: (_d, v) => {
      void qc.invalidateQueries({ queryKey: ['orders'] })
      void qc.invalidateQueries({ queryKey: ['order', v.orderId] })
    },
  })
}

/** Send a saved list as it is (from the van's home screen). Refuses an empty list. */
export function useSendOrder() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (orderId: string) => {
      const n = await db().from('order_lines').select('item_id', { count: 'exact', head: true }).eq('order_id', orderId).gt('requested_qty', 0)
      if (n.error) throw new Error(n.error.message)
      if (!n.count) throw new Error(i18n.t('van.sendEmpty'))
      must(await db().rpc('submit_order', { p_order: orderId }))
    },
    onSuccess: (_d, id) => {
      void qc.invalidateQueries({ queryKey: ['orders'] })
      void qc.invalidateQueries({ queryKey: ['order', id] })
    },
  })
}

export function useSetStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { orderId: string; status: OrderStatus }) =>
      must(await db().rpc('set_order_status', { p_order: v.orderId, p_status: v.status })),
    onSuccess: (_d, v) => {
      void qc.invalidateQueries({ queryKey: ['orders'] })
      void qc.invalidateQueries({ queryKey: ['order', v.orderId] })
    },
  })
}

export function useTogglePicked() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { orderId: string; itemId: string; picked: boolean }) =>
      must(await db().from('order_lines').update({ picked: v.picked }).eq('order_id', v.orderId).eq('item_id', v.itemId).select('item_id')),
    onSuccess: (_d, v) => void qc.invalidateQueries({ queryKey: ['order', v.orderId] }),
  })
}

/** Live refresh: any order change re-fetches lists and the open order. */
export function useOrdersRealtime() {
  const qc = useQueryClient()
  useEffect(() => {
    const ch = db().channel('orders-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (p) => {
        void qc.invalidateQueries({ queryKey: ['orders'] })
        const id = (p.new as { id?: string })?.id ?? (p.old as { id?: string })?.id
        if (id) void qc.invalidateQueries({ queryKey: ['order', id] })
      })
      .subscribe()
    return () => void db().removeChannel(ch)
  }, [qc])
}

/** Move a list to the trash (kept 30 days, then deleted for good).
 *  Admin: any list. Van: its own list while the warehouse has not started on it (draft/sent). */
export function useTrashOrder() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (orderId: string) => {
      const r = await db().rpc('trash_order', { p_order: orderId })
      if (r.error) throw new Error(r.error.message.includes('van_trash_locked') ? i18n.t('trash.vanLocked') : r.error.message)
      clearDraft(orderId)
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['orders'] })
      void qc.invalidateQueries({ queryKey: ['trash'] })
    },
  })
}
