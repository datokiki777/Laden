import { NavLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../lib/auth'

export default function StaffNav() {
  const { t } = useTranslation()
  const { profile } = useAuth()
  if (!profile || profile.role === 'van') return null
  const links = [
    { to: '/orders', label: t('nav.orders') },
    ...(profile.role === 'admin' || profile.role === 'leader' ? [{ to: '/translations', label: t('nav.translations') }] : []),
    ...(profile.role === 'admin' ? [{ to: '/admin', label: t('nav.admin') }] : []),
    ...(profile.role === 'leader' ? [{ to: '/admin', label: t('nav.myVans') }] : []),
    ...(profile.role === 'warehouse' ? [{ to: '/vans', label: t('nav.vans') }, { to: '/catalog', label: t('nav.catalog') }] : []),
    { to: '/account', label: t('nav.account') },
  ]
  return (
    <nav className="flex gap-1 overflow-x-auto bg-brand px-3 pb-2 print:hidden">
      {links.map((l) => (
        <NavLink key={l.to} to={l.to} className={({ isActive }) => `whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm transition sm:px-3 ${isActive ? 'bg-accent font-semibold text-brand' : 'text-neutral-300 hover:bg-white/10'}`}>
          {l.label}
        </NavLink>
      ))}
    </nav>
  )
}
