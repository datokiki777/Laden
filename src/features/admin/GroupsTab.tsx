import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { db, must } from '../../lib/db'
import { Card, ErrorText, btn, btnDanger, field, useMyGroups } from './shared'

/** A group is one leader's team: the leader (staff account) and the vans are both linked to it. */
export default function GroupsTab() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const groups = useMyGroups()
  const leaders = useQuery({
    queryKey: ['admin-group-leaders'],
    queryFn: async () => must(await db().from('profiles').select('id, display_name, group_id').eq('role', 'leader')) as { id: string; display_name: string; group_id: string | null }[],
  })
  const vans = useQuery({
    queryKey: ['admin-vans'],
    queryFn: async () => must(await db().from('vans').select('id, plate, group_id, active').order('plate')) as { id: string; plate: string; group_id: string | null; active: boolean }[],
  })
  const [name, setName] = useState('')
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['groups'] })
    void qc.invalidateQueries({ queryKey: ['admin-vans'] })
  }
  const add = useMutation({
    mutationFn: async () => must(await db().from('groups').insert({ name: name.trim(), sort_order: groups.data?.length ?? 0, ...(groups.isLeader ? { leader_id: groups.myId } : {}) }).select('id')),
    onSuccess: () => { setName(''); refresh() },
  })
  const rename = useMutation({
    mutationFn: async (v: { id: string; name: string }) => must(await db().from('groups').update({ name: v.name }).eq('id', v.id).select('id')),
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: async (id: string) => must(await db().from('groups').delete().eq('id', id).select('id')),
    onSuccess: refresh,
  })
  return (
    <Card title={t('admin.tab.groups')}>
      <p className="mb-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-900">{t(groups.isLeader ? 'admin.groups.explainLeader' : 'admin.groups.explain')}</p>
      <div className="mb-3 flex gap-2">
        <input className={`${field} min-w-0 flex-1`} placeholder={t('admin.groups.hint')} value={name} onChange={(e) => setName(e.target.value)} />
        <button className={btn} disabled={!name.trim()} onClick={() => add.mutate()}>{t('admin.add')}</button>
      </div>
      <ErrorText error={add.error ?? rename.error ?? remove.error} />
      <div className="divide-y">
        {groups.data?.map((g) => {
          const lead = leaders.data?.filter((l) => l.group_id === g.id) ?? []
          const gv = vans.data?.filter((v) => v.group_id === g.id) ?? []
          return (
            <div key={g.id} className="grid gap-2 py-3 sm:grid-cols-[minmax(10rem,16rem)_1fr_auto] sm:items-center">
              <input className={`${field} w-full font-semibold`} defaultValue={g.name} onBlur={(e) => e.target.value.trim() && e.target.value !== g.name && rename.mutate({ id: g.id, name: e.target.value.trim() })} />
              <div className="text-sm">
                <div>
                  <span className="text-neutral-500">{t('admin.groups.leader')}: </span>
                  {lead.length ? lead.map((l) => l.display_name).join(', ') : <span className="text-amber-700">{t('admin.groups.noLeader')}</span>}
                </div>
                <div>
                  <span className="text-neutral-500">{t('admin.groups.vans')} ({gv.length}): </span>
                  {gv.map((v) => v.plate).join(', ') || '—'}
                </div>
              </div>
              <button className={`${btnDanger} justify-self-end`} onClick={() => window.confirm(`${t('admin.confirmDelete', { name: g.name })}\n\n${t('admin.groups.deleteConfirm', { name: g.name })}`) && remove.mutate(g.id)}>{t('admin.delete')}</button>
            </div>
          )
        })}
      </div>
    </Card>
  )
}
