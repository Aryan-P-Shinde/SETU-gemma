/**
 * ProtectedRoute.tsx — Role-based route guard.
 *
 * Wraps a component and only renders it when the user holds one of the
 * allowed roles. Redirects unauthenticated users to the landing screen and
 * shows a spinner while auth state is still loading.
 */

import type { ReactNode } from 'react'
import { useAuth } from '../lib/auth'

interface Props {
  /** Roles that are permitted to view this route. Empty = any authenticated user. */
  allowedRoles?: string[]
  /** What to render when access is granted. */
  children: ReactNode
  /** Called when the user is not authenticated or not authorised. */
  onDeny: () => void
}

function Spinner() {
  return (
    <div style={{
      minHeight: '100vh', background: 'var(--paper)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div style={{
        fontFamily: 'var(--mono)', fontSize: 10,
        color: 'var(--ink4)', letterSpacing: '0.08em',
      }}>
        SETU · loading…
      </div>
    </div>
  )
}

export function ProtectedRoute({ allowedRoles = [], children, onDeny }: Props) {
  const { setuUser, loading } = useAuth()

  if (loading) return <Spinner />

  if (!setuUser) {
    onDeny()
    return null
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(setuUser.role)) {
    onDeny()
    return null
  }

  return <>{children}</>
}
