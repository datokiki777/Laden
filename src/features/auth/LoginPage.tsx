import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { isSupabaseConfigured } from '../../lib/supabase'
import type { AppRole } from '../../lib/types'

type Mode = 'van' | 'staff'

// Phase 1: layout only. Real sign-in (plate + PIN for vans, email for staff) arrives in phase 3.
export default function LoginPage() {
  const { t } = useTranslation()
  const [mode, setMode] = useState<Mode>('van')
  const field = 'w-full rounded-lg border border-neutral-300 px-3 py-2 text-base'

  return (
    <div className="space-y-6">
      <form className="space-y-4 rounded-xl bg-white p-6 shadow-sm" onSubmit={(e) => e.preventDefault()}>
        <h1 className="text-xl font-semibold">{t('login.title')}</h1>
        <div className="grid grid-cols-2 gap-2 rounded-lg bg-neutral-100 p-1 text-sm">
          {(['van', 'staff'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-md py-2 ${mode === m ? 'bg-white font-semibold shadow-sm' : 'text-neutral-600'}`}
            >
              {t(`login.${m}`)}
            </button>
          ))}
        </div>
        {mode === 'van' ? (
          <>
            <input className={`${field} uppercase`} placeholder={t('login.plate')} autoComplete="username" />
            <input className={field} placeholder={t('login.pin')} inputMode="numeric" type="password" autoComplete="current-password" />
          </>
        ) : (
          <>
            <input className={field} placeholder={t('login.email')} type="email" autoComplete="username" />
            <input className={field} placeholder={t('login.password')} type="password" autoComplete="current-password" />
          </>
        )}
        <button
          type="submit"
          disabled={!isSupabaseConfigured}
          className="w-full rounded-lg bg-brand py-3 font-semibold text-white disabled:opacity-40"
        >
          {t('login.submit')}
        </button>
      </form>

      <nav className="rounded-xl bg-white p-4 text-sm shadow-sm">
        <div className="mb-2 text-neutral-500">{t('home.chooseRole')}</div>
        <div className="flex flex-wrap gap-2">
          {(['van', 'leader', 'warehouse', 'admin'] as AppRole[]).map((r) => (
            <Link key={r} to={`/${r}`} className="rounded-full bg-neutral-100 px-3 py-1 hover:bg-neutral-200">
              {t(`role.${r}`)}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  )
}
