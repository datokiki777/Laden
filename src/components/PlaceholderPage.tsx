import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { AppRole } from '../lib/types'

export default function PlaceholderPage({ role }: { role: AppRole }) {
  const { t } = useTranslation()
  return (
    <section className="rounded-xl bg-white p-6 shadow-sm">
      <h1 className="mb-2 text-xl font-semibold">{t(`role.${role}`)}</h1>
      <p className="text-neutral-600">{t('comingSoon')}</p>
      <Link to="/login" className="mt-4 inline-block text-sm text-blue-700 underline">
        ← {t('login.title')}
      </Link>
    </section>
  )
}
