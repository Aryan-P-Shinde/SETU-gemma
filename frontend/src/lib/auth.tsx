/**
 * AuthContext — role-aware session management.
 *
 * DEV MODE (VITE_SKIP_AUTH=true):
 *   Skips Firebase entirely. Returns a synthetic NGO_ADMIN user immediately.
 *   Matches SKIP_AUTH=true on the backend. Both must be in sync.
 *
 * PROD MODE:
 *   Firebase onAuthStateChanged → getIdToken → GET /auth/me → SetuUser with role.
 */

import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import api from './api'

export type UserRole = 'NGO_ADMIN' | 'NGO_STAFF' | 'VOLUNTEER' | 'SUPER_ADMIN'

export interface AuthUser {
  uid: string
  email: string
  display_name: string
  role: UserRole
  org_id: string | null
  is_active: boolean
}

interface AuthState {
  firebaseUser: { uid: string; email: string | null } | null
  setuUser: AuthUser | null
  loading: boolean
  error: string | null
  refetch: () => Promise<void>
  devLogin: (role: UserRole) => void
  devLogout: () => void
}

const AuthContext = createContext<AuthState>({
  firebaseUser: null,
  setuUser: null,
  loading: true,
  error: null,
  refetch: async () => {},
  devLogin: () => {},
  devLogout: () => {},
})

const SKIP_AUTH = import.meta.env.VITE_SKIP_AUTH === 'true' || import.meta.env.DEV

// Synthetic users for dev mode — one per role so you can switch
const DEV_USERS: Record<UserRole, AuthUser> = {
  NGO_ADMIN:   { uid: 'dev_admin', email: 'admin@setu.dev', display_name: 'Dev Admin',   role: 'NGO_ADMIN',   org_id: 'dev_org_001', is_active: true },
  NGO_STAFF:   { uid: 'dev_staff', email: 'staff@setu.dev', display_name: 'Dev Staff',   role: 'NGO_STAFF',   org_id: 'dev_org_001', is_active: true },
  VOLUNTEER:   { uid: 'dev_vol',   email: 'vol@setu.dev',   display_name: 'Dev Volunteer',role: 'VOLUNTEER',   org_id: null,          is_active: true },
  SUPER_ADMIN: { uid: 'dev_super', email: 'super@setu.dev', display_name: 'Dev Super',   role: 'SUPER_ADMIN', org_id: null,          is_active: true },
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [setuUser, setSetuUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // ── Dev mode — skip Firebase entirely ─────────────────────────────────────
  if (SKIP_AUTH) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useEffect(() => {
      // Check if there's a saved dev role from a previous devLogin call
      const saved = sessionStorage.getItem('setu_dev_role') as UserRole | null
      if (saved && DEV_USERS[saved]) {
        setSetuUser(DEV_USERS[saved])
      }
      setLoading(false)
    }, [])

    const devLogin = (role: UserRole) => {
      sessionStorage.setItem('setu_dev_role', role)
      setSetuUser(DEV_USERS[role])
    }

    const devLogout = () => {
      sessionStorage.removeItem('setu_dev_role')
      setSetuUser(null)
    }

    return (
      <AuthContext.Provider value={{
        firebaseUser: setuUser ? { uid: setuUser.uid, email: setuUser.email } : null,
        setuUser,
        loading,
        error,
        refetch: async () => {},
        devLogin,
        devLogout,
      }}>
        {children}
      </AuthContext.Provider>
    )
  }

  // ── Prod mode — real Firebase ──────────────────────────────────────────────
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const [firebaseUser, setFirebaseUser] = useState<{ uid: string; email: string | null; getIdToken: () => Promise<string> } | null>(null)

  const fetchSetuUser = async (fbUser: { uid: string; getIdToken: () => Promise<string> }) => {
    try {
      const token = await fbUser.getIdToken()
      const res = await api.get<AuthUser>('/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      })
      setSetuUser(res.data)
      setError(null)
      localStorage.setItem('setu_token', token)
    } catch (err: unknown) {
      const e = err as { response?: { status?: number } }
      setError(e?.response?.status === 403 ? 'pending_registration' : 'fetch_failed')
      setSetuUser(null)
    }
  }

  // eslint-disable-next-line react-hooks/rules-of-hooks
  useEffect(() => {
    let unsub = () => {}
    import('./firebase').then(({ onAuth }) => {
      unsub = onAuth(async (fbUser) => {
        setFirebaseUser(fbUser as typeof firebaseUser)
        if (fbUser) {
          await fetchSetuUser(fbUser as { uid: string; getIdToken: () => Promise<string> })
        } else {
          setSetuUser(null)
          localStorage.removeItem('setu_token')
        }
        setLoading(false)
      })
    })
    return () => unsub()
  }, [])

  return (
    <AuthContext.Provider value={{
      firebaseUser: firebaseUser ? { uid: firebaseUser.uid, email: firebaseUser.email } : null,
      setuUser,
      loading,
      error,
      refetch: async () => { if (firebaseUser) await fetchSetuUser(firebaseUser) },
      devLogin: () => {},
      devLogout: () => {},
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)