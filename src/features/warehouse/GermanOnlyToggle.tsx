import { useTranslation } from 'react-i18next'
import { useGermanOnly } from '../../lib/prefs'

/** Hides the translation column; hidden too when the UI is already German. */
export default function GermanOnlyToggle() {
  const { t, i18n } = useTranslation()
  const [on, set] = useGermanOnly()
  if ((i18n.resolvedLanguage ?? 'de') === 'de') return null
  return (
    <button
      onClick={() => set(!on)}
      aria-pressed={on}
      title={on ? t('order.showTranslation') : t('order.germanOnly')}
      className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold ${on ? 'border-brand bg-brand text-white' : 'border-neutral-300 bg-white'}`}
    >
      <span aria-hidden>🇩🇪</span>
      <span>{t('order.germanOnly')}</span>
    </button>
  )
}
