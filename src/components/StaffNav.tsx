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
    ...(profile.role === 'leader' ? [{ to: '/admin', label: t('nav.myTeam') }] : []),
    { to: '/account', label: t('nav.account') },
  ]
  return (
    <nav className="flex gap-1 overflow-x-auto bg-neutral-800 px-3 print:hidden">
      {links.map((l) => (
        <NavLink key={l.to} to={l.to} className={({ isActive }) => `whitespace-nowrap px-3 py-2 text-sm ${isActive ? 'border-b-2 border-accent font-semibold text-white' : 'text-neutral-300'}`}>
          {l.label}
        </NavLink>
      ))}
    </nav>
  )
}
