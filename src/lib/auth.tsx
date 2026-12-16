import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { vanEmail } from './plate'
import { toAuthPassword } from './password'
import type { Profile } from './types'
import i18n from '../i18n'

interface AuthState {
  session: Session | null
  profile: Profile | null
  loading: boolean
  signInVan: (plate: string, pin: string) => Promise<string | null>
  signInStaff: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(Boolean(supabase))
  const qc = useQueryClient()
  const lastUser = useRef<string | null | undefined>(undefined)

  useEffect(() => {
    if (!supabase) return
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (!data.session) setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  // Another account on the same device (log out, log in as someone else): drop everything the previous
  // account loaded, otherwise its lists, vans and leaders are shown until they happen to refetch.
  const userId = session?.user.id ?? null
  useEffect(() => {
    if (lastUser.current !== undefined && lastUser.current !== userId) {
      setProfile(null)
      qc.clear()
    }
    lastUser.current = userId
  }, [userId, qc])

  useEffect(() => {
    if (!supabase || !session) {
      setProfile(null)
      return
    }
    setLoading(true)
    void supabase
      .from('profiles')
      .select('id, role, display_name, language, group_id, van_id')
      .eq('id', session.user.id)
      .single()
      .then(({ data }) => {
        setProfile((data as Profile) ?? null)
        setLoading(false)
      })
  }, [session])

  const signIn = async (email: string, password: string) => {
    if (!supabase) return 'not-configured'
    // Accounts made in the app store the wrapped secret; older ones made in the dashboard the plain one.
    const first = await supabase.auth.signInWithPassword({ email, password: toAuthPassword(password) })
    if (!first.error) return null
    if (password.length < 6) return first.error.message
    const second = await supabase.auth.signInWithPassword({ email, password })
    return second.error ? second.error.message : null
  }

  const value: AuthState = {
    session,
    profile,
    loading,
    signInVan: (plate, pin) => signIn(vanEmail(plate), pin),
    signInStaff: (email, password) => signIn(email.trim().toLowerCase(), password),
    signOut: async () => {
      await supabase?.auth.signOut()
      setProfile(null)
      qc.clear()
    },
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}

/** Persist the chosen UI language on the profile so it follows the user across devices. */
export async function saveLanguage(profileId: string, lang: string) {
  await i18n.changeLanguage(lang)
  await supabase?.from('profiles').update({ language: lang }).eq('id', profileId)
}
