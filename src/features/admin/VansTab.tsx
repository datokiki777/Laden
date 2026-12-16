import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { adminCall, randomPin } from '../../lib/admin'
import { db, must } from '../../lib/db'
import { vanEmail } from '../../lib/plate'
import { Card, ErrorText, btn, btnLight, field, useGroups } from './shared'

interface VanRow { id: string; plate: string; group_id: string | null; active: boolean }

export default function VansTab() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const groups = useGroups()
  const vans = useQuery({
    queryKey: ['admin-vans'],
    queryFn: async () => must(await db().from('vans').select('id, plate, group_id, active').order('plate')) as VanRow[],
  })
  const logins = useQuery({
    queryKey: ['admin-van-logins'],
    queryFn: async () => new Set((must(await db().from('profiles').select('van_id').not('van_id', 'is', null)) as { van_id: string }[]).map((p) => p.van_id)),
  })
  const [plate, setPlate] = useState('')
  const [groupId, setGroupId] = useState('')
  const [pin, setPin] = useState(randomPin)
  const [shown, setShown] = useState<{ plate: string; pin: string } | null>(null)
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin-vans'] })
    void qc.invalidateQueries({ queryKey: ['admin-van-logins'] })
  }

  const create = useMutation({
    mutationFn: () => adminCall('create_van', { plate, pin, group_id: groupId }),
    onSuccess: () => { setShown({ plate, pin }); setPlate(''); setPin(randomPin()); refresh() },
  })
  const update = useMutation({
    mutationFn: async (v: Partial<VanRow> & { id: string }) => must(await db().from('vans').update(v).eq('id', v.id).select('id')),
    onSuccess: refresh,
  })
  const newPin = useMutation({
    mutationFn: async (v: VanRow & { pin: string }) => {
      await adminCall('set_pin', { van_id: v.id, pin: v.pin })
      return { plate: v.plate, pin: v.pin }
    },
    onSuccess: setShown,
  })

  return (
    <div className="space-y-3">
      <Card title={t('admin.vans.add')}>
        <div className="flex flex-wrap items-end gap-2">
          <input className={`${field} uppercase`} placeholder={t('login.plate')} value={plate} onChange={(e) => setPlate(e.target.value)} />
          <select className={field} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            <option value="">{t('role.leader')}: —</option>
            {groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <input className={`${field} w-28`} inputMode="numeric" maxLength={8} placeholder="PIN" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
          <button className={btn} disabled={!plate.trim() || pin.length < 4 || create.isPending} onClick={() => create.mutate()}>{t('admin.add')}</button>
        </div>
        <ErrorText error={create.error} />
      </Card>

      {shown && (
        <div className="rounded-xl border-2 border-green-600 bg-green-50 p-4">
          <p className="text-sm">{t('admin.vans.loginInfo')}</p>
          <p className="mt-1 text-2xl font-bold tracking-wide">{shown.plate} · PIN {shown.pin}</p>
          <button className="mt-2 text-sm underline" onClick={() => setShown(null)}>OK</button>
        </div>
      )}

      <Card title={`${t('admin.tab.vans')} (${vans.data?.length ?? 0})`}>
        <ErrorText error={vans.error ?? update.error ?? newPin.error} />
        <div className="divide-y">
          {vans.data?.map((v) => (
            <div key={v.id} className={`flex flex-wrap items-center gap-2 py-2 ${v.active ? '' : 'opacity-50'}`}>
              <span className="w-32 font-bold tracking-wide">{v.plate}</span>
              <select className={field} value={v.group_id ?? ''} onChange={(e) => update.mutate({ id: v.id, group_id: e.target.value || null })}>
                <option value="">—</option>
                {groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
              <span className="flex-1 text-xs text-neutral-500" title={vanEmail(v.plate)}>
                {logins.data?.has(v.id) ? '' : t('admin.vans.noLogin')}
              </span>
              {logins.data?.has(v.id) && <button className={btnLight} onClick={() => {
                const p = window.prompt(`${v.plate}: ${t('admin.vans.pinHint')}`, randomPin())?.trim()
                if (p) newPin.mutate({ ...v, pin: p })
              }}>{t('admin.vans.newPin')}</button>}
              <button className={btnLight} onClick={() => update.mutate({ id: v.id, active: !v.active })}>
                {v.active ? t('admin.deactivate') : t('admin.activate')}
              </button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
