import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

/** "Back" as a real button, same size as the other action buttons on the page. */
export default function BackButton({ to }: { to: string }) {
  const { t } = useTranslation()
  return (
    <Link to={to} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold text-neutral-900 shadow-sm hover:bg-neutral-50 print:hidden">
      <span aria-hidden>←</span> {t('back')}
    </Link>
  )
}
