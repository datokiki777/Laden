import { Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import LanguageSwitcher from './LanguageSwitcher'
import { isSupabaseConfigured } from '../lib/supabase'

export default function Layout() {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-center gap-3 bg-brand px-4 py-3 text-white shadow">
        <img src="./icons/icon.svg" alt="" className="h-9 w-9" />
        <div className="flex-1">
          <div className="text-lg font-semibold leading-tight">Laden</div>
          <div className="text-xs text-neutral-300">{t('tagline')}</div>
        </div>
        <LanguageSwitcher />
      </header>
      {!isSupabaseConfigured && (
        <div className="bg-amber-100 px-4 py-2 text-sm text-amber-900">{t('setup.notConfigured')}</div>
      )}
      <main className="mx-auto w-full max-w-3xl flex-1 p-4">
        <Outlet />
      </main>
    </div>
  )
}
