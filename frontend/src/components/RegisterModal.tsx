import { useState } from 'react'
import type { VolunteerCreate } from '../lib/api'
import { createVolunteer } from '../lib/api'

interface Props {
  onClose: () => void
  onRegistered: () => void
}

const DEFAULT_FORM: VolunteerCreate = {
  name: '', phone: '', language_pref: 'en', skills: [],
  current_lat: 22.572, current_lng: 88.363, max_radius_km: 10,
}

export function RegisterModal({ onClose, onRegistered }: Props) {
  const [form, setForm]             = useState<VolunteerCreate>(DEFAULT_FORM)
  const [skillInput, setSkillInput] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError]           = useState<string | null>(null)

  const addSkill = () => {
    if (!skillInput.trim()) return
    setForm(prev => ({ ...prev, skills: [...prev.skills, skillInput.trim()] }))
    setSkillInput('')
  }

  const removeSkill = (s: string) =>
    setForm(prev => ({ ...prev, skills: prev.skills.filter(sk => sk !== s) }))

  const handleSubmit = async () => {
    if (!form.name.trim()) { setError('Name is required'); return }
    setSubmitting(true); setError(null)
    try {
      await createVolunteer(form)
      onRegistered()
      onClose()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Registration failed')
    } finally {
      setSubmitting(false)
    }
  }

  const fields: { label: string; key: keyof VolunteerCreate; type: string; placeholder: string }[] = [
    { label: 'Name *',           key: 'name',           type: 'text',   placeholder: 'Full name' },
    { label: 'Phone',            key: 'phone',          type: 'tel',    placeholder: '+91 …' },
    { label: 'Language',         key: 'language_pref',  type: 'text',   placeholder: 'en / hi / bn …' },
    { label: 'Max radius (km)',  key: 'max_radius_km',  type: 'number', placeholder: '10' },
    { label: 'Latitude',         key: 'current_lat',    type: 'number', placeholder: '22.572' },
    { label: 'Longitude',        key: 'current_lng',    type: 'number', placeholder: '88.363' },
  ]

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 100,
        background: 'rgba(0,0,0,0.7)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: '#0d0d0b', border: '1px solid rgba(255,255,255,0.1)',
          width: 440, maxHeight: '85vh', overflowY: 'auto',
          padding: '32px', animation: 'slideUp .2s ease',
        }}
      >
        <div style={{
          fontFamily: "'DM Sans', sans-serif",
          fontSize: 18, fontWeight: 600, color: '#e8e5de',
          letterSpacing: '-0.01em', marginBottom: 24,
        }}>Register Volunteer</div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {fields.map(f => (
            <div key={f.key}>
              <div style={{
                fontFamily: "'DM Mono', monospace", fontSize: 8,
                color: 'rgba(232,229,222,.3)', letterSpacing: '0.09em',
                textTransform: 'uppercase', marginBottom: 7,
              }}>{f.label}</div>
              <input
                type={f.type}
                placeholder={f.placeholder}
                value={(form as any)[f.key]}
                onChange={e => setForm(prev => ({
                  ...prev,
                  [f.key]: f.type === 'number' ? parseFloat(e.target.value) : e.target.value,
                }))}
                style={{
                  width: '100%', background: 'transparent',
                  border: 'none', borderBottom: '1px solid rgba(255,255,255,0.1)',
                  fontFamily: "'DM Sans', sans-serif", fontSize: 14,
                  color: '#e8e5de', padding: '5px 0',
                }}
              />
            </div>
          ))}

          {/* Skills */}
          <div>
            <div style={{
              fontFamily: "'DM Mono', monospace", fontSize: 8,
              color: 'rgba(232,229,222,.3)', letterSpacing: '0.09em',
              textTransform: 'uppercase', marginBottom: 7,
            }}>Skills</div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input
                type="text"
                placeholder="add skill…"
                value={skillInput}
                onChange={e => setSkillInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') addSkill() }}
                style={{
                  flex: 1, background: 'transparent',
                  border: 'none', borderBottom: '1px solid rgba(255,255,255,0.1)',
                  fontFamily: "'DM Sans', sans-serif", fontSize: 14,
                  color: '#e8e5de', padding: '5px 0',
                }}
              />
              <button
                onClick={addSkill}
                className="cc-btn"
                style={{
                  background: 'transparent', border: '1px solid rgba(255,255,255,0.12)',
                  fontFamily: "'DM Mono', monospace", fontSize: 9,
                  letterSpacing: '0.07em', color: 'rgba(232,229,222,.4)', padding: '6px 12px',
                }}
              >add</button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {form.skills.map(s => (
                <span
                  key={s}
                  onClick={() => removeSkill(s)}
                  style={{
                    fontFamily: "'DM Mono', monospace", fontSize: 9,
                    padding: '3px 8px',
                    background: 'rgba(42,157,112,0.08)', border: '1px solid rgba(42,157,112,0.2)',
                    color: '#2a9d70', cursor: 'pointer',
                  }}
                >{s} ×</span>
              ))}
            </div>
          </div>

          {error && (
            <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 9, color: '#e03d25', letterSpacing: '0.05em' }}>
              {error}
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="cc-btn"
              style={{
                flex: 1,
                background: 'rgba(42,157,112,0.1)', border: '1px solid rgba(42,157,112,0.3)',
                fontFamily: "'DM Mono', monospace", fontSize: 10,
                letterSpacing: '0.1em', textTransform: 'uppercase',
                padding: '13px', color: '#2a9d70',
              }}
            >{submitting ? '⟳ registering…' : 'Register'}</button>
            <button
              onClick={onClose}
              className="cc-btn"
              style={{
                background: 'transparent', border: '1px solid rgba(255,255,255,0.1)',
                fontFamily: "'DM Mono', monospace", fontSize: 10,
                letterSpacing: '0.1em', textTransform: 'uppercase',
                padding: '13px 20px', color: 'rgba(232,229,222,.3)',
              }}
            >Cancel</button>
          </div>
        </div>
      </div>
    </div>
  )
}
