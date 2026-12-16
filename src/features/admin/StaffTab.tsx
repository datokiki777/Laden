import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { adminCall } from '../../lib/admin'
import { db, must } from '../../lib/db'
import { useAuth } from '../../lib/auth'
import type { AppRole, Profile } from '../../lib/types'
import { Card, ErrorText, btn, btnDanger, btnLight, field, useGroups } from './shared'

const ROLES: AppRole[] = ['leader', 'warehouse', 'admin']

export default function StaffTab() {
  const { t } = useTranslation()
  const { profile: me } = useAuth()
  const qc = useQueryClient()
  const groups = useGroups()
  const staff = useQuery({
    queryKey: ['admin-staff'],
    queryFn: async () => must(await db().from('profiles').select('id, role, display_name, language, group_id, van_id').neq('role', 'van').order('display_name')) as Profile[],
  })
  const emails = useQuery({
    queryKey: ['admin-emails'],
    queryFn: async () => new Map((await adminCall<{ users: { id: string; email: string }[] }>('list')).users.map((u) => [u.id, u.email])),
  })
  const [form, setForm] = useState({ email: '', password: '', name: '', role: 'warehouse' as AppRole, group_id: '' })
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin-staff'] })
    void qc.invalidateQueries({ queryKey: ['admin-emails'] })
    void qc.invalidateQueries({ queryKey: ['groups'] })
    void qc.invalidateQueries({ queryKey: ['admin-group-leaders'] })
  }
  const create = useMutation({
    mutationFn: () => adminCall('create_staff', form),
    onSuccess: () => { setForm({ email: '', password: '', name: '', role: 'warehouse', group_id: '' }); refresh() },
  })
  const update = useMutation({
    mutationFn: (p: Profile) => adminCall('update_staff', { user_id: p.id, role: p.role, name: p.display_name, group_id: p.group_id }),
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
          {form.role === 'leader' && (
            <select className={field} value={form.group_id} onChange={(e) => setForm({ ...form, group_id: e.target.value })}>
              <option value="">{t('admin.tab.groups')}: —</option>
              {groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          )}
          <button className={btn} disabled={!form.email || form.password.length < 4 || create.isPending} onClick={() => create.mutate()}>{t('admin.add')}</button>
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
        <ErrorText error={staff.error ?? emails.error ?? update.error ?? setPassword.error ?? remove.error} />
        {setPassword.isSuccess && <p className="text-sm text-green-700">{t('order.savedOk')}</p>}
        <div className="divide-y">
          {shown.map((p) => (
            // Phone: name, then role (+ group), then a row of equal buttons. Wide screens: one line.
            <div key={p.id} className="grid gap-2 py-3 sm:grid-cols-[minmax(10rem,1fr)_auto_auto] sm:items-center">
              <div className="min-w-0">
                <div className="font-semibold">{p.display_name}</div>
                <div className="truncate text-xs text-neutral-500">{emails.data?.get(p.id)}</div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <select className={`${field} w-full ${p.role === 'leader' ? '' : 'col-span-2'}`} value={p.role} disabled={p.id === me?.id} onChange={(e) => update.mutate({ ...p, role: e.target.value as AppRole })}>
                  {ROLES.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}
                </select>
                {p.role === 'leader' && (
                  <select aria-label={t('admin.tab.groups')} className={`${field} w-full`} value={p.group_id ?? ''} onChange={(e) => update.mutate({ ...p, group_id: e.target.value || null })}>
                    <option value="">{t('admin.tab.groups')}: —</option>
                    {groups.data?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                )}
              </div>
              <div className="flex gap-2 [&>button]:flex-1 sm:justify-end sm:[&>button]:flex-none">
                <button className={btnLight} onClick={() => {
                  const pw = window.prompt(t('admin.staff.passwordHint'))
                  if (pw) setPassword.mutate({ id: p.id, password: pw })
                }}>{t('admin.staff.newPassword')}</button>
                {p.id !== me?.id && (
                  <button className={btnDanger} onClick={() => window.confirm(`${t('admin.confirmDelete', { name: p.display_name })}\n\n${t('admin.staff.deleteConfirm', { name: p.display_name })}`) && remove.mutate(p.id)}>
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
