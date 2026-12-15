// Hand-written until `supabase gen types typescript` replaces it in phase 3.
export type AppRole = 'van' | 'leader' | 'warehouse' | 'admin'
export type OrderStatus = 'draft' | 'sent' | 'preparing' | 'ready' | 'issued'
export const LANGUAGES = ['de', 'en', 'ka', 'ro', 'bg', 'sl'] as const
export type Lang = (typeof LANGUAGES)[number]
