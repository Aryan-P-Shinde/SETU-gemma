/**
 * LoginPage — email + password login for NGO admins and staff.
 *
 * Dev mode (SKIP_AUTH): this page is never shown — App.tsx calls devLogin() directly.
 * Prod mode: Firebase signInWithEmailAndPassword → onAuthStateChanged → role routing.
 */

import { useState } from 'react'
import { login } from '../../lib/firebase'

interface Props {
  onBack: () => void
}

export function LoginPage({ onBack }: Props) {
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email, password)
      // onAuthStateChanged in auth.tsx picks up the session automatically —
      // no need to call anything here, App.tsx will re-render via AuthProvider
    } catch (err: unknown) {
      const e = err as { code?: string }
      setError(
        e?.code === 'auth/user-not-found'    ? 'No account found with this email.' :
        e?.code === 'auth/wrong-password'    ? 'Incorrect password.' :
        e?.code === 'auth/invalid-email'     ? 'Invalid email address.' :
        e?.code === 'auth/too-many-requests' ? 'Too many attempts. Try again later.' :
        'Login failed. Check your credentials.'
      )
    } finally {
      setLoading(false)
    }
  }

  const input: React.CSSProperties = {
    width: '100%',
    border: 'none',
    borderBottom: '1px solid var(--rule-s)',
    background: 'transparent',
    fontFamily: 'var(--sans)',
    fontSize: 14,
    padding: '10px 0',
    outline: 'none',
    color: 'var(--ink)',
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--paper)', display: 'flex', flexDirection: 'column' }}>

      {/* Top bar */}
      <div style={{
        borderTop: '2px solid var(--ink)',
        borderBottom: '1px solid var(--rule)',
        padding: '10px 48px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ fontFamily: 'var(--mono)', fontSize: 11, fontWeight: 500, letterSpacing: '0.08em' }}>SETU</span>
          <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--ink4)', letterSpacing: '0.06em' }}>disaster response coordination</span>
        </div>
        <button
          onClick={onBack}
          style={{ fontFamily: 'var(--mono)', fontSize: 9, color: 'var(--ink4)', background: 'transparent', border: 'none', cursor: 'pointer', letterSpacing: '0.06em' }}
        >
          ← back
        </button>
      </div>

      {/* Form */}
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: '100%', maxWidth: 360 }}>

          <h1 style={{ fontFamily: 'var(--serif)', fontSize: 32, fontWeight: 300, letterSpacing: '-0.02em', marginBottom: 6 }}>
            Sign in
          </h1>
          <p style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--ink4)', letterSpacing: '0.06em', marginBottom: 40 }}>
            NGO admin · staff access
          </p>

          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: 24 }}>
              <label style={{ fontFamily: 'var(--mono)', fontSize: 9, color: 'var(--ink4)', letterSpacing: '0.07em', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>
                Email
              </label>
              <input
                style={input}
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                autoFocus
                placeholder="you@organisation.org"
              />
            </div>

            <div style={{ marginBottom: 32 }}>
              <label style={{ fontFamily: 'var(--mono)', fontSize: 9, color: 'var(--ink4)', letterSpacing: '0.07em', textTransform: 'uppercase', display: 'block', marginBottom: 4 }}>
                Password
              </label>
              <input
                style={input}
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                placeholder="••••••••"
              />
            </div>

            {error && (
              <div style={{
                fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--accent)',
                padding: '10px 12px', background: 'var(--accent-d)',
                border: '1px solid rgba(194,68,42,0.2)', marginBottom: 20,
              }}>
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%',
                fontFamily: 'var(--mono)', fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase',
                padding: '13px 0',
                border: '1px solid var(--ink)',
                background: loading ? 'var(--ink)' : 'transparent',
                color: loading ? 'var(--paper)' : 'var(--ink)',
                cursor: loading ? 'default' : 'pointer',
                transition: 'all 0.15s',
              }}
            >
              {loading ? 'signing in…' : 'sign in →'}
            </button>
          </form>

          <div style={{ marginTop: 32, paddingTop: 24, borderTop: '1px solid var(--rule)' }}>
            <p style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--ink4)', letterSpacing: '0.05em' }}>
              New organisation?{' '}
              <button
                onClick={onBack}
                style={{ background: 'transparent', border: 'none', fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--ink3)', cursor: 'pointer', textDecoration: 'underline', padding: 0, letterSpacing: '0.05em' }}
              >
                Register your NGO
              </button>
            </p>
          </div>

        </div>
      </div>
    </div>
  )
}