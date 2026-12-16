import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { adminCall, randomPin } from '../../lib/admin'
import { db, must } from '../../lib/db'
import { vanEmail } from '../../lib/plate'
import { Card, ErrorText, btn, btnDanger, btnLight, field, useGroups } from './shared'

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
  // Deleting a van also removes its login account; its lists go with it (database cascade).
  const remove = useMutation({
    mutationFn: async (vanId: string) => {
      const users = must(await db().from('profiles').select('id').eq('van_id', vanId)) as { id: string }[]
      for (const u of users) await adminCall('delete_user', { user_id: u.id })
      must(await db().from('vans').delete().eq('id', vanId).select('id'))
    },
    onSuccess: refresh,
  })

  return (
    <div className="space-y-3">
      <Card title={t('admin.vans.add')}>
        {/* Phone: plate full width, then group + PIN, then the button. Wide screens: one row. */}
        <div className="grid grid-cols-[1fr_6rem] gap-2 sm:grid-cols-[minmax(8rem,1fr)_minmax(10rem,1fr)_6rem_auto] sm:items-end">
          <label className="col-span-2 text-xs text-neutral-500 sm:col-span-1">{t('login.plate')}
            <input className={`${field} mt-1 block w-full uppercase`} value={plate} onChange={(e) => setPlate(e.target.value)} />
          </label>
          <label className="text-xs text-neutral-500">{t('admin.vans.group')}
            <select className={`${field} mt-1 block w-full`} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              <option value="">—</option>
              {groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </label>
          <label className="text-xs text-neutral-500">PIN
            <input className={`${field} mt-1 block w-full`} inputMode="numeric" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
          </label>
          <button className={`${btn} col-span-2 py-2.5 sm:col-span-1`} disabled={!plate.trim() || pin.length < 4 || create.isPending} onClick={() => create.mutate()}>{t('admin.add')}</button>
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
        <ErrorText error={vans.error ?? update.error ?? newPin.error ?? remove.error} />
        <div className="divide-y">
          {vans.data?.map((v) => {
            const hasLogin = logins.data?.has(v.id)
            return (
              // Phone: plate, group, then a row of equal buttons. Wide screens: everything on one line.
              <div key={v.id} className={`grid gap-2 py-3 sm:grid-cols-[9rem_minmax(10rem,14rem)_1fr] sm:items-center ${v.active ? '' : 'opacity-50'}`}>
                <div className="flex items-baseline justify-between gap-2 sm:block">
                  <div className="text-lg font-bold tracking-wide">{v.plate}</div>
                  {!hasLogin && <div className="text-xs text-red-700" title={vanEmail(v.plate)}>{t('admin.vans.noLogin')}</div>}
                </div>
                <select aria-label={t('admin.vans.group')} className={`${field} w-full`} value={v.group_id ?? ''} onChange={(e) => update.mutate({ id: v.id, group_id: e.target.value || null })}>
                  <option value="">{t('admin.vans.group')}: —</option>
                  {groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
                <div className="flex gap-2 [&>button]:flex-1 sm:justify-end sm:[&>button]:flex-none">
                  {hasLogin && <button className={btnLight} onClick={() => {
                    const p = window.prompt(`${v.plate}: ${t('admin.vans.pinHint')}`, randomPin())?.trim()
                    if (p) newPin.mutate({ ...v, pin: p })
                  }}>{t('admin.vans.newPin')}</button>}
                  <button className={btnLight} onClick={() => update.mutate({ id: v.id, active: !v.active })}>
                    {v.active ? t('admin.deactivate') : t('admin.activate')}
                  </button>
                  <button className={btnDanger} disabled={remove.isPending} onClick={() => window.confirm(`${t('admin.confirmDelete', { name: v.plate })}\n\n${t('admin.vans.deleteConfirm', { plate: v.plate })}`) && remove.mutate(v.id)}>
                    {t('admin.delete')}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </Card>
    </div>
  )
}
