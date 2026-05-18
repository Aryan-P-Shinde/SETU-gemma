import type { NeedCard } from '../lib/api'
import type { NeedCardsState } from '../hooks/useNeedCards'
import type { VolunteersState } from '../hooks/useVolunteers'
import { NEED_COLORS, urgencyColor, timeAgo } from '../constants/theme'
import { PredictiveScanButton } from '../components/PredictiveScanButton'

interface Props {
  nc: NeedCardsState
  vol: VolunteersState
  onGoToNeedCards: (card?: NeedCard) => void
  onGoToVolunteers: () => void
  onGoToMap: () => void
  onOpenIntake: () => void
  onGoToDebrief: () => void   // NEW — Step 5A
}

export function HomeSection({ nc, vol, onGoToNeedCards, onGoToVolunteers, onGoToMap, onOpenIntake, onGoToDebrief }: Props) {
  const { cards, loading, openCount, criticalCount, highCount, reviewCount } = nc
  const { volunteers, volAvailable, volBusy, volOffline } = vol

  const topCritical = [...cards]
    .filter(c => c.urgency_score_eff >= 7)
    .sort((a, b) => b.urgency_score_eff - a.urgency_score_eff)
    .slice(0, 4)

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '48px 56px' }}>

      {/* Section header */}
      <div style={{
        marginBottom: 52,
        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
      }}>
        <div>
          <div style={{
            fontFamily: "'DM Mono', monospace", fontSize: 10,
            color: 'rgba(232,229,222,.3)', letterSpacing: '0.12em',
            textTransform: 'uppercase', marginBottom: 12,
          }}>Command Centre</div>
          <h1 style={{
            fontFamily: "'Fraunces', Georgia, serif",
            fontSize: 42, fontWeight: 300, letterSpacing: '-0.03em',
            lineHeight: 1.1, color: '#e8e5de', margin: 0,
          }}>
            Operational<br />Overview
          </h1>
        </div>

        {/* Primary actions — top right, stacked */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end', marginTop: 4 }}>
          <button
            onClick={onOpenIntake}
            className="cc-btn"
            style={{
              background: 'rgba(212,168,71,0.1)',
              border: '1px solid rgba(212,168,71,0.35)',
              padding: '12px 24px',
              fontFamily: "'DM Mono', monospace", fontSize: 10,
              letterSpacing: '0.1em', textTransform: 'uppercase',
              color: '#d4a847', flexShrink: 0,
              display: 'flex', alignItems: 'center', gap: 8,
            }}
          >
            <span style={{ fontSize: 14, lineHeight: 1 }}>+</span>
            New Field Report
          </button>
          <PredictiveScanButton />
        </div>
      </div>

      {/* NeedCard stat blocks */}
      <div style={{ marginBottom: 48 }}>
        <div style={{
          fontFamily: "'DM Mono', monospace", fontSize: 9,
          color: 'rgba(232,229,222,.28)', letterSpacing: '0.1em',
          textTransform: 'uppercase', marginBottom: 20,
          display: 'flex', alignItems: 'center', gap: 10,
        }}>
          <span className="live-dot" style={{ width: 5, height: 5 }} />
          NeedCards
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1 }}>
          {[
            { label: 'Open',     value: loading ? '—' : openCount,     color: '#e8e5de', detail: 'active need cards' },
            { label: 'Critical', value: loading ? '—' : criticalCount, color: '#e03d25', detail: 'urgency ≥ 9.0' },
            { label: 'High',     value: loading ? '—' : highCount,     color: '#d4a847', detail: 'urgency ≥ 7.0' },
            { label: 'Review',   value: loading ? '—' : reviewCount,   color: '#4a8fa8', detail: 'needs human check' },
          ].map((s, i) => (
            <div
              key={s.label}
              className="stat-block"
              onClick={() => onGoToNeedCards()}
              style={{
                padding: '28px',
                background: '#0a0a08',
                border: '1px solid rgba(255,255,255,0.06)',
                cursor: 'pointer',
                animationDelay: `${i * 60}ms`,
                transition: 'border-color .15s',
              }}
              onMouseEnter={e => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)')}
              onMouseLeave={e => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)')}
            >
              <div style={{
                fontFamily: "'Fraunces', Georgia, serif",
                fontSize: 52, fontWeight: 300, lineHeight: 1,
                color: s.color, marginBottom: 14,
              }}>{s.value}</div>
              <div style={{
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 14, fontWeight: 600, color: 'rgba(232,229,222,.7)', marginBottom: 4,
              }}>{s.label}</div>
              <div style={{
                fontFamily: "'DM Mono', monospace", fontSize: 9,
                color: 'rgba(232,229,222,.25)', letterSpacing: '0.05em',
              }}>{s.detail}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Volunteers + critical cards */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, marginBottom: 48 }}>

        {/* Volunteers widget */}
        <div
          style={{
            background: '#0a0a08', border: '1px solid rgba(255,255,255,0.06)',
            padding: '28px', cursor: 'pointer', transition: 'border-color .15s',
          }}
          onClick={onGoToVolunteers}
          onMouseEnter={e => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)')}
          onMouseLeave={e => (e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)')}
        >
          <div style={{
            fontFamily: "'DM Mono', monospace", fontSize: 9,
            color: 'rgba(232,229,222,.28)', letterSpacing: '0.1em',
            textTransform: 'uppercase', marginBottom: 24,
            display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between',
          }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="live-dot" style={{ width: 5, height: 5, background: '#2a9d70' }} />
              Volunteers
            </span>
            <span style={{ color: 'rgba(232,229,222,.18)', fontSize: 10 }}>→</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 20 }}>
            {[
              { label: 'Available', value: volunteers.length > 0 ? volAvailable : '—', color: '#2a9d70' },
              { label: 'Deployed',  value: volunteers.length > 0 ? volBusy : '—',      color: '#d4a847' },
              { label: 'Offline',   value: volunteers.length > 0 ? volOffline : '—',   color: 'rgba(232,229,222,.3)' },
            ].map(s => (
              <div key={s.label}>
                <div style={{
                  fontFamily: "'Fraunces', Georgia, serif",
                  fontSize: 36, fontWeight: 300, lineHeight: 1, color: s.color, marginBottom: 8,
                }}>{s.value}</div>
                <div style={{
                  fontFamily: "'DM Sans', sans-serif", fontSize: 12, fontWeight: 500,
                  color: 'rgba(232,229,222,.45)',
                }}>{s.label}</div>
              </div>
            ))}
          </div>

          {volunteers.length === 0 && (
            <div style={{
              marginTop: 20, fontFamily: "'DM Mono', monospace", fontSize: 9,
              color: 'rgba(232,229,222,.2)', letterSpacing: '0.05em',
            }}>Open Volunteers to load roster</div>
          )}
        </div>

        {/* Critical cards widget */}
        <div style={{
          background: '#0a0a08', border: '1px solid rgba(255,255,255,0.06)',
          padding: '28px', display: 'flex', flexDirection: 'column',
        }}>
          <div style={{
            fontFamily: "'DM Mono', monospace", fontSize: 9,
            color: 'rgba(232,229,222,.28)', letterSpacing: '0.1em',
            textTransform: 'uppercase', marginBottom: 20,
            display: 'flex', alignItems: 'center', gap: 8,
          }}>
            <span className="live-dot red" style={{ width: 5, height: 5 }} />
            Top Critical
          </div>

          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
            {loading
              ? Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} style={{ padding: '12px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                    <div className="skeleton" style={{ height: 9, width: '60%', marginBottom: 8 }} />
                    <div className="skeleton" style={{ height: 8, width: '85%' }} />
                  </div>
                ))
              : topCritical.length > 0
                ? topCritical.map(card => (
                    <div
                      key={card.id}
                      onClick={() => onGoToNeedCards(card)}
                      className="cc-card-row"
                      style={{
                        padding: '12px 0',
                        borderBottom: '1px solid rgba(255,255,255,0.05)',
                        display: 'flex', alignItems: 'flex-start', gap: 14,
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{
                          fontFamily: "'DM Mono', monospace", fontSize: 8,
                          background: NEED_COLORS[card.need_type]?.bg || '#5a5a52',
                          color: '#fff', padding: '1px 6px', display: 'inline-block',
                          letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 5,
                        }}>{card.need_type}</div>
                        <div style={{
                          fontSize: 12, color: 'rgba(232,229,222,.65)', lineHeight: 1.45,
                          overflow: 'hidden', display: '-webkit-box',
                          WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                        } as any}>{card.description_clean}</div>
                      </div>
                      <div style={{
                        fontFamily: "'Fraunces', Georgia, serif",
                        fontSize: 22, fontWeight: 300, lineHeight: 1,
                        color: urgencyColor(card.urgency_score_eff), flexShrink: 0,
                      }}>{card.urgency_score_eff.toFixed(1)}</div>
                    </div>
                  ))
                : (
                  <div style={{
                    fontFamily: "'DM Mono', monospace", fontSize: 10,
                    color: 'rgba(232,229,222,.15)', padding: '24px 0', letterSpacing: '0.05em',
                  }}>No critical or high urgency cards</div>
                )
            }
          </div>

          <button
            onClick={() => onGoToNeedCards()}
            className="cc-btn"
            style={{
              marginTop: 16, background: 'transparent',
              border: '1px solid rgba(255,255,255,0.09)',
              padding: '9px 0', width: '100%',
              fontFamily: "'DM Mono', monospace", fontSize: 9,
              letterSpacing: '0.1em', textTransform: 'uppercase',
              color: 'rgba(232,229,222,.35)',
            }}
          >View all NeedCards →</button>
        </div>
      </div>

      {/* Quick actions — secondary nav only (New Field Report lives in the page header) */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <button
          onClick={onGoToMap}
          className="cc-btn"
          style={{
            background: 'transparent', border: '1px solid rgba(255,255,255,0.1)',
            padding: '14px 28px',
            fontFamily: "'DM Mono', monospace", fontSize: 10,
            letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(232,229,222,.4)',
          }}
        >Open Map View →</button>

        <button
          onClick={onGoToDebrief}
          className="cc-btn"
          style={{
            background: 'transparent', border: '1px solid rgba(42,157,112,0.2)',
            padding: '14px 28px',
            fontFamily: "'DM Mono', monospace", fontSize: 10,
            letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(42,157,112,.6)',
          }}
        >Post-Crisis Debrief →</button>
      </div>
    </div>
  )
}