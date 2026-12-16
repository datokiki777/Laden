import { useTranslation } from 'react-i18next'
import { LANGUAGES, type Lang } from '../lib/types'
import { saveLanguage, useAuth } from '../lib/auth'

const FLAGS: Record<Lang, string> = { de: '🇩🇪', en: '🇬🇧', ka: '🇬🇪', ro: '🇷🇴', bg: '🇧🇬', sl: '🇸🇮' }

export default function LanguageSwitcher() {
  const { i18n, t } = useTranslation()
  const { profile } = useAuth()
  const current = (i18n.resolvedLanguage ?? 'de') as Lang
  const change = (lang: string) => (profile ? void saveLanguage(profile.id, lang) : void i18n.changeLanguage(lang))
  return (
    <label className="flex items-center gap-1 text-sm">
      <span className="sr-only">{t('language')}</span>
      <select
        value={current}
        onChange={(e) => change(e.target.value)}
        className="h-9 rounded-lg bg-white/10 px-2 text-white outline-none transition hover:bg-white/20 [&>option]:text-neutral-900"
      >
        {LANGUAGES.map((l) => (
          <option key={l} value={l}>
            {FLAGS[l]} {l.toUpperCase()}
          </option>
        ))}
      </select>
    </label>
  )
}
