import { useState } from 'react'
import type { NeedCard, QuickDispatchResponse } from '../lib/api'
import { NEED_COLORS, PREDICTIVE_COLOR, isPredictive, urgencyColor, urgencyLabel, timeAgo } from '../constants/theme'

type PanelTab = 'card' | 'brief' | 'dispatch'

interface Props {
  card: NeedCard
  brief: string | undefined
  dispatch: QuickDispatchResponse | undefined
  briefLoading: boolean
  onDispatchAndBrief: () => void
}

export function NeedCardDetail({ card, brief, dispatch, briefLoading, onDispatchAndBrief }: Props) {
  const [tab, setTab] = useState<PanelTab>('card')
  const isP = isPredictive(card)
  const C   = isP ? PREDICTIVE_COLOR : (NEED_COLORS[card.need_type] || NEED_COLORS.other)

  // Predictive-only fields stored on Firestore doc but not in NeedCard type
  const predCard = card as any
  const confidence     = predCard.prediction_confidence as number | undefined
  const signals        = predCard.prediction_signals    as string[] | undefined
  const prePositions   = predCard.pre_position_actions  as string[] | undefined

  return (
    <>
      {/* Card header */}
      <div style={{
        padding: '22px 28px',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
        flexShrink: 0, display: 'flex', alignItems: 'flex-start', gap: 20,
        background: isP ? 'rgba(91,141,206,0.04)' : '#0a0a08',
        borderTop: isP ? `2px solid ${PREDICTIVE_COLOR.border}` : 'none',
      }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <span style={{
              fontFamily: "'DM Mono', monospace", fontSize: 9,
              background: isP ? PREDICTIVE_COLOR.badge : C.bg,
              color: isP ? PREDICTIVE_COLOR.text : (C as any).text,
              padding: '3px 9px', letterSpacing: '0.09em', textTransform: 'uppercase',
              border: isP ? `1px solid ${PREDICTIVE_COLOR.border}` : 'none',
            }}>{card.need_type}</span>

            {/* Predictive badge */}
            {isP && (
              <span style={{
                fontFamily: "'DM Mono', monospace", fontSize: 9,
                color: PREDICTIVE_COLOR.text,
                border: `1px solid ${PREDICTIVE_COLOR.border}`,
                background: PREDICTIVE_COLOR.badge,
                padding: '2px 8px', letterSpacing: '0.08em',
              }}>◈ predictive</span>
            )}

            {!isP && (
              <span style={{
                fontFamily: "'DM Mono', monospace", fontSize: 9,
                color: urgencyColor(card.urgency_score_eff),
                border: `1px solid ${urgencyColor(card.urgency_score_eff)}30`,
                padding: '2px 8px', letterSpacing: '0.08em',
              }}>{urgencyLabel(card.urgency_score_eff)}</span>
            )}

            {card.needs_review && (
              <span style={{
                fontFamily: "'DM Mono', monospace", fontSize: 9,
                color: '#4a8fa8', border: '1px solid rgba(74,143,168,.25)',
                padding: '2px 8px', letterSpacing: '0.07em',
              }}>⚑ REVIEW</span>
            )}
            {card.report_count > 1 && (
              <span style={{ fontFamily: "'DM Mono', monospace", fontSize: 9, color: 'rgba(232,229,222,.3)' }}>
                ×{card.report_count} reports
              </span>
            )}
          </div>
          <div style={{ fontSize: 15, fontWeight: 500, color: '#e8e5de', lineHeight: 1.55, marginBottom: 8 }}>
            {card.description_clean}
          </div>
          <div style={{
            fontFamily: "'DM Mono', monospace", fontSize: 9,
            color: 'rgba(232,229,222,.25)', letterSpacing: '0.04em',
          }}>
            {card.id.slice(0, 12)} · {timeAgo(card.created_at)}
            {card.location_text_raw ? ` · ${card.location_text_raw}` : ''}
          </div>
        </div>

        <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10 }}>
          <div style={{
            fontFamily: "'Fraunces', Georgia, serif",
            fontSize: 36, fontWeight: 300, lineHeight: 1,
            color: isP ? PREDICTIVE_COLOR.text : urgencyColor(card.urgency_score_eff),
          }}>
            {isP && confidence !== undefined
              ? `${Math.round(confidence * 100)}%`
              : card.urgency_score_eff.toFixed(1)
            }
          </div>
          <div style={{
            fontFamily: "'DM Mono', monospace", fontSize: 8,
            color: 'rgba(232,229,222,.25)', letterSpacing: '0.06em',
            textTransform: 'uppercase',
          }}>
            {isP ? 'confidence' : 'urgency'}
          </div>
          {!isP && (
            <button
              onClick={onDispatchAndBrief}
              disabled={briefLoading}
              className="cc-btn"
              style={{
                fontFamily: "'DM Mono', monospace", fontSize: 9,
                letterSpacing: '0.09em', textTransform: 'uppercase',
                padding: '10px 18px',
                background: briefLoading ? 'rgba(42,157,112,.12)' : 'rgba(42,157,112,.08)',
                border: `1px solid rgba(42,157,112,${briefLoading ? .5 : .22})`,
                color: '#2a9d70',
              }}
            >
              {briefLoading ? '⟳ generating…' : dispatch ? '↻ regenerate brief' : '→ dispatch + brief'}
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div style={{
        display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.06)',
        flexShrink: 0, padding: '0 28px', background: '#080806',
      }}>
        {(['card', 'brief', 'dispatch'] as PanelTab[]).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className="panel-tab"
            style={{
              fontFamily: "'DM Mono', monospace", fontSize: 9,
              letterSpacing: '0.09em', textTransform: 'uppercase',
              padding: '12px 16px', border: 'none', background: 'transparent',
              color: tab === t ? '#e8e5de' : 'rgba(232,229,222,.28)',
              borderBottom: tab === t
                ? `2px solid ${isP ? PREDICTIVE_COLOR.text : '#d4a847'}`
                : '2px solid transparent',
            }}
          >
            {t}
            {t === 'brief' && brief ? ' ●' : ''}
            {t === 'dispatch' && dispatch ? ' ●' : ''}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '28px' }}>

        {/* CARD TAB */}
        {tab === 'card' && (
          <div style={{ display: 'grid', gap: 16, maxWidth: 640 }}>

            {/* Predictive meta block — only on predictive cards */}
            {isP && (
              <div style={{
                padding: '16px 18px', borderRadius: 6,
                background: 'rgba(91,141,206,0.06)',
                border: `1px solid ${PREDICTIVE_COLOR.border}`,
                borderLeft: `3px solid ${PREDICTIVE_COLOR.text}`,
              }}>
                <div style={{
                  fontFamily: "'DM Mono', monospace", fontSize: 8,
                  color: PREDICTIVE_COLOR.text, letterSpacing: '0.1em',
                  textTransform: 'uppercase', marginBottom: 12,
                }}>◈ Gemma 4 signal analysis</div>

                {/* Confidence */}
                {confidence !== undefined && (
                  <div style={{ marginBottom: 12 }}>
                    <div style={{
                      fontFamily: "'DM Mono', monospace", fontSize: 8,
                      color: 'rgba(232,229,222,.3)', letterSpacing: '0.07em',
                      textTransform: 'uppercase', marginBottom: 5,
                    }}>Prediction confidence</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{
                        flex: 1, height: 3, background: 'rgba(255,255,255,0.06)',
                        borderRadius: 2, overflow: 'hidden',
                      }}>
                        <div style={{
                          width: `${Math.round(confidence * 100)}%`,
                          height: '100%',
                          background: confidence >= 0.7 ? '#2a9d70' : confidence >= 0.5 ? '#d4a847' : PREDICTIVE_COLOR.text,
                          borderRadius: 2,
                          transition: 'width 0.3s',
                        }} />
                      </div>
                      <span style={{
                        fontFamily: "'Fraunces', Georgia, serif",
                        fontSize: 18, fontWeight: 300, color: PREDICTIVE_COLOR.text,
                      }}>{Math.round(confidence * 100)}%</span>
                    </div>
                  </div>
                )}

                {/* Triggering signals */}
                {signals && signals.length > 0 && (
                  <div style={{ marginBottom: 12 }}>
                    <div style={{
                      fontFamily: "'DM Mono', monospace", fontSize: 8,
                      color: 'rgba(232,229,222,.3)', letterSpacing: '0.07em',
                      textTransform: 'uppercase', marginBottom: 6,
                    }}>Triggered by</div>
                    {signals.map((s, i) => (
                      <div key={i} style={{
                        fontSize: 12, color: 'rgba(232,229,222,.6)',
                        lineHeight: 1.5, marginBottom: 5,
                        paddingLeft: 10,
                        borderLeft: `2px solid ${PREDICTIVE_COLOR.border}`,
                      }}>{s}</div>
                    ))}
                  </div>
                )}

                {/* Pre-position recommendations */}
                {prePositions && prePositions.length > 0 && (
                  <div>
                    <div style={{
                      fontFamily: "'DM Mono', monospace", fontSize: 8,
                      color: 'rgba(232,229,222,.3)', letterSpacing: '0.07em',
                      textTransform: 'uppercase', marginBottom: 6,
                    }}>Recommended pre-positioning</div>
                    {prePositions.map((a, i) => (
                      <div key={i} style={{
                        fontSize: 12, color: 'rgba(42,157,112,.8)',
                        lineHeight: 1.5, marginBottom: 5,
                        paddingLeft: 10,
                      }}>→ {a}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Urgency reasoning — human cards only */}
            {!isP && card.urgency_reasoning && (
              <div style={{
                padding: '16px 18px',
                background: `${urgencyColor(card.urgency_score_eff)}08`,
                borderLeft: `3px solid ${urgencyColor(card.urgency_score_eff)}`,
              }}>
                <div style={{
                  fontFamily: "'DM Mono', monospace", fontSize: 8,
                  color: urgencyColor(card.urgency_score_eff),
                  letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 9,
                }}>urgency reasoning</div>
                <p style={{ fontSize: 14, color: 'rgba(232,229,222,.7)', lineHeight: 1.75 }}>
                  {card.urgency_reasoning}
                </p>
              </div>
            )}

            {/* Predictive urgency reasoning */}
            {isP && card.urgency_reasoning && (
              <div style={{
                padding: '16px 18px',
                background: 'rgba(91,141,206,0.04)',
                borderLeft: `3px solid rgba(91,141,206,0.3)`,
              }}>
                <div style={{
                  fontFamily: "'DM Mono', monospace", fontSize: 8,
                  color: PREDICTIVE_COLOR.text,
                  letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 9,
                }}>urgency reasoning</div>
                <p style={{ fontSize: 14, color: 'rgba(232,229,222,.7)', lineHeight: 1.75 }}>
                  {card.urgency_reasoning}
                </p>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              {[
                { label: 'Base urgency',    value: card.urgency_score_base.toFixed(1) },
                { label: 'Eff urgency',     value: card.urgency_score_eff.toFixed(1) },
                { label: 'Affected',        value: card.affected_count ? `${card.affected_count}` : '—' },
                { label: 'Reports',         value: `×${card.report_count}` },
                { label: 'Geo confidence',  value: card.geo_confidence > 0 ? `${(card.geo_confidence * 100).toFixed(0)}%` : '—' },
                { label: 'Extraction',      value: card.extraction_failed ? '⚠ failed' : '✓ ok' },
              ].map(item => (
                <div key={item.label} style={{
                  padding: '12px 14px',
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.06)',
                }}>
                  <div style={{
                    fontFamily: "'DM Mono', monospace", fontSize: 8,
                    color: 'rgba(232,229,222,.3)', letterSpacing: '0.07em',
                    textTransform: 'uppercase', marginBottom: 6,
                  }}>{item.label}</div>
                  <div style={{ fontSize: 16, fontWeight: 500, color: '#e8e5de' }}>{item.value}</div>
                </div>
              ))}
            </div>

            {card.skills_needed.length > 0 && (
              <div>
                <div style={{
                  fontFamily: "'DM Mono', monospace", fontSize: 8,
                  color: 'rgba(232,229,222,.3)', letterSpacing: '0.09em',
                  textTransform: 'uppercase', marginBottom: 10,
                }}>skills needed</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {card.skills_needed.map(skill => (
                    <span key={skill} style={{
                      fontFamily: "'DM Mono', monospace", fontSize: 10,
                      padding: '4px 10px',
                      background: isP ? PREDICTIVE_COLOR.badge : 'rgba(255,255,255,0.05)',
                      border: `1px solid ${isP ? PREDICTIVE_COLOR.border : 'rgba(255,255,255,0.09)'}`,
                      color: isP ? PREDICTIVE_COLOR.text : 'rgba(232,229,222,.6)',
                    }}>{skill.replace(/_/g, ' ')}</span>
                  ))}
                </div>
              </div>
            )}

            {(card.contact_name || card.contact_detail) && (
              <div style={{
                padding: '14px 16px',
                background: 'rgba(42,157,112,0.06)',
                border: '1px solid rgba(42,157,112,0.15)',
              }}>
                <div style={{
                  fontFamily: "'DM Mono', monospace", fontSize: 8,
                  color: '#2a9d70', letterSpacing: '0.09em',
                  textTransform: 'uppercase', marginBottom: 7,
                }}>contact</div>
                <div style={{ fontSize: 14, color: 'rgba(232,229,222,.75)' }}>
                  {card.contact_name}{card.contact_detail ? ` · ${card.contact_detail}` : ''}
                </div>
              </div>
            )}

            {card.geo_confidence > 0.3 && (
              <a
                href={`https://maps.google.com/?q=${card.geo_lat},${card.geo_lng}`}
                target="_blank" rel="noopener noreferrer"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 8,
                  fontFamily: "'DM Mono', monospace", fontSize: 9,
                  color: '#4a8fa8', letterSpacing: '0.07em', textTransform: 'uppercase',
                  textDecoration: 'none', padding: '10px 16px',
                  border: '1px solid rgba(74,143,168,0.2)', width: 'fit-content',
                }}
              >↗ open in google maps</a>
            )}
          </div>
        )}

        {/* BRIEF TAB */}
        {tab === 'brief' && (
          <div style={{ maxWidth: 640 }}>
            {isP ? (
              <div style={{
                padding: '20px', borderRadius: 6,
                background: PREDICTIVE_COLOR.badge,
                border: `1px solid ${PREDICTIVE_COLOR.border}`,
                fontFamily: "'DM Mono', monospace", fontSize: 11,
                color: PREDICTIVE_COLOR.text, lineHeight: 1.7,
              }}>
                Predictive cards are intelligence signals — not yet confirmed needs.
                Once a real field report arrives for this situation, dispatch a volunteer
                and generate a brief from that confirmed NeedCard instead.
              </div>
            ) : brief ? (
              <>
                <div style={{
                  fontFamily: "'DM Mono', monospace", fontSize: 8,
                  color: '#2a9d70', letterSpacing: '0.09em', textTransform: 'uppercase',
                  marginBottom: 16, display: 'flex', alignItems: 'center', gap: 7,
                }}>
                  <span style={{ width: 5, height: 5, background: '#2a9d70', borderRadius: '50%', display: 'inline-block' }} />
                  volunteer mission brief
                </div>
                <div style={{
                  padding: '20px',
                  background: 'rgba(42,157,112,0.06)',
                  border: '1px solid rgba(42,157,112,0.18)',
                  fontFamily: "'DM Sans', sans-serif",
                  fontSize: 15, lineHeight: 1.8, color: '#e8e5de',
                  whiteSpace: 'pre-wrap',
                }}>{brief}</div>
                <div style={{
                  fontFamily: "'DM Mono', monospace", fontSize: 9,
                  color: 'rgba(232,229,222,.22)', marginTop: 10, letterSpacing: '0.04em',
                }}>
                  {brief.split(' ').length} words · WhatsApp-ready · multilingual
                  {dispatch ? ` · dispatch ${dispatch.dispatch_id.slice(0, 10)}` : ''}
                </div>
              </>
            ) : (
              <EmptyState label="No brief yet" sub='click "dispatch + brief" above' />
            )}
          </div>
        )}

        {/* DISPATCH TAB */}
        {tab === 'dispatch' && (
          <div style={{ maxWidth: 640 }}>
            {dispatch ? (
              <div style={{ display: 'grid', gap: 16 }}>
                <div style={{
                  fontFamily: "'DM Mono', monospace", fontSize: 8,
                  color: '#2a9d70', letterSpacing: '0.09em', textTransform: 'uppercase',
                  display: 'flex', alignItems: 'center', gap: 7,
                }}>
                  <span style={{ width: 5, height: 5, background: '#2a9d70', borderRadius: '50%', display: 'inline-block' }} />
                  dispatch record
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  {[
                    { label: 'Dispatch ID',  value: dispatch.dispatch_id.slice(0, 14) },
                    { label: 'Status',       value: dispatch.status.toUpperCase() },
                    { label: 'Volunteer ID', value: dispatch.volunteer_id.slice(0, 14) },
                    { label: 'Distance',     value: `${dispatch.distance_km.toFixed(1)} km` },
                    { label: 'Match score',  value: `${(dispatch.match_score * 100).toFixed(0)}%` },
                    { label: 'Skill overlap',value: dispatch.skill_overlap.length > 0 ? `${dispatch.skill_overlap.length} matched` : '—' },
                  ].map(item => (
                    <div key={item.label} style={{
                      padding: '12px 14px',
                      background: 'rgba(255,255,255,0.03)',
                      border: '1px solid rgba(255,255,255,0.06)',
                    }}>
                      <div style={{
                        fontFamily: "'DM Mono', monospace", fontSize: 8,
                        color: 'rgba(232,229,222,.3)', letterSpacing: '0.07em',
                        textTransform: 'uppercase', marginBottom: 6,
                      }}>{item.label}</div>
                      <div style={{ fontSize: 14, color: '#e8e5de', wordBreak: 'break-all' }}>{item.value}</div>
                    </div>
                  ))}
                </div>
                {dispatch.skill_overlap.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {dispatch.skill_overlap.map(s => (
                      <span key={s} style={{
                        fontFamily: "'DM Mono', monospace", fontSize: 10,
                        padding: '4px 10px',
                        background: 'rgba(42,157,112,0.1)',
                        border: '1px solid rgba(42,157,112,0.2)',
                        color: '#2a9d70',
                      }}>{s.replace(/_/g, ' ')}</span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <EmptyState label="No dispatch yet" sub='click "dispatch + brief" above' />
            )}
          </div>
        )}
      </div>
    </>
  )
}

function EmptyState({ label, sub }: { label: string; sub: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 220, gap: 10 }}>
      <div style={{ fontFamily: "'Fraunces', Georgia, serif", fontSize: 24, fontWeight: 300, color: 'rgba(232,229,222,.12)' }}>{label}</div>
      <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 10, color: 'rgba(232,229,222,.12)', letterSpacing: '0.06em' }}>{sub}</div>
    </div>
  )
}