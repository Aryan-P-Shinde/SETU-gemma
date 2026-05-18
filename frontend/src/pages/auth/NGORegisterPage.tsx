/**
 * NGORegisterPage — NGO self-registration.
 *
 * Flow:
 *   1. User fills org details
 *   2. Firebase createUserWithEmailAndPassword → Firebase UID
 *   3. POST /auth/register/ngo → org created (status: pending)
 *   4. User sees "pending approval" screen
 *   5. Super admin approves → user can log in to dashboard
 */

import { useState } from 'react'
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth'
import { auth } from '../../lib/firebase'
import { registerNGO } from '../../lib/api'

const FOCUS_OPTIONS = [
  'flood', 'earthquake', 'cyclone', 'fire', 'drought',
  'medical', 'food & nutrition', 'shelter', 'water & sanitation',
  'child welfare', 'women safety', 'education', 'logistics',
]

interface Props {
  onBack: () => void
  onSuccess: () => void
}

export function NGORegisterPage({ onBack, onSuccess }: Props) {
  const [step, setStep] = useState<'form' | 'submitting' | 'pending' | 'error'>('form')
  const [errorMsg, setErrorMsg] = useState('')

  // Account fields
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [adminName, setAdminName] = useState('')

  // Org fields
  const [orgName, setOrgName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [state, setState] = useState('')
  const [regNumber, setRegNumber] = useState('')
  const [focusAreas, setFocusAreas] = useState<string[]>([])

  const toggleFocus = (area: string) =>
    setFocusAreas(prev =>
      prev.includes(area) ? prev.filter(a => a !== area) : [...prev, area]
    )

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match')
      return
    }
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters')
      return
    }

    setStep('submitting')
    setErrorMsg('')

    try {
      // 1. Create Firebase account
      const credential = await createUserWithEmailAndPassword(auth, email, password)
      await updateProfile(credential.user, { displayName: adminName })
      const token = await credential.user.getIdToken()
      localStorage.setItem('setu_token', token)

      // 2. Register NGO in SETU backend
      await registerNGO({
        uid: credential.user.uid,
        email,
        display_name: adminName,
        org_name: orgName,
        contact_phone: phone,
        address,
        city,
        state,
        registration_number: regNumber,
        focus_areas: focusAreas,
      })

      setStep('pending')
    } catch (err: unknown) {
      const e = err as { code?: string; response?: { data?: { detail?: string } } }
      const msg =
        e?.response?.data?.detail ||
        (e?.code === 'auth/email-already-in-use' ? 'This email is already registered.' :
         e?.code === 'auth/weak-password' ? 'Password too weak.' :
         'Registration failed. Please try again.')
      setErrorMsg(msg)
      setStep('form')
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    border: 'none',
    borderBottom: '1px solid var(--rule-s)',
    background: 'transparent',
    fontFamily: 'var(--sans)',
    fontSize: 14,
    padding: '8px 0',
    outline: 'none',
    color: 'var(--ink)',
    boxSizing: 'border-box',
  }

  const labelStyle: React.CSSProperties = {
    fontFamily: 'var(--mono)',
    fontSize: 9,
    color: 'var(--ink4)',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    marginBottom: 4,
    display: 'block',
  }

  if (step === 'pending') {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--paper)', display: 'flex', flexDirection: 'column' }}>
        <TopBar />
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ width: 440, textAlign: 'center' }}>
            <div style={{ width: 48, height: 48, borderRadius: '50%', background: '#e8f5e9', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px', fontSize: 24 }}>
              ✓
            </div>
            <h1 style={{ fontFamily: 'var(--serif)', fontSize: 28, fontWeight: 300, letterSpacing: '-0.02em', marginBottom: 12 }}>
              Registration submitted
            </h1>
            <p style={{ fontFamily: 'var(--sans)', fontSize: 14, color: 'var(--ink3)', lineHeight: 1.6, marginBottom: 32 }}>
              Your organisation has been registered and is pending approval by the SETU platform team. You'll be able to log in once approved — typically within 24 hours.
            </p>
            <div style={{ background: '#f5f5f0', border: '1px solid var(--rule)', padding: '16px 20px', fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink3)', textAlign: 'left', marginBottom: 32 }}>
              <div style={{ marginBottom: 4 }}>org name: <span style={{ color: 'var(--ink)' }}>{orgName}</span></div>
              <div>status: <span style={{ color: '#b97200' }}>pending approval</span></div>
            </div>
            <button
              onClick={onBack}
              style={{ fontFamily: 'var(--mono)', fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', padding: '10px 24px', border: '1px solid var(--ink)', background: 'transparent', color: 'var(--ink)', cursor: 'pointer' }}
            >
              back to home
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--paper)', display: 'flex', flexDirection: 'column' }}>
      <TopBar />
      <div style={{ flex: 1, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '48px 24px 80px' }}>
        <div style={{ width: '100%', maxWidth: 560 }}>
          <button
            onClick={onBack}
            style={{ fontFamily: 'var(--mono)', fontSize: 9, color: 'var(--ink4)', background: 'transparent', border: 'none', cursor: 'pointer', letterSpacing: '0.06em', marginBottom: 32, padding: 0 }}
          >
            ← back
          </button>
          <h1 style={{ fontFamily: 'var(--serif)', fontSize: 32, fontWeight: 300, letterSpacing: '-0.02em', marginBottom: 4 }}>
            Register your NGO
          </h1>
          <p style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--ink4)', letterSpacing: '0.06em', marginBottom: 40, textTransform: 'uppercase' }}>
            Free to use · Pending approval from SETU admin
          </p>

          <form onSubmit={submit}>
            {/* ── Admin account ── */}
            <SectionHeader label="Admin account" />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 24px', marginBottom: 20 }}>
              <Field label="Your name" required>
                <input style={inputStyle} value={adminName} onChange={e => setAdminName(e.target.value)} required />
              </Field>
              <Field label="Work email" required>
                <input style={inputStyle} type="email" value={email} onChange={e => setEmail(e.target.value)} required />
              </Field>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 24px', marginBottom: 32 }}>
              <Field label="Password (min 8 chars)" required>
                <input style={inputStyle} type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} />
              </Field>
              <Field label="Confirm password" required>
                <input style={inputStyle} type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required />
              </Field>
            </div>

            {/* ── Organisation ── */}
            <SectionHeader label="Organisation details" />
            <div style={{ marginBottom: 20 }}>
              <Field label="Organisation name" required>
                <input style={inputStyle} value={orgName} onChange={e => setOrgName(e.target.value)} required />
              </Field>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 24px', marginBottom: 20 }}>
              <Field label="Contact phone">
                <input style={inputStyle} type="tel" value={phone} onChange={e => setPhone(e.target.value)} />
              </Field>
              <Field label="NGO / 80G registration number">
                <input style={inputStyle} value={regNumber} onChange={e => setRegNumber(e.target.value)} />
              </Field>
            </div>
            <div style={{ marginBottom: 20 }}>
              <Field label="Address">
                <input style={inputStyle} value={address} onChange={e => setAddress(e.target.value)} />
              </Field>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 24px', marginBottom: 32 }}>
              <Field label="City">
                <input style={inputStyle} value={city} onChange={e => setCity(e.target.value)} />
              </Field>
              <Field label="State">
                <input style={inputStyle} value={state} onChange={e => setState(e.target.value)} />
              </Field>
            </div>

            {/* ── Focus areas ── */}
            <SectionHeader label="Focus areas" />
            <p style={{ fontFamily: 'var(--mono)', fontSize: 9, color: 'var(--ink4)', letterSpacing: '0.05em', marginBottom: 12 }}>
              Select the disaster types your organisation responds to
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 40 }}>
              {FOCUS_OPTIONS.map(area => (
                <button
                  key={area}
                  type="button"
                  onClick={() => toggleFocus(area)}
                  style={{
                    fontFamily: 'var(--mono)',
                    fontSize: 10,
                    letterSpacing: '0.05em',
                    padding: '5px 12px',
                    border: `1px solid ${focusAreas.includes(area) ? 'var(--ink)' : 'var(--rule)'}`,
                    background: focusAreas.includes(area) ? 'var(--ink)' : 'transparent',
                    color: focusAreas.includes(area) ? 'var(--paper)' : 'var(--ink3)',
                    cursor: 'pointer',
                    borderRadius: 2,
                    transition: 'all 0.12s',
                  }}
                >
                  {area}
                </button>
              ))}
            </div>

            {errorMsg && (
              <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--accent)', marginBottom: 16, padding: '10px 12px', background: '#fff5f5', border: '1px solid #ffd0d0' }}>
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={step === 'submitting'}
              style={{
                fontFamily: 'var(--mono)',
                fontSize: 10,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                padding: '12px 32px',
                border: '1px solid var(--ink)',
                background: step === 'submitting' ? 'var(--ink)' : 'transparent',
                color: step === 'submitting' ? 'var(--paper)' : 'var(--ink)',
                cursor: step === 'submitting' ? 'default' : 'pointer',
                width: '100%',
                transition: 'all 0.15s',
              }}
            >
              {step === 'submitting' ? 'registering…' : 'register organisation'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}

function TopBar() {
  return (
    <div style={{ borderTop: '2px solid var(--ink)', borderBottom: '1px solid var(--rule)', padding: '10px 48px', fontFamily: 'var(--mono)', fontSize: 11, letterSpacing: '0.08em', display: 'flex', alignItems: 'center', gap: 16 }}>
      <span style={{ fontWeight: 500 }}>SETU</span>
      <span style={{ color: 'var(--ink4)' }}>disaster response coordination</span>
    </div>
  )
}

function SectionHeader({ label }: { label: string }) {
  return (
    <div style={{ fontFamily: 'var(--mono)', fontSize: 9, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ink4)', borderBottom: '1px solid var(--rule)', paddingBottom: 8, marginBottom: 20 }}>
      {label}
    </div>
  )
}

function Field({ label, children, required }: { label: string; children: React.ReactNode; required?: boolean }) {
  return (
    <div style={{ marginBottom: 4 }}>
      <div style={{ fontFamily: 'var(--mono)', fontSize: 9, color: 'var(--ink4)', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 4 }}>
        {label}{required && <span style={{ color: 'var(--accent)', marginLeft: 2 }}>*</span>}
      </div>
      {children}
    </div>
  )
}