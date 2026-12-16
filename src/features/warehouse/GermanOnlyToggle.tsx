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
      className={`btn ${on ? 'btn-on' : 'btn-secondary'}`}
    >
      <span aria-hidden>🇩🇪</span>
      {/* Short on phones so the toolbar stays on one line. */}
      <span className="sm:hidden">DE</span>
      <span className="hidden sm:inline">{t('order.germanOnly')}</span>
    </button>
  )
}
