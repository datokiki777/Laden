import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { type Lang } from '../lib/types'
import { saveLanguage, useAuth } from '../lib/auth'
import { FLAGS, useAllowedLangs } from '../lib/langs'
import Select from './Select'

export default function LanguageSwitcher() {
  const { i18n, t } = useTranslation()
  const { profile } = useAuth()
  const allowed = useAllowedLangs()
  const current = (i18n.resolvedLanguage ?? 'de') as Lang
  const change = (lang: string) => (profile ? void saveLanguage(profile.id, lang) : void i18n.changeLanguage(lang))
  // A language the team does not have (e.g. the van moved to another leader): switch to the team's own one.
  useEffect(() => {
    if (profile && !allowed.includes(current)) change(allowed[2] ?? 'de')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed, current, profile])
  return (
    <label className="flex items-center gap-1 text-sm">
      <span className="sr-only">{t('language')}</span>
      <Select
        value={current}
        onChange={(e) => change(e.target.value)}
        className="h-9 rounded-lg bg-white/10 px-2 text-white outline-none transition hover:bg-white/20"
      >
        {allowed.map((l) => (
          <option key={l} value={l}>
            {FLAGS[l]} {l.toUpperCase()}
          </option>
        ))}
      </Select>
    </label>
  )
}
