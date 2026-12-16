import { useQuery } from '@tanstack/react-query'
import { db, must } from './db'
import { useAuth } from './auth'
import { LANGUAGES, type Lang } from './types'

/** Languages every leader and van has; the admin adds one more per leader. */
export const BASE_LANGS: Lang[] = ['de', 'en']
export const FLAGS: Record<Lang, string> = { de: '🇩🇪', en: '🇬🇧', ka: '🇬🇪', ro: '🇷🇴', bg: '🇧🇬', sl: '🇸🇮' }
export const EXTRA_LANGS = LANGUAGES.filter((l) => !BASE_LANGS.includes(l))

/**
 * The UI languages the signed-in user may pick.
 * Leader and van: German, English and the leader's language. Admin, warehouse, not signed in,
 * or a leader whose language the admin has not chosen yet: all languages.
 */
export function useAllowedLangs(): readonly Lang[] {
  const { profile } = useAuth()
  const scoped = profile?.role === 'leader' || profile?.role === 'van'
  const q = useQuery({
    queryKey: ['team-lang', profile?.id],
    enabled: scoped,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      if (profile!.role === 'van') {
        if (!profile!.van_id) return null
        const v = must(await db().from('vans').select('groups(lang)').eq('id', profile!.van_id).maybeSingle()) as { groups: { lang: string | null } | null } | null
        return v?.groups?.lang ?? null
      }
      const g = must(await db().from('groups').select('lang').eq('leader_id', profile!.id).maybeSingle()) as { lang: string | null } | null
      return g?.lang ?? null
    },
  })
  const extra = q.data as Lang | null | undefined
  if (!scoped || !extra) return LANGUAGES
  return [...BASE_LANGS, extra]
}
