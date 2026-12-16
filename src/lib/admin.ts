import { FunctionsHttpError } from '@supabase/supabase-js'
import { db } from './db'

/** Calls the admin-users Edge Function (service-role account management). */
export async function adminCall<T = unknown>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db().functions.invoke('admin-users', { body: { action, ...body } })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const msg = await error.context.json().then((j: { error?: string }) => j.error).catch(() => null)
      throw new Error(msg ?? error.message)
    }
    throw new Error(error.message.includes('Failed to send') ? 'admin-users function is not deployed' : error.message)
  }
  return data as T
}

export const randomPin = () => String(Math.floor(100000 + Math.random() * 900000))
