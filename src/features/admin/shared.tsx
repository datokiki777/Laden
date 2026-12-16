import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { db, must } from '../../lib/db'
import type { Group } from '../../lib/types'

export const field = 'rounded-lg border border-neutral-300 bg-white px-2 py-2 text-sm'
export const btn = 'rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-white disabled:opacity-40'
export const btnLight = 'rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm disabled:opacity-40'
export const btnDanger = 'rounded-lg border border-red-300 bg-white px-3 py-2 text-sm text-red-700 disabled:opacity-40'

export function useGroups() {
  return useQuery({
    queryKey: ['groups'],
    queryFn: async () => must(await db().from('groups').select('id, name, leader_id, sort_order').order('sort_order').order('name')) as (Group & { leader_id: string | null; sort_order: number })[],
  })
}

export function Card({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="rounded-xl bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  )
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null
  return <p className="mt-2 text-sm text-red-700">{error instanceof Error ? error.message : String(error)}</p>
}
