import { useState, useEffect } from 'react'
import type { NeedCard } from '../lib/api'
import type { NeedCardsState } from '../hooks/useNeedCards'
import type { DispatchState } from '../hooks/useDispatch'
import { useIntake } from '../hooks/useIntake'
import { IntakePanel } from '../components/IntakePanel'
import { NeedCardDetail } from '../components/NeedCardDetail'
import { NEED_COLORS, PREDICTIVE_COLOR, isPredictive, urgencyColor, timeAgo } from '../constants/theme'

interface Props {
  nc: NeedCardsState
  dispatch: DispatchState
  initialCard?: NeedCard | null
  openIntakeOnMount?: boolean
}

export function NeedCardsSection({ nc, dispatch, initialCard, openIntakeOnMount }: Props) {
  const { cards, loading, openCount } = nc
  const { briefs, dispatches, briefLoading, handleDispatchAndBrief } = dispatch

  const [selected, setSelected] = useState<NeedCard | null>(initialCard ?? (cards[0] ?? null))
  const [searchQuery, setSearchQuery] = useState('')
  const [intakeOpen, setIntakeOpen]   = useState(openIntakeOnMount ?? false)

  const intake = useIntake()

  useEffect(() => {
    if (!selected && cards.length > 0) setSelected(cards[0])
    if (selected) {
      const fresh = cards.find(c => c.id === selected.id)
      if (fresh) setSelected(fresh)
    }
  }, [cards])

  useEffect(() => {
    if (openIntakeOnMount) setIntakeOpen(true)
  }, [openIntakeOnMount])

  const sorted = [...cards]
    .filter(c => !searchQuery ||
      c.description_clean.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.need_type.toLowerCase().includes(searchQuery.toLowerCase()))
    .sort((a, b) => b.urgency_score_eff - a.urgency_score_eff)

  const handleNewCard = (card: NeedCard) => {
    nc.setCards(prev => [card, ...prev])
    setSelected(card)
    setIntakeOpen(false)
  }

  const handleDup = (mergedId: string) => {
    nc.setCards(prev => prev.map(c =>
      c.id === mergedId ? { ...c, report_count: c.report_count + 1 } : c
    ))
  }

  return (
    <div style={{ flex: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>

      {/* LEFT: Feed */}
      <div style={{
        width: 300, flexShrink: 0,
        borderRight: '1px solid rgba(255,255,255,0.06)',
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
      }}>
        {/* Header */}
        <div style={{ padding: '18px 18px 0', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <div>
              <div style={{
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 18, fontWeight: 600, color: '#e8e5de',
                letterSpacing: '-0.02em', marginBottom: 3,
              }}>NeedCards</div>
              <div style={{
                fontFamily: "'DM Mono', monospace", fontSize: 9,
                color: 'rgba(232,229,222,.28)', letterSpacing: '0.06em',
                display: 'flex', alignItems: 'center', gap: 6,
              }}>
                <span className="live-dot" style={{ width: 4, height: 4 }} />
                {loading ? '…' : `${openCount} open`}
              </div>
            </div>
            <button
              onClick={() => { setIntakeOpen(true); intake.setSubmitStatus(null) }}
              className="cc-btn"
              style={{
                background: 'rgba(212,168,71,0.08)', border: '1px solid rgba(212,168,71,0.22)',
                padding: '7px 14px', fontFamily: "'DM Mono', monospace", fontSize: 9,
                letterSpacing: '0.08em', textTransform: 'uppercase', color: '#d4a847',
              }}
            >+ intake</button>
          </div>

          {/* Search */}
          <div style={{ marginBottom: 12, borderBottom: '1px solid rgba(255,255,255,0.07)', paddingBottom: 12 }}>
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="search cards…"
              style={{
                width: '100%', background: 'transparent', border: 'none',
                fontFamily: "'DM Mono', monospace", fontSize: 10,
                color: 'rgba(232,229,222,.5)', letterSpacing: '0.04em', padding: '3px 0',
              }}
            />
          </div>
        </div>

        {/* Feed list */}
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {loading
            ? Array.from({ length: 8 }).map((_, i) => (
                <div key={i} style={{ padding: '13px 18px', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                  <div className="skeleton" style={{ height: 8, width: '38%', marginBottom: 8 }} />
                  <div className="skeleton" style={{ height: 9, width: '88%', marginBottom: 5 }} />
                  <div className="skeleton" style={{ height: 9, width: '60%' }} />
                </div>
              ))
            : sorted.map(card => {
                const isP  = isPredictive(card)
                const col  = isP ? PREDICTIVE_COLOR : (NEED_COLORS[card.need_type] || NEED_COLORS.other)
                const isSel = selected?.id === card.id
                return (
                  <div
                    key={card.id}
                    onClick={() => setSelected(card)}
                    className="cc-card-row"
                    style={{
                      padding: '13px 18px',
                      borderBottom: '1px solid rgba(255,255,255,0.04)',
                      background: isSel
                        ? isP ? 'rgba(91,141,206,0.06)' : 'rgba(255,255,255,0.04)'
                        : 'transparent',
                      borderLeft: isSel
                        ? `3px solid ${isP ? PREDICTIVE_COLOR.text : col.bg}`
                        : isP
                          ? '3px solid rgba(91,141,206,0.2)'
                          : '3px solid transparent',
                      display: 'flex', gap: 10, alignItems: 'flex-start',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5, flexWrap: 'wrap' }}>
                        {/* Need type badge */}
                        <span style={{
                          fontFamily: "'DM Mono', monospace", fontSize: 8,
                          background: col.bg, color: isP ? PREDICTIVE_COLOR.text : col.text,
                          padding: '1px 5px', letterSpacing: '0.08em', textTransform: 'uppercase',
                          border: isP ? `1px solid ${PREDICTIVE_COLOR.border}` : 'none',
                        }}>{card.need_type}</span>

                        {/* Predictive badge */}
                        {isP && (
                          <span style={{
                            fontFamily: "'DM Mono', monospace", fontSize: 8,
                            background: PREDICTIVE_COLOR.badge,
                            color: PREDICTIVE_COLOR.text,
                            border: `1px solid ${PREDICTIVE_COLOR.border}`,
                            padding: '1px 5px', letterSpacing: '0.08em', textTransform: 'uppercase',
                          }}>◈ predictive</span>
                        )}

                        {card.needs_review && <span style={{ fontFamily: "'DM Mono', monospace", fontSize: 8, color: '#4a8fa8' }}>⚑</span>}
                        {card.report_count > 1 && <span style={{ fontFamily: "'DM Mono', monospace", fontSize: 8, color: 'rgba(232,229,222,.28)' }}>×{card.report_count}</span>}
                      </div>
                      <div style={{
                        fontSize: 12, fontWeight: isSel ? 500 : 400,
                        color: isSel ? '#e8e5de' : 'rgba(232,229,222,.55)',
                        lineHeight: 1.5, overflow: 'hidden',
                        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                      } as any}>{card.description_clean}</div>
                      <div style={{
                        fontFamily: "'DM Mono', monospace", fontSize: 8,
                        color: 'rgba(232,229,222,.22)', marginTop: 4, letterSpacing: '0.03em',
                      }}>{timeAgo(card.created_at)}</div>
                    </div>
                    <div style={{
                      fontFamily: "'Fraunces', Georgia, serif",
                      fontSize: 22, fontWeight: 300, lineHeight: 1,
                      color: isP ? PREDICTIVE_COLOR.text : urgencyColor(card.urgency_score_eff),
                      flexShrink: 0,
                    }}>{card.urgency_score_eff.toFixed(1)}</div>
                  </div>
                )
              })
          }
        </div>
      </div>

      {/* RIGHT: Detail */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {selected ? (
          <NeedCardDetail
            card={selected}
            brief={briefs[selected.id]}
            dispatch={dispatches[selected.id]}
            briefLoading={briefLoading === selected.id}
            onDispatchAndBrief={() => handleDispatchAndBrief(selected, () => {})}
          />
        ) : (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontFamily: "'Fraunces', Georgia, serif", fontSize: 30, fontWeight: 300, color: 'rgba(232,229,222,.12)' }}>Select a NeedCard</div>
            <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 10, color: 'rgba(232,229,222,.1)', letterSpacing: '0.06em' }}>← pick from the feed</div>
          </div>
        )}
      </div>

      {/* Intake panel overlay */}
      {intakeOpen && (
        <IntakePanel
          intake={intake}
          onClose={() => setIntakeOpen(false)}
          onNewCard={handleNewCard}
          onDup={handleDup}
        />
      )}
    </div>
  )
}