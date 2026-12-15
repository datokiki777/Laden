import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { isSupabaseConfigured } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { homeFor } from '../../lib/roles'

type Mode = 'van' | 'staff'
const LAST_PLATE = 'laden.lastPlate'

export default function LoginPage() {
  const { t } = useTranslation()
  const { profile, signInVan, signInStaff } = useAuth()
  const [mode, setMode] = useState<Mode>('van')
  const [a, setA] = useState(() => localStorage.getItem(LAST_PLATE) ?? '')
  const [b, setB] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const field = 'w-full rounded-lg border border-neutral-300 px-3 py-3 text-base'

  if (profile) return <Navigate to={homeFor(profile.role)} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const err = mode === 'van' ? await signInVan(a, b) : await signInStaff(a, b)
    setBusy(false)
    if (err) setError(t('login.failed'))
    else if (mode === 'van') localStorage.setItem(LAST_PLATE, a)
  }

  const switchMode = (m: Mode) => {
    setMode(m)
    setA(m === 'van' ? (localStorage.getItem(LAST_PLATE) ?? '') : '')
    setB('')
    setError(null)
  }

  return (
    <form className="mx-auto max-w-sm space-y-4 rounded-xl bg-white p-6 shadow-sm" onSubmit={(e) => void submit(e)}>
      <h1 className="text-xl font-semibold">{t('login.title')}</h1>
      <div className="grid grid-cols-2 gap-2 rounded-lg bg-neutral-100 p-1 text-sm">
        {(['van', 'staff'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => switchMode(m)}
            className={`rounded-md py-2 ${mode === m ? 'bg-white font-semibold shadow-sm' : 'text-neutral-600'}`}
          >
            {t(`login.${m}`)}
          </button>
        ))}
      </div>
      {mode === 'van' ? (
        <>
          <input value={a} onChange={(e) => setA(e.target.value)} className={`${field} uppercase`} placeholder={t('login.plate')} autoComplete="username" required />
          <input value={b} onChange={(e) => setB(e.target.value)} className={field} placeholder={t('login.pin')} inputMode="numeric" type="password" autoComplete="current-password" required />
        </>
      ) : (
        <>
          <input value={a} onChange={(e) => setA(e.target.value)} className={field} placeholder={t('login.email')} type="email" autoComplete="username" required />
          <input value={b} onChange={(e) => setB(e.target.value)} className={field} placeholder={t('login.password')} type="password" autoComplete="current-password" required />
        </>
      )}
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={!isSupabaseConfigured || busy} className="w-full rounded-lg bg-brand py-3 font-semibold text-white disabled:opacity-40">
        {t('login.submit')}
      </button>
    </form>
  )
}
