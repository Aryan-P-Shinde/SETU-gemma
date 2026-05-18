/**
 * PendingApprovalPage — shown to NGOs whose org is still pending.
 */

import { logout } from '../../lib/firebase'

interface Props {
  orgName?: string
  onLogout: () => void
}

export function PendingApprovalPage({ orgName, onLogout }: Props) {
  const handleLogout = async () => {
    await logout()
    onLogout()
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--paper)', display: 'flex', flexDirection: 'column' }}>
      {/* Top bar */}
      <div style={{ borderTop: '2px solid var(--ink)', borderBottom: '1px solid var(--rule)', padding: '10px 48px', fontFamily: 'var(--mono)', fontSize: 11, letterSpacing: '0.08em', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ fontWeight: 500 }}>SETU</span>
          <span style={{ color: 'var(--ink4)' }}>disaster response coordination</span>
        </div>
        <button
          onClick={handleLogout}
          style={{ fontFamily: 'var(--mono)', fontSize: 9, color: 'var(--ink4)', background: 'transparent', border: 'none', cursor: 'pointer', letterSpacing: '0.06em' }}
        >
          sign out
        </button>
      </div>

      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: 440, textAlign: 'center' }}>
          {/* Animated waiting indicator */}
          <div style={{ width: 56, height: 56, border: '2px solid var(--rule)', borderTop: '2px solid var(--ink)', borderRadius: '50%', margin: '0 auto 32px', animation: 'spin 1.5s linear infinite' }} />
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

          <h1 style={{ fontFamily: 'var(--serif)', fontSize: 28, fontWeight: 300, letterSpacing: '-0.02em', marginBottom: 12 }}>
            Awaiting approval
          </h1>
          {orgName && (
            <p style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink4)', letterSpacing: '0.05em', marginBottom: 16 }}>
              {orgName}
            </p>
          )}
          <p style={{ fontFamily: 'var(--sans)', fontSize: 14, color: 'var(--ink3)', lineHeight: 1.6, marginBottom: 40 }}>
            Your NGO registration is under review by the SETU platform team. Once approved, you'll have full access to the command centre. This typically takes under 24 hours.
          </p>

          <div style={{ background: '#f5f5f0', border: '1px solid var(--rule)', padding: '16px 20px', fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink3)', textAlign: 'left', marginBottom: 32 }}>
            <div style={{ marginBottom: 8, fontWeight: 500, color: 'var(--ink)' }}>While you wait:</div>
            <div style={{ marginBottom: 4 }}>→ Gather your volunteer contact list</div>
            <div style={{ marginBottom: 4 }}>→ Prepare field report templates</div>
            <div>→ Check docs at setu.org/guide</div>
          </div>

          <button
            onClick={handleLogout}
            style={{ fontFamily: 'var(--mono)', fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', padding: '10px 24px', border: '1px solid var(--rule)', background: 'transparent', color: 'var(--ink3)', cursor: 'pointer' }}
          >
            sign out
          </button>
        </div>
      </div>
    </div>
  )
}