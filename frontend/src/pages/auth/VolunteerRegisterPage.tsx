/**
 * VolunteerRegisterPage.tsx — Volunteer self-registration.
 *
 * Flow:
 *   1. Volunteer fills their details (name, phone, skills, location)
 *   2. POST /volunteers → volunteer created (availability: offline until approved)
 *   3. Redirect to VolunteerPortal
 *
 * TODO: Implement full registration form.
 *       For now this is a placeholder — volunteer registration is handled
 *       inline in the NGO CommandCentre's VolunteerRoster component.
 */

interface Props {
  onBack: () => void
  onSuccess: () => void
}

export function VolunteerRegisterPage({ onBack, onSuccess: _onSuccess }: Props) {
  return (
    <div style={{
      minHeight: '100vh', background: 'var(--paper)',
      display: 'flex', flexDirection: 'column',
    }}>
      {/* Top bar */}
      <div style={{
        borderTop: '2px solid var(--ink)',
        borderBottom: '1px solid var(--rule)',
        padding: '10px 48px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ fontFamily: 'var(--mono)', fontSize: 11, fontWeight: 500, letterSpacing: '0.08em' }}>SETU</span>
          <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--ink4)', letterSpacing: '0.06em' }}>volunteer registration</span>
        </div>
        <button
          onClick={onBack}
          style={{ fontFamily: 'var(--mono)', fontSize: 9, color: 'var(--ink4)', background: 'transparent', border: 'none', cursor: 'pointer', letterSpacing: '0.06em' }}
        >
          ← back
        </button>
      </div>

      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center', maxWidth: 400 }}>
          <div style={{ fontFamily: 'var(--serif)', fontSize: 28, fontWeight: 300, marginBottom: 12 }}>
            Volunteer registration
          </div>
          <p style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--ink4)', letterSpacing: '0.06em', lineHeight: 1.7 }}>
            Self-registration form coming soon.<br />
            Contact your NGO coordinator to be added to the system.
          </p>
        </div>
      </div>
    </div>
  )
}
