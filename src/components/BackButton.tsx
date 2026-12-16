import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

/** "Back" as a real button, same size as the other action buttons on the page. */
export default function BackButton({ to }: { to: string }) {
  const { t } = useTranslation()
  return (
    <Link to={to} className="btn btn-soft print:hidden">
      <span aria-hidden>←</span> {t('back')}
    </Link>
  )
}
