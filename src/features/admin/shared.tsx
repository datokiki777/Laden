import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { db, must } from '../../lib/db'
import { useAuth } from '../../lib/auth'
import type { Group } from '../../lib/types'

export const field = 'h-10 rounded-xl border border-neutral-300 bg-white px-3 text-sm'
export const btn = 'btn btn-primary'
export const btnLight = 'btn btn-secondary font-medium'
export const btnDanger = 'btn border border-red-200 bg-white font-medium text-red-700 hover:bg-red-50'

export function useGroups(enabled = true) {
  return useQuery({
    queryKey: ['groups'],
    enabled,
    queryFn: async () => must(await db().from('groups').select('id, name, leader_id, sort_order, lang').order('sort_order').order('name')) as (Group & { leader_id: string | null; sort_order: number })[],
  })
}

/** Groups the signed-in user may manage: all for admins, only their own for group leaders. */
export function useMyGroups() {
  const { profile } = useAuth()
  const groups = useGroups()
  const isLeader = profile?.role === 'leader'
  const data = isLeader ? groups.data?.filter((g) => g.leader_id === profile?.id || g.id === profile?.group_id) : groups.data
  return { ...groups, data, isLeader, myId: profile?.id }
}

export function Card({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="card p-4">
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
