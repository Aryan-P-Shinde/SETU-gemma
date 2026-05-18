import { useEffect, useState } from 'react'
import type { Volunteer } from '../lib/api'
import type { VolunteersState } from '../hooks/useVolunteers'
import { RegisterModal } from '../components/RegisterModal'

interface Props {
  vol: VolunteersState
}

export function VolunteersSection({ vol }: Props) {
  const {
    volunteers, loading, volAvailable, volBusy,
    filter, setFilter, search, setSearch, filtered, load,
  } = vol

  const [selected, setSelected]         = useState<Volunteer | null>(null)
  const [showRegister, setShowRegister] = useState(false)

  // Load volunteers the first time this section mounts
  useEffect(() => {
    if (volunteers.length === 0) load()
  }, [])

  const avColor = (av: string) =>
    av === 'available' ? '#2a9d70' : av === 'busy' ? '#d4a847' : 'rgba(232,229,222,.25)'

  return (
    <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>

      {/* LEFT: Roster */}
      <div style={{
        width: 340, flexShrink: 0,
        borderRight: '1px solid rgba(255,255,255,0.06)',
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
      }}>
        <div style={{ padding: '18px 18px 0', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <div>
              <div style={{
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 18, fontWeight: 600, color: '#e8e5de',
                letterSpacing: '-0.02em', marginBottom: 3,
              }}>Volunteers</div>
              <div style={{
                fontFamily: "'DM Mono', monospace", fontSize: 9,
                color: 'rgba(232,229,222,.28)', letterSpacing: '0.06em',
                display: 'flex', alignItems: 'center', gap: 6,
              }}>
                <span className="live-dot" style={{ width: 4, height: 4, background: '#2a9d70' }} />
                {loading ? '…' : `${volAvailable} avail · ${volBusy} deployed`}
              </div>
            </div>
            <button
              onClick={() => setShowRegister(true)}
              className="cc-btn"
              style={{
                background: 'rgba(42,157,112,0.08)', border: '1px solid rgba(42,157,112,0.22)',
                padding: '7px 14px', fontFamily: "'DM Mono', monospace", fontSize: 9,
                letterSpacing: '0.08em', textTransform: 'uppercase', color: '#2a9d70',
              }}
            >+ register</button>
          </div>

          {/* Search + filter */}
          <div style={{ marginBottom: 14 }}>
            <input
              type="text" value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="search name or skill…"
              style={{
                width: '100%', background: 'transparent', border: 'none',
                borderBottom: '1px solid rgba(255,255,255,0.08)',
                fontFamily: "'DM Mono', monospace", fontSize: 10,
                color: 'rgba(232,229,222,.5)', letterSpacing: '0.04em',
                padding: '5px 0', marginBottom: 10,
              }}
            />
            <div style={{ display: 'flex', gap: 4 }}>
              {(['all', 'available', 'busy', 'offline'] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className="cc-btn"
                  style={{
                    fontFamily: "'DM Mono', monospace", fontSize: 8,
                    letterSpacing: '0.07em', textTransform: 'uppercase',
                    padding: '4px 9px', border: 'none',
                    background: filter === f ? 'rgba(255,255,255,0.07)' : 'transparent',
                    color: filter === f ? '#e8e5de' : 'rgba(232,229,222,.3)',
                  }}
                >{f}</button>
              ))}
            </div>
          </div>
        </div>

        {/* List */}
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {loading
            ? Array.from({ length: 6 }).map((_, i) => (
                <div key={i} style={{ padding: '13px 18px', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                  <div className="skeleton" style={{ height: 9, width: '50%', marginBottom: 8 }} />
                  <div className="skeleton" style={{ height: 8, width: '75%' }} />
                </div>
              ))
            : filtered.map(vol => {
                const isSel = selected?.id === vol.id
                return (
                  <div
                    key={vol.id}
                    onClick={() => setSelected(vol)}
                    className="vol-row"
                    style={{
                      padding: '13px 18px',
                      borderBottom: '1px solid rgba(255,255,255,0.04)',
                      background: isSel ? 'rgba(255,255,255,0.04)' : 'transparent',
                      borderLeft: isSel ? '3px solid #2a9d70' : '3px solid transparent',
                      display: 'flex', alignItems: 'center', gap: 12,
                    }}
                  >
                    <span style={{
                      width: 6, height: 6, borderRadius: '50%',
                      background: avColor(vol.availability), flexShrink: 0,
                    }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{
                        fontSize: 13, fontWeight: 500,
                        color: isSel ? '#e8e5de' : 'rgba(232,229,222,.7)', marginBottom: 3,
                      }}>{vol.name}</div>
                      <div style={{
                        fontFamily: "'DM Mono', monospace", fontSize: 8,
                        color: 'rgba(232,229,222,.28)', letterSpacing: '0.04em',
                      }}>{vol.skills.slice(0, 3).join(' · ') || 'no skills listed'}</div>
                    </div>
                    <div style={{
                      fontFamily: "'DM Mono', monospace", fontSize: 8,
                      color: avColor(vol.availability), letterSpacing: '0.06em',
                      textTransform: 'uppercase', flexShrink: 0,
                    }}>{vol.availability}</div>
                  </div>
                )
              })
          }
        </div>
      </div>

      {/* RIGHT: Detail */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {selected ? (
          <div style={{ padding: '32px 36px', overflowY: 'auto', flex: 1 }}>
            <div style={{ maxWidth: 560 }}>
              {/* Name + status */}
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 20, marginBottom: 32 }}>
                <div style={{ flex: 1 }}>
                  <div style={{
                    fontFamily: "'DM Sans', sans-serif",
                    fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em',
                    color: '#e8e5de', marginBottom: 6,
                  }}>{selected.name}</div>
                  <div style={{
                    fontFamily: "'DM Mono', monospace", fontSize: 9,
                    color: 'rgba(232,229,222,.3)', letterSpacing: '0.06em',
                  }}>{selected.id.slice(0, 16)}</div>
                </div>
                <span style={{
                  fontFamily: "'DM Mono', monospace", fontSize: 9,
                  letterSpacing: '0.1em', textTransform: 'uppercase',
                  padding: '5px 12px',
                  background: selected.availability === 'available' ? 'rgba(42,157,112,0.1)'
                    : selected.availability === 'busy' ? 'rgba(212,168,71,0.1)'
                    : 'rgba(255,255,255,0.05)',
                  border: `1px solid ${selected.availability === 'available' ? 'rgba(42,157,112,0.3)'
                    : selected.availability === 'busy' ? 'rgba(212,168,71,0.3)'
                    : 'rgba(255,255,255,0.1)'}`,
                  color: avColor(selected.availability),
                }}>{selected.availability}</span>
              </div>

              {/* Stats grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 24 }}>
                {[
                  { label: 'Phone',    value: selected.phone || '—' },
                  { label: 'Language', value: selected.language_pref.toUpperCase() },
                  { label: 'Radius',   value: `${selected.max_radius_km} km` },
                ].map(item => (
                  <div key={item.label} style={{
                    padding: '12px 14px',
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.06)',
                  }}>
                    <div style={{
                      fontFamily: "'DM Mono', monospace", fontSize: 8,
                      color: 'rgba(232,229,222,.28)', letterSpacing: '0.07em',
                      textTransform: 'uppercase', marginBottom: 6,
                    }}>{item.label}</div>
                    <div style={{ fontSize: 15, fontWeight: 500, color: '#e8e5de' }}>{item.value}</div>
                  </div>
                ))}
              </div>

              {/* Skills */}
              <div>
                <div style={{
                  fontFamily: "'DM Mono', monospace", fontSize: 8,
                  color: 'rgba(232,229,222,.28)', letterSpacing: '0.09em',
                  textTransform: 'uppercase', marginBottom: 10,
                }}>skills</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {selected.skills.length > 0
                    ? selected.skills.map(s => (
                        <span key={s} style={{
                          fontFamily: "'DM Mono', monospace", fontSize: 10,
                          padding: '4px 10px',
                          background: 'rgba(42,157,112,0.08)',
                          border: '1px solid rgba(42,157,112,0.2)',
                          color: '#2a9d70',
                        }}>{s.replace(/_/g, ' ')}</span>
                      ))
                    : <span style={{ fontFamily: "'DM Mono', monospace", fontSize: 10, color: 'rgba(232,229,222,.22)' }}>no skills listed</span>
                  }
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontFamily: "'Fraunces', Georgia, serif", fontSize: 30, fontWeight: 300, color: 'rgba(232,229,222,.1)' }}>Select a volunteer</div>
            <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 10, color: 'rgba(232,229,222,.1)', letterSpacing: '0.06em' }}>← pick from the roster</div>
          </div>
        )}
      </div>

      {showRegister && (
        <RegisterModal
          onClose={() => setShowRegister(false)}
          onRegistered={load}
        />
      )}
    </div>
  )
}
