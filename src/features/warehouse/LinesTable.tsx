import { useTranslation } from 'react-i18next'
import { formatQty, type Catalog } from '../../lib/catalog'
import { useGermanOnly } from '../../lib/prefs'

export interface Row { itemId: string; qty: number; old?: number | null; picked?: boolean; extra?: string }

/** Lines grouped by location > container in van order, so the warehouse can pick shelf by shelf. */
export default function LinesTable({ rows, catalog, onPick, compact }: {
  rows: Row[]
  catalog: Catalog
  onPick?: (itemId: string, picked: boolean) => void
  compact?: boolean
}) {
  const { t, i18n } = useTranslation()
  const [germanOnly] = useGermanOnly()
  const showSecond = (i18n.resolvedLanguage ?? 'de') !== 'de' && !germanOnly
  const sorted = rows
    .filter((r) => catalog.placeOf.has(r.itemId))
    .sort((a, b) => catalog.placeOf.get(a.itemId)!.index - catalog.placeOf.get(b.itemId)!.index)

  const cell = compact ? 'px-2 py-0.5' : 'px-2 py-1.5'
  return (
    <table className={`w-full border-collapse text-sm print:text-[11px] ${showSecond ? '' : 'lg:max-w-3xl'}`}>
      <thead>
        <tr className="border-b text-left text-xs uppercase text-neutral-500">
          {onPick && <th className={`${cell} w-8`}>✓</th>}
          <th className={cell}>Deutsch</th>
          {showSecond && <th className={cell}>{t('order.translation')}</th>}
          <th className={`${cell} w-16 text-right`}>{t('order.norm')}</th>
          <th className={`${cell} w-24 text-right`}>{t('order.needed')}</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((r, i) => {
          const place = catalog.placeOf.get(r.itemId)!
          const it = catalog.itemsById.get(r.itemId)!
          const header = i === 0 || catalog.placeOf.get(sorted[i - 1].itemId)!.container.id !== place.container.id
          const changed = r.old !== undefined
          return [
            header && (
              // Place header: green band like the paper lists, thick top line so it also stands out in black-and-white print.
              <tr key={`h-${r.itemId}`} className="break-inside-avoid break-after-avoid">
                <td colSpan={(onPick ? 1 : 0) + (showSecond ? 4 : 3)} className="border-t-2 border-black bg-pdf-location px-2 py-1.5 text-sm text-black [overflow-wrap:anywhere] print:py-1 print:text-[12px]">
                  <span className="font-bold uppercase tracking-wide">{place.location.name_de}</span>
                  <span className="font-bold"> › {place.container.name_de}</span>
                  {showSecond && place.container.label && <span className="font-normal"> · {place.container.label}</span>}
                </td>
              </tr>
            ),
            <tr key={r.itemId} className={`break-inside-avoid border-b ${changed ? 'bg-red-50' : ''} ${r.picked ? 'text-neutral-400 line-through' : ''}`}>
              {onPick && (
                <td className={cell}>
                  <input type="checkbox" className="h-5 w-5" checked={Boolean(r.picked)} onChange={(e) => onPick(r.itemId, e.target.checked)} />
                </td>
              )}
              <td className={`${cell} font-medium`}>{it.name_de}{it.spec && <span className="text-neutral-500"> {it.spec}</span>}</td>
              {showSecond && <td className={`${cell} text-neutral-600`}>{it.label}</td>}
              <td className={`${cell} text-right text-neutral-500`}>{formatQty(it.norm_qty)}</td>
              <td className={`${cell} text-right text-base font-bold`}>
                {changed && <span className="mr-1 text-xs font-normal text-red-600 line-through">{formatQty(r.old ?? 0)}</span>}
                {formatQty(r.qty)}
                {r.extra && <span className="ml-1 text-xs font-normal text-neutral-500">{r.extra}</span>}
              </td>
            </tr>,
          ]
        })}
      </tbody>
    </table>
  )
}
