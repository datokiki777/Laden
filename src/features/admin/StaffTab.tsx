import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { adminCall } from '../../lib/admin'
import { db, must } from '../../lib/db'
import { useAuth } from '../../lib/auth'
import type { AppRole, Profile } from '../../lib/types'
import { Card, ErrorText, btn, btnDanger, btnLight, field, useGroups } from './shared'
import { confirmDialog, promptDialog } from '../../lib/dialog'

const ROLES: AppRole[] = ['leader', 'warehouse', 'admin']

export default function StaffTab() {
  const { t } = useTranslation()
  const { profile: me } = useAuth()
  const qc = useQueryClient()
  const groups = useGroups()
  // Leaders: their vans, shown under the name (each leader has one hidden group).
  const vans = useQuery({
    queryKey: ['admin-vans'],
    queryFn: async () => must(await db().from('vans').select('id, plate, group_id, active').order('plate')) as { id: string; plate: string; group_id: string | null; active: boolean }[],
  })
  const vansOf = (p: Profile) => {
    const g = groups.data?.find((x) => x.leader_id === p.id)?.id ?? p.group_id
    return (vans.data ?? []).filter((v) => g && v.group_id === g)
  }
  const staff = useQuery({
    queryKey: ['admin-staff'],
    queryFn: async () => must(await db().from('profiles').select('id, role, display_name, language, group_id, van_id').neq('role', 'van').order('display_name')) as Profile[],
  })
  const emails = useQuery({
    queryKey: ['admin-emails'],
    queryFn: async () => new Map((await adminCall<{ users: { id: string; email: string }[] }>('list')).users.map((u) => [u.id, u.email])),
  })
  const [form, setForm] = useState({ email: '', password: '', name: '', role: 'warehouse' as AppRole })
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin-staff'] })
    void qc.invalidateQueries({ queryKey: ['admin-emails'] })
    void qc.invalidateQueries({ queryKey: ['groups'] })
    void qc.invalidateQueries({ queryKey: ['admin-vans'] })
  }
  const create = useMutation({
    mutationFn: () => adminCall('create_staff', form),
    onSuccess: () => { setForm({ email: '', password: '', name: '', role: 'warehouse' }); refresh() },
  })
  const update = useMutation({
    mutationFn: (p: Profile) => adminCall('update_staff', { user_id: p.id, role: p.role, name: p.display_name }),
    onSuccess: refresh,
  })
  const setPassword = useMutation({
    mutationFn: (v: { id: string; password: string }) => adminCall('set_password', { user_id: v.id, password: v.password }),
  })
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'name' | 'role'>('name')
  const shown = (staff.data ?? [])
    .filter((p) => !q.trim() || `${p.display_name} ${emails.data?.get(p.id) ?? ''} ${t(`role.${p.role}`)}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (sort === 'role' ? ROLES.indexOf(a.role) - ROLES.indexOf(b.role) : 0) || (a.display_name ?? '').localeCompare(b.display_name ?? ''))
  // Guards (the server checks the same): a leader with vans keeps the role until the vans are moved; one admin always stays.
  const [guard, setGuard] = useState<string | null>(null)
  const admins = (staff.data ?? []).filter((x) => x.role === 'admin').length
  const blocked = (p: Profile, newRole?: AppRole) => {
    if (p.role === 'leader' && newRole !== 'leader' && vansOf(p).length > 0)
      return t('admin.staff.leaderHasVans', { name: p.display_name, count: vansOf(p).length })
    if (p.role === 'admin' && newRole !== 'admin' && admins <= 1) return t('admin.staff.lastAdmin')
    return null
  }
  const changeRole = (p: Profile, role: AppRole) => {
    const why = blocked(p, role)
    setGuard(why)
    if (why || role === p.role) return
    // Every role change is confirmed, with what the new role can do.
    void confirmDialog({
      title: t('admin.staff.roleConfirm', { name: p.display_name, from: t(`role.${p.role}`), to: t(`role.${role}`) }),
      message: t(`admin.staff.roleEffect.${role}`),
    }).then((ok) => ok && update.mutate({ ...p, role }))
  }
  const askRemove = (p: Profile) => {
    const why = blocked(p)
    setGuard(why)
    if (why) return
    void confirmDialog({
      title: t('admin.confirmDelete', { name: p.display_name }),
      message: t('admin.staff.deleteConfirm', { name: p.display_name }),
      confirmLabel: t('admin.delete'),
      danger: true,
    }).then((ok) => ok && remove.mutate(p.id))
  }
  const remove = useMutation({ mutationFn: (id: string) => adminCall('delete_user', { user_id: id }), onSuccess: refresh })

  return (
    <div className="space-y-3">
      <Card title={t('admin.staff.add')}>
        <div className="grid gap-2 sm:grid-cols-3">
          <input className={field} placeholder={t('admin.name')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className={field} type="email" placeholder={t('login.email')} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input className={field} placeholder={t('admin.staff.passwordHint')} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <select className={field} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as AppRole })}>
            {ROLES.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}
          </select>
          <button className={`${btn} sm:col-span-2`} disabled={!form.email || !form.name.trim() || form.password.length < 4 || create.isPending} onClick={() => create.mutate()}>{t('admin.add')}</button>
        </div>
        <ErrorText error={create.error} />
      </Card>

      <Card title={`${t('admin.tab.staff')} (${q.trim() ? `${shown.length}/` : ''}${staff.data?.length ?? 0})`}>
        {/* Search and sort: full width on phones, one row on wider screens. */}
        <div className="mb-2 grid grid-cols-[1fr_auto] gap-2 sm:flex">
          <input type="search" className={`${field} min-w-0 sm:flex-1`} placeholder={t('admin.staff.search')} value={q} onChange={(e) => setQ(e.target.value)} />
          <select aria-label="sort" className={field} value={sort} onChange={(e) => setSort(e.target.value as 'name' | 'role')}>
            <option value="name">↕ {t('admin.staff.sortName')}</option>
            <option value="role">↕ {t('admin.staff.sortRole')}</option>
          </select>
        </div>
        {guard && (
          <div className="mb-2 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            <span aria-hidden>⚠️</span>
            <span className="flex-1">{guard}</span>
            <button className="text-amber-700" onClick={() => setGuard(null)} aria-label="OK">✕</button>
          </div>
        )}
        <ErrorText error={staff.error ?? emails.error ?? update.error ?? setPassword.error ?? remove.error} />
        {setPassword.isSuccess && <p className="text-sm text-green-700">{t('order.savedOk')}</p>}
        <div className="divide-y">
          {shown.map((p) => (
            // Phone: name, then role (+ group), then a row of equal buttons. Wide screens: one line.
            <div key={p.id} className="grid gap-2 py-3 sm:grid-cols-[minmax(10rem,1fr)_auto_auto] sm:items-center">
              <div className="min-w-0">
                {/* The name can be edited here; for a leader it is the name shown on all their vans. */}
                <input
                  key={p.display_name ?? ''}
                  aria-label={t('admin.name')}
                  className="-mx-1 w-full rounded-lg border border-transparent bg-transparent px-1 font-semibold hover:border-neutral-200 focus:border-neutral-300"
                  defaultValue={p.display_name ?? ''}
                  onBlur={(e) => { const n = e.target.value.trim(); if (n && n !== p.display_name) update.mutate({ ...p, display_name: n }) }}
                />
                <div className="truncate text-xs text-neutral-500">{emails.data?.get(p.id)}</div>
                {p.role === 'leader' && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {vansOf(p).map((v) => <span key={v.id} className={`rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-900 ${v.active ? '' : 'opacity-50'}`}>{v.plate}</span>)}
                    {vansOf(p).length === 0 && <span className="text-xs text-neutral-400">{t('admin.vans.empty')}</span>}
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <select className={`${field} col-span-2 w-full`} value={p.role} disabled={p.id === me?.id} onChange={(e) => changeRole(p, e.target.value as AppRole)}>
                  {ROLES.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}
                </select>
              </div>
              <div className="flex gap-2 [&>button]:flex-1 sm:justify-end sm:[&>button]:flex-none">
                <button className={btnLight} onClick={async () => {
                  const pw = await promptDialog({ title: p.display_name ?? undefined, message: t('admin.staff.passwordHint'), inputType: 'password' })
                  if (pw) setPassword.mutate({ id: p.id, password: pw })
                }}>{t('admin.staff.newPassword')}</button>
                {p.id !== me?.id && (
                  <button className={btnDanger} onClick={() => askRemove(p)}>
                    {t('admin.delete')}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
