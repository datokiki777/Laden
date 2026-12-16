import { NavLink, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import VansTab from './VansTab'
import StaffTab from './StaffTab'
import GroupsTab from './GroupsTab'
import CatalogTab from './CatalogTab'
import { useAuth } from '../../lib/auth'

const TABS = ['vans', 'staff', 'groups', 'catalog'] as const
// Group leaders manage only their own vans and groups.
const LEADER_TABS = ['vans', 'groups'] as const

export default function AdminPage() {
  const { tab: raw } = useParams()
  const { profile } = useAuth()
  const leader = profile?.role === 'leader'
  const tabs: readonly string[] = leader ? LEADER_TABS : TABS
  const tab = raw && tabs.includes(raw) ? raw : 'vans'
  const { t } = useTranslation()
  return (
    <div className="space-y-3">
      <nav className="flex gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-sm">
        {tabs.map((k) => (
          <NavLink key={k} to={`/admin/${k}`} className={({ isActive }) => `whitespace-nowrap rounded-lg px-4 py-2 text-sm ${isActive || k === tab ? 'bg-brand font-semibold text-white' : ''}`}>
            {t(`admin.tab.${k}`)}
          </NavLink>
        ))}
      </nav>
      {tab === 'vans' && <VansTab />}
      {tab === 'staff' && <StaffTab />}
      {tab === 'groups' && <GroupsTab />}
      {tab === 'catalog' && <CatalogTab />}
    </div>
  )
}
