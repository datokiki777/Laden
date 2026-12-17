import { db, must } from './db'
import type { Order, OrderLine } from './types'
import { formatDay, formatStamp } from './dates'

/** Excel for management: one sheet of lists, one of every line, one of totals per item. */
export async function exportOrdersXlsx(orders: Order[], fileName: string) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  const ids = orders.map((o) => o.id)
  const lines: OrderLine[] = []
  for (let i = 0; i < ids.length; i += 100) {
    lines.push(...(must(await db().from('order_lines').select('order_id, item_id, requested_qty, issued_qty, picked').in('order_id', ids.slice(i, i + 100))) as OrderLine[]))
  }
  const itemIds = [...new Set(lines.map((l) => l.item_id))]
  const items = new Map<string, { name_de: string; spec: string | null; unit: string | null }>()
  for (let i = 0; i < itemIds.length; i += 200) {
    for (const it of must(await db().from('items').select('id, name_de, spec, unit').in('id', itemIds.slice(i, i + 200))) as { id: string; name_de: string; spec: string | null; unit: string | null }[]) items.set(it.id, it)
  }
  const byId = new Map(orders.map((o) => [o.id, o]))
  const head = (titles: string[]) => titles.map((value) => ({ value, fontWeight: 'bold' as const }))

  const listRows = [
    head(['Ladetag', 'Kennzeichen', 'Montageleiter', 'Status', 'Version', 'Monteur 1', 'Monteur 2', 'Gesendet', 'Positionen', 'Kommentar']),
    ...orders.map((o) => [
      formatDay(o.load_date), o.vans?.plate ?? '', o.vans?.groups?.name ?? '', o.status, o.version, o.worker1 ?? '', o.worker2 ?? '',
      o.last_sent_at ? formatStamp(o.last_sent_at) : '', lines.filter((l) => l.order_id === o.id && l.requested_qty > 0).length, o.comment ?? '',
    ]),
  ]
  const lineRows = [
    head(['Ladetag', 'Kennzeichen', 'Montageleiter', 'Artikel', 'Größe', 'Einheit', 'Bedarf', 'Ausgegeben', 'Kommissioniert']),
    ...lines.filter((l) => l.requested_qty > 0).map((l) => {
      const o = byId.get(l.order_id)!
      const it = items.get(l.item_id)
      return [formatDay(o.load_date), o.vans?.plate ?? '', o.vans?.groups?.name ?? '', it?.name_de ?? '', it?.spec ?? '', it?.unit ?? '',
        Number(l.requested_qty), l.issued_qty == null ? null : Number(l.issued_qty), l.picked ? 'ja' : '']
    }),
  ]
  const totals = new Map<string, number>()
  for (const l of lines) totals.set(l.item_id, (totals.get(l.item_id) ?? 0) + Number(l.requested_qty))
  const totalRows = [
    head(['Artikel', 'Größe', 'Einheit', 'Summe Bedarf']),
    ...[...totals].filter(([, q]) => q > 0).map(([id, q]) => {
      const it = items.get(id)
      return [it?.name_de ?? '', it?.spec ?? '', it?.unit ?? '', q]
    }).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  ]
  await writeXlsxFile([
    { data: listRows, sheet: 'Listen' },
    { data: lineRows, sheet: 'Positionen' },
    { data: totalRows, sheet: 'Summen' },
  ]).toFile(fileName)
}
