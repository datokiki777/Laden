import { useTranslation } from 'react-i18next'
import { LANGUAGES, type Lang } from '../lib/types'

const FLAGS: Record<Lang, string> = { de: '🇩🇪', en: '🇬🇧', ka: '🇬🇪', ro: '🇷🇴', bg: '🇧🇬', sl: '🇸🇮' }

export default function LanguageSwitcher() {
  const { i18n, t } = useTranslation()
  const current = (i18n.resolvedLanguage ?? 'de') as Lang
  return (
    <label className="flex items-center gap-1 text-sm">
      <span className="sr-only">{t('language')}</span>
      <select
        value={current}
        onChange={(e) => void i18n.changeLanguage(e.target.value)}
        className="rounded bg-white/10 px-2 py-1 text-white outline-none [&>option]:text-neutral-900"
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
