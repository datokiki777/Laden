import { NavLink, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import VansTab from './VansTab'
import StaffTab from './StaffTab'
import CatalogTab from './CatalogTab'
import TrashTab from './TrashTab'
import { useAuth } from '../../lib/auth'

const TABS = ['vans', 'staff', 'catalog', 'trash'] as const

export default function AdminPage() {
  const { tab: raw } = useParams()
  const { profile } = useAuth()
  const { t } = useTranslation()
  // Group leaders only manage their own vans: no sub-tabs for them.
  if (profile?.role === 'leader') return <VansTab />
  const tab = raw && (TABS as readonly string[]).includes(raw) ? raw : 'vans'
  return (
    <div className="space-y-3">
      <nav className="card grid grid-cols-2 gap-1 p-1 sm:flex">
        {TABS.map((k) => (
          <NavLink key={k} to={`/admin/${k}`} className={({ isActive }) => `whitespace-nowrap rounded-xl px-4 py-2 text-center text-sm transition ${isActive || k === tab ? 'bg-brand font-semibold text-white shadow-sm' : ''}`}>
            {t(`admin.tab.${k}`)}
          </NavLink>
        ))}
      </nav>
      {tab === 'vans' && <VansTab />}
      {tab === 'staff' && <StaffTab />}
      {tab === 'catalog' && <CatalogTab />}
      {tab === 'trash' && <TrashTab />}
    </div>
  )
}
