/**
 * AppRouter.tsx — Role-based routing for SETU.
 *
 * Handles all navigation decisions after auth resolves:
 *
 *   Not logged in              → LandingPage (with NGO register / login entry points)
 *   Logged in, loading role    → loading spinner
 *   NGO_ADMIN / NGO_STAFF      → CommandCentre  (was DashboardPage)
 *   VOLUNTEER                  → VolunteerPortal (was VolunteerApp)
 *   SUPER_ADMIN                → SuperAdminPanel
 *   Org pending approval       → PendingApprovalPage
 *   /volunteer path            → VolunteerPortal (direct link, no auth needed)
 *   /register path             → NGORegisterPage
 */

import { useState, useEffect } from 'react'
import { useAuth } from '../lib/auth'

import { LandingPage }          from '../pages/LandingPage'
import { CommandCentre }        from '../pages/ngo/CommandCentre'
import { VolunteerPortal }      from '../pages/volunteer/VolunteerPortal'
import { NGORegisterPage }      from '../pages/auth/NGORegisterPage'
import { PendingApprovalPage }  from '../pages/auth/PendingApprovalPage'
import { SuperAdminPanel }      from '../pages/admin/SuperAdminPanel'

type Screen = 'landing' | 'login' | 'register' | 'volunteer_direct'

const SKIP_AUTH = import.meta.env.VITE_SKIP_AUTH === 'true' || import.meta.env.DEV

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

export function AppRouter() {
  const { setuUser, loading, devLogin, devLogout } = useAuth()
  const [screen, setScreen] = useState<Screen>(() => {
    const p = window.location.pathname
    if (p.startsWith('/volunteer')) return 'volunteer_direct'
    if (p.startsWith('/register'))  return 'register'
    return 'landing'
  })
  const [orgStatus, setOrgStatus] = useState<string | null>(null)
  const [orgName,   setOrgName]   = useState<string | undefined>(undefined)

  useEffect(() => {
    if (!setuUser?.org_id) return
    import('../lib/api').then(({ getMyOrg }) => {
      getMyOrg()
        .then(res => {
          const org = res.data as { status: string; name: string }
          setOrgStatus(org.status)
          setOrgName(org.name)
        })
        .catch(() => setOrgStatus('approved'))
    })
  }, [setuUser?.org_id])

  const go = (s: Screen) => setScreen(s)

  const handleLogout = async () => {
    if (SKIP_AUTH) {
      devLogout()
    } else {
      const { logout } = await import('../lib/firebase')
      await logout()
    }
    setOrgStatus(null)
    go('landing')
  }

  // ── Direct volunteer path — no auth needed ────────────────────────────────
  if (screen === 'volunteer_direct') {
    return <VolunteerPortal onBack={() => go('landing')} />
  }

  if (loading) return <Spinner />

  // ── Not logged in ─────────────────────────────────────────────────────────
  if (!setuUser) {
    if (screen === 'register') {
      return <NGORegisterPage onBack={() => go('landing')} onSuccess={() => go('landing')} />
    }

    return (
      <LandingPage
        onEnterDashboard={() => {
          if (SKIP_AUTH) {
            devLogin('NGO_ADMIN')       // instantly log in as NGO admin
          } else {
            go('login')
          }
        }}
        onEnterVolunteer={() => {
          if (SKIP_AUTH) {
            go('volunteer_direct')      // volunteer app needs no auth
          } else {
            devLogin('VOLUNTEER')       // won't run in prod
            go('volunteer_direct')
          }
        }}
        onRegisterNGO={() => go('register')}
      />
    )
  }

  // ── Logged in — route by role ─────────────────────────────────────────────
  if (setuUser.role === 'SUPER_ADMIN') {
    return <SuperAdminPanel onLogout={handleLogout} />
  }

  if (setuUser.role === 'NGO_ADMIN' || setuUser.role === 'NGO_STAFF') {
    // Org status check (skip in dev — no real org in Firestore)
    if (!SKIP_AUTH && setuUser.org_id && orgStatus === null) return <Spinner />
    if (!SKIP_AUTH && orgStatus === 'pending') {
      return <PendingApprovalPage orgName={orgName} onLogout={handleLogout} />
    }
    return <CommandCentre onBack={handleLogout} />
  }

  if (setuUser.role === 'VOLUNTEER') {
    return <VolunteerPortal onBack={handleLogout} />
  }

  // Fallback
  return (
    <LandingPage
      onEnterDashboard={() => SKIP_AUTH ? devLogin('NGO_ADMIN') : go('login')}
      onEnterVolunteer={() => go('volunteer_direct')}
      onRegisterNGO={() => go('register')}
    />
  )
}
