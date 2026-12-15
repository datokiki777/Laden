import { useTranslation } from 'react-i18next'
import { isUpdated, type Order } from '../lib/types'

const COLORS: Record<string, string> = {
  draft: 'bg-neutral-200 text-neutral-700',
  sent: 'bg-blue-100 text-blue-800',
  updated: 'bg-red-100 text-red-700',
  preparing: 'bg-amber-100 text-amber-800',
  ready: 'bg-green-100 text-green-800',
  issued: 'bg-neutral-800 text-white',
}

export default function StatusBadge({ order }: { order: Pick<Order, 'status' | 'version'> }) {
  const { t } = useTranslation()
  const key = isUpdated(order) ? 'updated' : order.status
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${COLORS[key]}`}>
      {key === 'updated' && <span className="h-2 w-2 rounded-full bg-red-600" />}
      {t(`status.${key}`)}
      {order.version > 1 && <span className="opacity-60">v{order.version}</span>}
    </span>
  )
}
