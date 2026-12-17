// Hand-written row types; replace with `supabase gen types typescript` once the CLI is linked.
export type AppRole = 'van' | 'leader' | 'warehouse' | 'admin'
export type OrderStatus = 'draft' | 'sent' | 'preparing' | 'ready' | 'issued'
export const LANGUAGES = ['de', 'en', 'ka', 'ro', 'bg', 'sl'] as const
export type Lang = (typeof LANGUAGES)[number]

export interface Profile {
  id: string
  role: AppRole
  display_name: string | null
  language: string
  group_id: string | null
  van_id: string | null
}

export interface Group { id: string; name: string; lang?: string | null }
export interface Van { id: string; plate: string; group_id: string | null; worker1?: string | null; worker2?: string | null; groups?: Group | null }

export interface Location { id: string; name_de: string; sort_order: number }
export interface Container { id: string; location_id: string; name_de: string; sort_order: number }
export interface Item {
  id: string
  container_id: string
  category_de: string | null
  name_de: string
  spec: string | null
  norm_qty: number | null
  unit: string | null
  image_path: string | null
  sort_order: number
}

export interface Order {
  id: string
  van_id: string
  load_date: string
  status: OrderStatus
  version: number
  comment: string | null
  worker1: string | null
  worker2: string | null
  submitted_at: string | null
  last_sent_at: string | null
  updated_at: string
  /** Set when the admin moved the list to the trash (only the admin can still see it). */
  deleted_at?: string | null
  vans?: Van | null
}

export interface OrderLine {
  order_id: string
  item_id: string
  requested_qty: number
  issued_qty: number | null
  picked: boolean
}

export interface OrderEvent {
  id: number
  order_id: string
  type: 'sent' | 'updated' | 'status'
  diff: {
    version?: number
    changes?: Record<string, [number | null, number | null]>
    from?: OrderStatus
    to?: OrderStatus
  }
  created_at: string
}

/** Sent orders that were re-sent after the first time. */
export const isUpdated = (o: Pick<Order, 'status' | 'version'>) => o.status === 'sent' && o.version > 1
