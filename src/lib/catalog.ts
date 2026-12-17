import { useQuery } from '@tanstack/react-query'
import { db, must } from './db'
import type { Container, Item, Location } from './types'

export interface CatalogContainer extends Container { label: string; items: (Item & { label: string })[] }
export interface CatalogLocation extends Location { label: string; containers: CatalogContainer[] }
export interface Catalog {
  locations: CatalogLocation[]
  itemsById: Map<string, Item & { label: string }>
  /** item id -> "location › container" for print/sorting */
  placeOf: Map<string, { location: CatalogLocation; container: CatalogContainer; index: number }>
  /** German category (Werkzeug, Material, Fitting) -> text in the chosen language */
  categoryLabel: Map<string, string>
}

/** Whole catalog with the second-column text in `lang` (falls back to empty: German is always shown). */
export function useCatalog(lang: string) {
  return useQuery({
    queryKey: ['catalog', lang],
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<Catalog> => {
      const [locs, conts, items, tr] = await Promise.all([
        db().from('locations').select('id, name_de, sort_order').eq('active', true).order('sort_order'),
        db().from('containers').select('id, location_id, name_de, sort_order').eq('active', true).order('sort_order'),
        db().from('items').select('id, container_id, category_de, name_de, spec, norm_qty, unit, image_path, sort_order')
          .eq('active', true).order('sort_order'),
        lang === 'de'
          ? Promise.resolve({ data: [], error: null })
          : db().from('translations').select('entity, entity_id, text').eq('lang', lang),
      ])
      const t = new Map<string, string>()
      for (const r of must(tr) as { entity: string; entity_id: string; text: string }[]) t.set(`${r.entity}:${r.entity_id}`, r.text)

      const locations: CatalogLocation[] = (must(locs) as Location[]).map((l) => ({
        ...l, label: t.get(`location:${l.id}`) ?? '', containers: [],
      }))
      const locById = new Map(locations.map((l) => [l.id, l]))
      const contById = new Map<string, CatalogContainer>()
      for (const c of must(conts) as Container[]) {
        const cc: CatalogContainer = { ...c, label: t.get(`container:${c.id}`) ?? '', items: [] }
        contById.set(c.id, cc)
        locById.get(c.location_id)?.containers.push(cc)
      }
      const itemsById = new Map<string, Item & { label: string }>()
      const placeOf: Catalog['placeOf'] = new Map()
      let index = 0
      for (const i of must(items) as Item[]) {
        const it = { ...i, label: t.get(`item:${i.id}`) ?? '' }
        itemsById.set(i.id, it)
        contById.get(i.container_id)?.items.push(it)
      }
      for (const l of locations) for (const c of l.containers) for (const it of c.items) placeOf.set(it.id, { location: l, container: c, index: index++ })
      const categoryLabel = new Map<string, string>()
      for (const [k, v] of t) if (k.startsWith('category:')) categoryLabel.set(k.slice(9), v)
      return { locations, itemsById, placeOf, categoryLabel }
    },
  })
}

/** Rows the paper lists print orange (fittings). */
export const isFitting = (category: string | null) => category === 'Fitting'

/** Photos shipped with the app start with "app/" (public folder); all others are in Supabase storage. */
export const isAppImage = (path: string) => path.startsWith('app/')
export const itemImageUrl = (path: string) =>
  isAppImage(path) ? `./${path.slice(4)}` : db().storage.from('item-images').getPublicUrl(path).data.publicUrl

export const formatQty = (n: number | null | undefined) => (n == null ? '' : Number.isInteger(n) ? String(n) : String(n).replace('.', ','))
