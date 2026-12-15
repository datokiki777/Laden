import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from './supabase'

/** Throws when Supabase is not configured; pages call this only behind a login. */
export function db(): SupabaseClient {
  if (!supabase) throw new Error('Supabase is not configured')
  return supabase
}

export function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}
