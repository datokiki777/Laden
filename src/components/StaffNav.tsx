import { NavLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../lib/auth'

export default function StaffNav() {
  const { t } = useTranslation()
  const { profile } = useAuth()
  if (!profile || profile.role === 'van') return null
  const r = profile.role
  // Order per role. Leader: lists, my vans, my translations, account.
  const links = [
    { to: '/orders', label: t('nav.orders') },
    ...(r === 'leader' ? [{ to: '/admin', label: t('nav.myVans') }, { to: '/translations', label: t('nav.myTranslations') }] : []),
    ...(r === 'admin' ? [{ to: '/translations', label: t('nav.translations') }, { to: '/admin', label: t('nav.admin') }] : []),
    ...(r === 'warehouse' ? [{ to: '/vans', label: t('nav.vans') }, { to: '/catalog', label: t('nav.catalog') }] : []),
    { to: '/account', label: t('nav.account') },
  ]
  // Phones: tabs share the width and may wrap to two lines, so every tab stays visible.
  return (
    <nav className="flex gap-1 bg-brand px-2 pb-2 sm:px-3 print:hidden">
      {links.map((l) => (
        <NavLink key={l.to} to={l.to} className={({ isActive }) => `flex flex-1 items-center justify-center rounded-lg px-1.5 py-1.5 text-center text-[13px] leading-tight transition sm:flex-none sm:px-3 sm:text-sm sm:whitespace-nowrap ${isActive ? 'bg-accent font-semibold text-brand' : 'text-neutral-300 hover:bg-white/10'}`}>
          {l.label}
        </NavLink>
      ))}
    </nav>
  )
}
