import { Link, Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import LanguageSwitcher from './LanguageSwitcher'
import StaffNav from './StaffNav'
import WhatsNew from './WhatsNew'
import UpdatePrompt from './UpdatePrompt'
import { isSupabaseConfigured } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { confirmDialog } from '../lib/dialog'
import { hasUnsaved } from '../lib/unsaved'

export default function Layout() {
  const { t } = useTranslation()
  const { profile, signOut } = useAuth()
  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-20 flex items-center gap-3 bg-gradient-to-b from-[#34332f] to-brand px-4 py-2.5 text-white shadow-md print:hidden">
        <Link to="/" className="flex flex-1 items-center gap-3">
          <img src="./icons/icon.svg" alt="" className="h-9 w-9" />
          <div>
            <div className="text-lg font-semibold leading-tight">Laden</div>
            <div className="text-xs text-neutral-300">
              {profile ? `${profile.display_name ?? ''} · ${t(`role.${profile.role}`)}` : t('tagline')}
            </div>
          </div>
        </Link>
        <LanguageSwitcher />
        {profile && (
          <button
            onClick={async () => {
              const message = hasUnsaved() ? `${t('logoutConfirm')}\n\n${t('update.unsaved')}` : t('logoutConfirm')
              if (await confirmDialog({ message, confirmLabel: t('logout'), danger: hasUnsaved() })) void signOut()
            }} className="h-9 rounded-lg bg-white/10 px-3 text-sm font-medium transition hover:bg-white/20">
            {t('logout')}
          </button>
        )}
      </header>
      <StaffNav />
      {profile && <WhatsNew />}
      <UpdatePrompt />
      {!isSupabaseConfigured && (
        <div className="bg-amber-100 px-4 py-2 text-sm text-amber-900 print:hidden">{t('setup.notConfigured')}</div>
      )}
      <main className="mx-auto w-full max-w-5xl flex-1 p-3 sm:p-4 print:max-w-none print:p-0">
        <Outlet />
      </main>
    </div>
  )
}
