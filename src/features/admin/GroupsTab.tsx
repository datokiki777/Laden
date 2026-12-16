import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { db, must } from '../../lib/db'
import { Card, ErrorText, btn, field, useGroups } from './shared'

export default function GroupsTab() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const groups = useGroups()
  const [name, setName] = useState('')
  const refresh = () => void qc.invalidateQueries({ queryKey: ['groups'] })
  const add = useMutation({
    mutationFn: async () => must(await db().from('groups').insert({ name: name.trim(), sort_order: groups.data?.length ?? 0 }).select('id')),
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
      <div className="mb-3 flex gap-2">
        <input className={`${field} flex-1`} placeholder={t('admin.groups.hint')} value={name} onChange={(e) => setName(e.target.value)} />
        <button className={btn} disabled={!name.trim()} onClick={() => add.mutate()}>{t('admin.add')}</button>
      </div>
      <ErrorText error={add.error ?? rename.error ?? remove.error} />
      <div className="divide-y">
        {groups.data?.map((g) => (
          <div key={g.id} className="flex items-center gap-2 py-2">
            <input className={`${field} flex-1`} defaultValue={g.name} onBlur={(e) => e.target.value.trim() && e.target.value !== g.name && rename.mutate({ id: g.id, name: e.target.value.trim() })} />
            <button className="text-sm text-red-700" onClick={() => window.confirm(`${t('admin.delete')}: ${g.name}?`) && remove.mutate(g.id)}>{t('admin.delete')}</button>
          </div>
        ))}
      </div>
    </Card>
  )
}
