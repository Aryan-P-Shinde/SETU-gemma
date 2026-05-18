/**
 * SuperAdminPanel — Platform oversight for SUPER_ADMIN role.
 *
 * Shows:
 *   - Pending NGO registrations → approve / reject
 *   - Platform stats
 */

import { useState, useEffect } from 'react'
import { logout } from '../../lib/firebase'
import { listPendingOrgs, approveOrg, rejectOrg } from '../../lib/api'

interface Org {
  id: string
  name: string
  contact_email: string
  contact_phone: string
  city: string
  state: string
  registration_number: string
  focus_areas: string[]
  status: string
  created_at: string
}

interface Props {
  onLogout: () => void
}

export function SuperAdminPanel({ onLogout }: Props) {
  const [orgs, setOrgs] = useState<Org[]>([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [tab, setTab] = useState<'pending' | 'all'>('pending')

  const load = async () => {
    setLoading(true)
    try {
      const res = await listPendingOrgs()
      setOrgs((res.data as { [key: string]: Org[] } | Org[]
      ) as Org[])
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const handleApprove = async (org_id: string) => {
    setActionLoading(org_id)
    try {
      await approveOrg(org_id)
      setOrgs(prev => prev.filter(o => o.id !== org_id))
    } finally {
      setActionLoading(null)
    }
  }

  const handleReject = async (org_id: string) => {
    setActionLoading(org_id)
    try {
      await rejectOrg(org_id)
      setOrgs(prev => prev.filter(o => o.id !== org_id))
    } finally {
      setActionLoading(null)
    }
  }

  const timeAgo = (iso: string) => {
    const diff = Date.now() - new Date(iso).getTime()
    const h = Math.floor(diff / 3600000)
    if (h < 24) return `${h}h ago`
    return `${Math.floor(h / 24)}d ago`
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--paper)', display: 'flex', flexDirection: 'column' }}>
      {/* Top bar */}
      <div style={{ borderTop: '2px solid var(--ink)', borderBottom: '1px solid var(--rule)', padding: '10px 48px', fontFamily: 'var(--mono)', fontSize: 11, letterSpacing: '0.08em', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ fontWeight: 500 }}>SETU</span>
          <span style={{ color: 'var(--ink4)' }}>platform admin</span>
          <span style={{ padding: '2px 8px', background: 'var(--ink)', color: 'var(--paper)', fontSize: 9, letterSpacing: '0.08em' }}>SUPER ADMIN</span>
        </div>
        <button
          onClick={async () => { await logout(); onLogout() }}
          style={{ fontFamily: 'var(--mono)', fontSize: 9, color: 'var(--ink4)', background: 'transparent', border: 'none', cursor: 'pointer', letterSpacing: '0.06em' }}
        >
          sign out
        </button>
      </div>

      <div style={{ padding: '40px 48px', maxWidth: 900 }}>
        <h1 style={{ fontFamily: 'var(--serif)', fontSize: 28, fontWeight: 300, letterSpacing: '-0.02em', marginBottom: 8 }}>
          Platform overview
        </h1>

        {/* Tab bar */}
        <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid var(--rule)', marginBottom: 32, marginTop: 32 }}>
          {(['pending', 'all'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              style={{
                fontFamily: 'var(--mono)', fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase',
                padding: '8px 20px', border: 'none', background: 'transparent',
                color: tab === t ? 'var(--ink)' : 'var(--ink4)',
                borderBottom: tab === t ? '2px solid var(--ink)' : '2px solid transparent',
                cursor: 'pointer', marginBottom: -1,
              }}
            >
              {t === 'pending' ? `pending approval (${orgs.length})` : 'all ngos'}
            </button>
          ))}
        </div>

        {loading ? (
          <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink4)' }}>loading…</div>
        ) : orgs.length === 0 ? (
          <div style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--ink4)', padding: '40px 0' }}>
            No pending registrations. All NGOs reviewed.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {orgs.map(org => (
              <div
                key={org.id}
                style={{ border: '1px solid var(--rule)', padding: '20px 24px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 24 }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
                    <span style={{ fontFamily: 'var(--serif)', fontSize: 18, fontWeight: 400 }}>{org.name}</span>
                    <span style={{ fontFamily: 'var(--mono)', fontSize: 9, color: '#b97200', letterSpacing: '0.06em', padding: '2px 8px', border: '1px solid #e8c878', background: '#fffbf0' }}>
                      {org.status}
                    </span>
                  </div>
                  <div style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--ink3)', display: 'flex', gap: 20, flexWrap: 'wrap' }}>
                    <span>{org.contact_email}</span>
                    {org.contact_phone && <span>{org.contact_phone}</span>}
                    {org.city && <span>{org.city}{org.state ? `, ${org.state}` : ''}</span>}
                    {org.registration_number && <span>Reg: {org.registration_number}</span>}
                    <span style={{ color: 'var(--ink4)' }}>{timeAgo(org.created_at)}</span>
                  </div>
                  {org.focus_areas.length > 0 && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                      {org.focus_areas.map(f => (
                        <span key={f} style={{ fontFamily: 'var(--mono)', fontSize: 9, color: 'var(--ink3)', padding: '2px 8px', background: '#f0f0ec', letterSpacing: '0.04em' }}>
                          {f}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                  <button
                    onClick={() => handleReject(org.id)}
                    disabled={actionLoading === org.id}
                    style={{ fontFamily: 'var(--mono)', fontSize: 9, letterSpacing: '0.06em', textTransform: 'uppercase', padding: '7px 16px', border: '1px solid var(--rule)', background: 'transparent', color: 'var(--ink4)', cursor: 'pointer' }}
                  >
                    reject
                  </button>
                  <button
                    onClick={() => handleApprove(org.id)}
                    disabled={actionLoading === org.id}
                    style={{ fontFamily: 'var(--mono)', fontSize: 9, letterSpacing: '0.06em', textTransform: 'uppercase', padding: '7px 16px', border: '1px solid var(--ink)', background: actionLoading === org.id ? 'var(--ink)' : 'transparent', color: actionLoading === org.id ? 'var(--paper)' : 'var(--ink)', cursor: 'pointer' }}
                  >
                    {actionLoading === org.id ? '…' : 'approve'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}