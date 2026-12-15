import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import type { AppRole } from '../lib/types'

export default function RequireRole({ roles, children }: { roles: AppRole[]; children: ReactNode }) {
  const { session, profile, loading } = useAuth()
  if (loading) return <div className="p-8 text-center text-neutral-500">…</div>
  if (!session || !profile) return <Navigate to="/login" replace />
  if (!roles.includes(profile.role)) return <Navigate to="/" replace />
  return <>{children}</>
}
