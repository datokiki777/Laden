import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { adminCall, randomPin } from '../../lib/admin'
import { db, must } from '../../lib/db'
import { vanEmail } from '../../lib/plate'
import { Card, ErrorText, btn, btnDanger, btnLight, field, useMyGroups } from './shared'
import { confirmDialog, promptDialog } from '../../lib/dialog'
import Select from '../../components/Select'

interface VanRow { id: string; plate: string; group_id: string | null; active: boolean; worker1?: string | null; worker2?: string | null }

/** One fitter name of a van: saved when the field is left; emptying a name asks first. */
function FitterInput({ value, label, onSave }: { value: string; label: string; onSave: (v: string) => void }) {
  const { t } = useTranslation()
  const [text, setText] = useState(value)
  const [prev, setPrev] = useState(value)
  if (prev !== value) { setPrev(value); setText(value) }
  const commit = async (next: string) => {
    const v = next.trim().replace(/\s+/g, ' ').slice(0, 40)
    if (v === value) { setText(value); return }
    if (!v && !(await confirmDialog({ message: t('admin.vans.fitterRemove', { name: value }), confirmLabel: t('admin.delete'), danger: true }))) { setText(value); return }
    setText(v)
    onSave(v)
  }
  return (
    <div className="relative min-w-0">
      <input
        className={`${field} w-full pr-8`}
        value={text}
        maxLength={40}
        placeholder={label}
        aria-label={label}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => void commit(text)}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      {value && (
        <button
          type="button"
          className="absolute inset-y-0 right-0 w-8 text-neutral-400 hover:text-red-600"
          aria-label={t('admin.delete')}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => void commit('')}
        >✕</button>
      )}
    </div>
  )
}

/**
 * Vans and their group leader. Each leader has one hidden group, so "leader" in the UI is that group.
 * Admin: all vans, grouped by leader, leader can be changed. Leader: only their own vans, no leader picker.
 */
export default function VansTab() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const groups = useMyGroups()
  const leaderMode = groups.isLeader
  // Admin picks among real leaders; old groups nobody leads only show up on the vans still in them.
  const leaders = (groups.data ?? []).filter((g) => g.leader_id)
  const nameOf = new Map((groups.data ?? []).map((g) => [g.id, g.name]))
  const vans = useQuery({
    queryKey: ['admin-vans'],
    queryFn: async () => must(await db().from('vans').select('*').order('plate')) as VanRow[],
  })
  const logins = useQuery({
    queryKey: ['admin-van-logins'],
    queryFn: async () => new Set((must(await db().from('profiles').select('van_id').not('van_id', 'is', null)) as { van_id: string }[]).map((p) => p.van_id)),
  })
  const [plate, setPlate] = useState('')
  const [groupId, setGroupId] = useState('')
  const [pin, setPin] = useState(randomPin)
  const [search, setSearch] = useState('')
  const [shown, setShown] = useState<{ plate: string; pin: string } | null>(null)
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin-vans'] })
    void qc.invalidateQueries({ queryKey: ['admin-van-logins'] })
  }

  const create = useMutation({
    mutationFn: () => adminCall('create_van', { plate, pin, group_id: leaderMode ? undefined : groupId }),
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
    mutationFn: (vanId: string) => adminCall('delete_van', { van_id: vanId }),
    onSuccess: refresh,
  })

  // Move every van of one leader to another (e.g. before that person stops being a leader).
  const moveAll = useMutation({
    mutationFn: async (v: { from: string; to: string }) => must(await db().from('vans').update({ group_id: v.to }).eq('group_id', v.from).select('id')),
    onSuccess: refresh,
  })
  const s = search.trim().toLowerCase()
  const list = (vans.data ?? []).filter((v) => !s || v.plate.toLowerCase().includes(s) || (nameOf.get(v.group_id ?? '') ?? '').toLowerCase().includes(s))
  // Admin sees the vans in blocks per leader (vans without a leader first, so they get noticed).
  const blocks = new Map<string, VanRow[]>()
  for (const v of list) {
    const key = leaderMode ? '' : v.group_id && groups.data?.find((g) => g.id === v.group_id)?.leader_id ? v.group_id : '~none'
    blocks.set(key, [...(blocks.get(key) ?? []), v])
  }
  const ordered = [...blocks.entries()].sort(([a], [b]) =>
    a === '~none' ? -1 : b === '~none' ? 1 : (nameOf.get(a) ?? '').localeCompare(nameOf.get(b) ?? ''))

  return (
    <div className="space-y-3">
      <Card title={t('admin.vans.add')}>
        {/* Phone: plate full width, then leader + PIN, then the button. Wide screens: one row. */}
        <div className={`grid grid-cols-[1fr_6rem] gap-2 sm:items-end ${leaderMode ? 'sm:grid-cols-[minmax(8rem,1fr)_6rem_auto]' : 'sm:grid-cols-[minmax(8rem,1fr)_minmax(10rem,1fr)_6rem_auto]'}`}>
          <label className={`text-xs text-neutral-500 ${leaderMode ? '' : 'col-span-2 sm:col-span-1'}`}>{t('login.plate')}
            <input className={`${field} mt-1 block w-full uppercase`} value={plate} onChange={(e) => setPlate(e.target.value)} />
          </label>
          {!leaderMode && (
            <label className="text-xs text-neutral-500">{t('admin.vans.leader')}
              <Select className={`${field} mt-1 block w-full`} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                <option value="">—</option>
                {leaders.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </Select>
            </label>
          )}
          <label className="text-xs text-neutral-500">PIN
            <input className={`${field} mt-1 block w-full`} inputMode="numeric" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
          </label>
          <button className={`${btn} col-span-2 sm:col-span-1`} disabled={!plate.trim() || pin.length < 4 || create.isPending} onClick={() => create.mutate()}>{t('admin.add')}</button>
        </div>
        {!leaderMode && leaders.length === 0 && <p className="mt-2 text-sm text-amber-700">{t('admin.vans.noLeaders')}</p>}
        <ErrorText error={create.error} />
      </Card>

      {shown && (
        <div className="card border-2 border-green-600 bg-green-50 p-4">
          <p className="text-sm">{t('admin.vans.loginInfo')}</p>
          <p className="mt-1 text-2xl font-bold tracking-wide">{shown.plate} · PIN {shown.pin}</p>
          <button className="mt-2 text-sm underline" onClick={() => setShown(null)}>OK</button>
        </div>
      )}

      <Card title={`${t(leaderMode ? 'nav.myVans' : 'admin.tab.vans')} (${vans.data?.length ?? 0})`}>
        <input type="search" className={`${field} mb-2 w-full`} placeholder={t('admin.vans.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
        <p className="mb-2 text-xs text-neutral-500">👷 {t('admin.vans.fittersHint')}</p>
        <ErrorText error={vans.error ?? update.error ?? newPin.error ?? remove.error ?? moveAll.error} />
        {ordered.map(([key, rows]) => (
          // Each leader's vans in a card of their own: colored header band, vans inside.
          <section
            key={key || 'mine'}
            className={leaderMode ? '' : `mt-4 overflow-hidden rounded-2xl border-2 bg-white shadow-sm ${key === '~none' ? 'border-red-200' : 'border-amber-200'}`}
          >
            {!leaderMode && (
              <div className={`flex items-center justify-between gap-2 px-3 py-2.5 ${key === '~none' ? 'bg-red-50 text-red-800' : 'bg-amber-100 text-amber-900'}`}>
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-lg font-bold">{key === '~none' ? `⚠ ${t('admin.vans.noLeader')}` : nameOf.get(key)}</span>
                  <span className="shrink-0 rounded-full bg-white/80 px-2 text-sm font-semibold">{rows.length}</span>
                </span>
                {key !== '~none' && leaders.length > 1 && (
                  <Select
                    aria-label={t('admin.vans.moveAll')}
                    className="h-8 max-w-[55%] rounded-lg border border-amber-300 bg-white px-2 text-xs font-normal"
                    value=""
                    onChange={(e) => {
                      const to = e.target.value
                      if (to) void confirmDialog({ message: t('admin.vans.moveAllConfirm', { count: rows.length, from: nameOf.get(key), to: nameOf.get(to) }) }).then((ok) => ok && moveAll.mutate({ from: key, to }))
                    }}
                  >
                    <option value="">{t('admin.vans.moveAll')} →</option>
                    {leaders.filter((g) => g.id !== key).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </Select>
                )}
              </div>
            )}
            <div className={`divide-y divide-neutral-200 ${leaderMode ? '' : 'px-3'}`}>
              {rows.map((v) => {
                const hasLogin = logins.data?.has(v.id)
                return (
                  // Phone: plate, leader, then a row of equal buttons. Wide screens: everything on one line.
                  <div key={v.id} className={`grid gap-2 py-3 sm:items-center ${leaderMode ? 'sm:grid-cols-[minmax(9rem,1fr)_auto]' : 'sm:grid-cols-[9rem_minmax(10rem,14rem)_1fr]'} ${v.active ? '' : 'opacity-50'}`}>
                    <div className="flex items-baseline justify-between gap-2 sm:block">
                      <div className="text-lg font-bold tracking-wide">{v.plate}</div>
                      {!hasLogin && <div className="text-xs text-red-700" title={vanEmail(v.plate)}>{t('admin.vans.noLogin')}</div>}
                    </div>
                    {!leaderMode && (
                      <Select aria-label={t('admin.vans.leader')} className={`${field} w-full`} value={v.group_id ?? ''} onChange={(e) => {
                        const to = e.target.value || null
                        void confirmDialog({
                          title: t('admin.vans.changeLeaderTitle', { plate: v.plate }),
                          message: t('admin.vans.changeLeaderConfirm', { from: (v.group_id && nameOf.get(v.group_id)) || '—', to: (to && nameOf.get(to)) || '—' }),
                          confirmLabel: t('admin.vans.changeLeader'),
                        }).then((ok) => ok && update.mutate({ id: v.id, group_id: to }))
                      }}>
                        <option value="">{t('admin.vans.leader')}: —</option>
                        {v.group_id && !leaders.some((g) => g.id === v.group_id) && <option value={v.group_id}>{nameOf.get(v.group_id)} (?)</option>}
                        {leaders.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                      </Select>
                    )}
                    {/* Fitters: two names under the van (phone and desktop), prefilled into the van's new lists. */}
                    <div className="sm:order-last sm:col-span-full sm:max-w-xl">
                      <div className="mb-1 text-xs text-neutral-500">👷 {t('admin.vans.fitters')}</div>
                      <div className="grid grid-cols-2 gap-2">
                        <FitterInput value={v.worker1 ?? ''} label={t('van.worker1')} onSave={(x) => update.mutate({ id: v.id, worker1: x || null })} />
                        <FitterInput value={v.worker2 ?? ''} label={t('van.worker2')} onSave={(x) => update.mutate({ id: v.id, worker2: x || null })} />
                      </div>
                    </div>
                    <div className="flex gap-2 [&>button]:flex-1 sm:justify-end sm:[&>button]:flex-none">
                      {hasLogin && <button className={btnLight} onClick={async () => {
                        const p = (await promptDialog({ title: v.plate, message: t('admin.vans.pinHint'), defaultValue: randomPin(), inputMode: 'numeric' }))?.trim()
                        if (p) newPin.mutate({ ...v, pin: p })
                      }}>{t('admin.vans.newPin')}</button>}
                      <button className={btnLight} onClick={() => update.mutate({ id: v.id, active: !v.active })}>
                        {v.active ? t('admin.deactivate') : t('admin.activate')}
                      </button>
                      <button className={btnDanger} disabled={remove.isPending} onClick={async () => (await confirmDialog({ title: t('admin.confirmDelete', { name: v.plate }), message: t('admin.vans.deleteConfirm', { plate: v.plate }), confirmLabel: t('admin.delete'), danger: true })) && remove.mutate(v.id)}>
                        {t('admin.delete')}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        ))}
        {vans.data?.length === 0 && <p className="py-4 text-center text-sm text-neutral-500">{t('admin.vans.empty')}</p>}
      </Card>
    </div>
  )
}
