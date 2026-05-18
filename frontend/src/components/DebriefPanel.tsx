/**
 * DebriefPanel.tsx — Post-crisis intelligence brief UI (Step 5A)
 *
 * Renders inside CommandCentre when section === 'debrief'.
 *
 * Flow:
 *   1. Lists all known events from GET /api/v1/events
 *   2. Commander selects an event
 *   3. Click "Generate Debrief" → POST /api/v1/events/{id}/debrief
 *   4. Brief renders in structured sections with copy button
 *
 * Styling: matches CommandCentre's existing dark theme exactly.
 * No external deps — plain React + fetch.
 */

import { useState, useEffect } from 'react'

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1'

// ── Types ─────────────────────────────────────────────────────────────────────

interface EventSummary {
  event_id: string
  total_cards: number
  open_count: number
  fulfilled_count: number
  earliest_card: string | null
  latest_card: string | null
  has_debrief: boolean
}

interface DebriefData {
  event_id: string
  brief_text: string
  total_cards: number
  fulfilled_count: number
  fulfillment_rate: number
  generation_failed: boolean
  generated_at: string
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtDate(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
  })
}

function fulfillmentColor(rate: number): string {
  if (rate >= 0.8) return '#2a9d70'
  if (rate >= 0.5) return '#d4a847'
  return '#c0392b'
}

// ── Component ─────────────────────────────────────────────────────────────────

export function DebriefPanel() {
  const [events, setEvents]           = useState<EventSummary[]>([])
  const [eventsLoading, setEventsLoading] = useState(true)
  const [selectedEvent, setSelectedEvent] = useState<string | null>(null)
  const [debrief, setDebrief]         = useState<DebriefData | null>(null)
  const [generating, setGenerating]   = useState(false)
  const [error, setError]             = useState<string | null>(null)
  const [copied, setCopied]           = useState(false)

  // Load event list on mount
  useEffect(() => {
    fetch(`${API}/events`)
      .then(r => r.ok ? r.json() : Promise.reject(r.statusText))
      .then((data: EventSummary[]) => setEvents(data))
      .catch(e => setError(`Failed to load events: ${e}`))
      .finally(() => setEventsLoading(false))
  }, [])

  // When event is selected, fetch existing debrief if it has one
  async function selectEvent(eid: string) {
    setSelectedEvent(eid)
    setDebrief(null)
    setError(null)
    const ev = events.find(e => e.event_id === eid)
    if (ev?.has_debrief) {
      try {
        const r = await fetch(`${API}/events/${encodeURIComponent(eid)}/debrief`)
        if (r.ok) setDebrief(await r.json())
      } catch {
        // Fine — they can regenerate
      }
    }
  }

  async function handleGenerate() {
    if (!selectedEvent) return
    setGenerating(true)
    setError(null)
    setDebrief(null)
    try {
      const r = await fetch(`${API}/events/${encodeURIComponent(selectedEvent)}/debrief`, {
        method: 'POST',
      })
      if (!r.ok) {
        const body = await r.json().catch(() => ({ detail: r.statusText }))
        throw new Error(body.detail ?? r.statusText)
      }
      const data: DebriefData = await r.json()
      setDebrief(data)
      // Refresh event list so has_debrief updates
      const updated = await fetch(`${API}/events`).then(r => r.json()).catch(() => events)
      setEvents(updated)
    } catch (e: any) {
      setError(`Generation failed: ${e.message}`)
    } finally {
      setGenerating(false)
    }
  }

  async function handleCopy() {
    if (!debrief) return
    await navigator.clipboard.writeText(debrief.brief_text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const selectedEventData = events.find(e => e.event_id === selectedEvent)

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div style={{
      flex: 1, display: 'flex', overflow: 'hidden',
      fontFamily: "'DM Sans', system-ui, sans-serif",
    }}>

      {/* ── Left panel — event list ─────────────────────────────────────── */}
      <div style={{
        width: 280, flexShrink: 0, borderRight: '1px solid rgba(255,255,255,0.07)',
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
      }}>
        <div style={{
          padding: '14px 16px 10px',
          borderBottom: '1px solid rgba(255,255,255,0.07)',
        }}>
          <div style={{
            fontFamily: "'DM Mono', monospace", fontSize: 9,
            letterSpacing: '0.1em', color: 'rgba(232,229,222,.35)',
            textTransform: 'uppercase', marginBottom: 4,
          }}>Event clusters</div>
          <div style={{ fontSize: 11, color: 'rgba(232,229,222,.4)' }}>
            {eventsLoading ? 'Loading…' : `${events.length} event${events.length !== 1 ? 's' : ''}`}
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto' }}>
          {eventsLoading && (
            <div style={{ padding: 20, color: 'rgba(232,229,222,.3)', fontSize: 12 }}>
              Loading events…
            </div>
          )}

          {!eventsLoading && events.length === 0 && (
            <div style={{ padding: 20 }}>
              <div style={{ fontSize: 12, color: 'rgba(232,229,222,.3)', marginBottom: 8 }}>
                No events found.
              </div>
              <div style={{ fontSize: 11, color: 'rgba(232,229,222,.2)', lineHeight: 1.5 }}>
                Assign NeedCards to an event by setting their event_id field,
                then return here to generate a debrief.
              </div>
            </div>
          )}

          {events.map(ev => (
            <button
              key={ev.event_id}
              onClick={() => selectEvent(ev.event_id)}
              style={{
                width: '100%', textAlign: 'left', border: 'none',
                background: selectedEvent === ev.event_id
                  ? 'rgba(212,168,71,0.07)'
                  : 'transparent',
                borderBottom: '1px solid rgba(255,255,255,0.04)',
                padding: '10px 16px',
                cursor: 'pointer',
                borderLeft: selectedEvent === ev.event_id
                  ? '2px solid #d4a847'
                  : '2px solid transparent',
              }}
            >
              <div style={{
                fontFamily: "'DM Mono', monospace", fontSize: 10,
                color: selectedEvent === ev.event_id ? '#d4a847' : 'rgba(232,229,222,.55)',
                letterSpacing: '0.04em', marginBottom: 4,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>{ev.event_id}</div>
              <div style={{
                display: 'flex', gap: 8, alignItems: 'center',
              }}>
                <span style={{ fontSize: 10, color: 'rgba(232,229,222,.3)' }}>
                  {ev.total_cards} cards
                </span>
                <span style={{
                  fontSize: 10,
                  color: fulfillmentColor(ev.total_cards > 0 ? ev.fulfilled_count / ev.total_cards : 0),
                }}>
                  {ev.total_cards > 0
                    ? `${Math.round(ev.fulfilled_count / ev.total_cards * 100)}% fulfilled`
                    : '—'}
                </span>
                {ev.has_debrief && (
                  <span style={{
                    fontSize: 9, fontFamily: "'DM Mono', monospace",
                    color: '#2a9d70', letterSpacing: '0.06em',
                  }}>✓ DEBRIEF</span>
                )}
              </div>
              <div style={{ fontSize: 10, color: 'rgba(232,229,222,.2)', marginTop: 2 }}>
                {fmtDate(ev.earliest_card)} → {fmtDate(ev.latest_card)}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* ── Right panel — debrief area ──────────────────────────────────── */}
      <div style={{
        flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden',
      }}>

        {/* Debrief header */}
        <div style={{
          padding: '14px 20px 12px',
          borderBottom: '1px solid rgba(255,255,255,0.07)',
          display: 'flex', alignItems: 'center', gap: 12,
        }}>
          <div style={{ flex: 1 }}>
            <div style={{
              fontFamily: "'DM Mono', monospace", fontSize: 9,
              letterSpacing: '0.1em', color: 'rgba(232,229,222,.35)',
              textTransform: 'uppercase',
            }}>
              {selectedEvent ? `Event: ${selectedEvent}` : 'Select an event'}
            </div>
            {selectedEventData && (
              <div style={{
                marginTop: 4, fontSize: 11, color: 'rgba(232,229,222,.35)',
                display: 'flex', gap: 16,
              }}>
                <span>{selectedEventData.total_cards} total NeedCards</span>
                <span style={{ color: '#2a9d70' }}>{selectedEventData.fulfilled_count} fulfilled</span>
                <span style={{ color: '#c0392b' }}>{selectedEventData.open_count} still open</span>
              </div>
            )}
          </div>

          {selectedEvent && (
            <div style={{ display: 'flex', gap: 8 }}>
              {debrief && (
                <button
                  onClick={handleCopy}
                  style={{
                    padding: '6px 14px', border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: 4, background: 'transparent', cursor: 'pointer',
                    fontFamily: "'DM Mono', monospace", fontSize: 9,
                    letterSpacing: '0.08em', textTransform: 'uppercase',
                    color: copied ? '#2a9d70' : 'rgba(232,229,222,.4)',
                  }}
                >{copied ? '✓ COPIED' : 'COPY'}</button>
              )}
              <button
                onClick={handleGenerate}
                disabled={generating}
                style={{
                  padding: '6px 18px', border: 'none', borderRadius: 4,
                  background: generating ? 'rgba(212,168,71,0.15)' : 'rgba(212,168,71,0.9)',
                  cursor: generating ? 'not-allowed' : 'pointer',
                  fontFamily: "'DM Mono', monospace", fontSize: 10,
                  letterSpacing: '0.08em', textTransform: 'uppercase',
                  color: generating ? '#d4a847' : '#0d0d0b',
                  fontWeight: 600,
                }}
              >
                {generating
                  ? '⟳ generating…'
                  : debrief ? 'Regenerate Debrief' : 'Generate Debrief'}
              </button>
            </div>
          )}
        </div>

        {/* Content area */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>

          {/* No selection state */}
          {!selectedEvent && (
            <div style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              justifyContent: 'center', height: '100%', gap: 12,
              color: 'rgba(232,229,222,.2)',
            }}>
              <div style={{ fontSize: 32 }}>📋</div>
              <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 11, letterSpacing: '0.06em' }}>
                SELECT AN EVENT TO GENERATE A DEBRIEF
              </div>
            </div>
          )}

          {/* Error */}
          {error && (
            <div style={{
              padding: '10px 14px', borderRadius: 6,
              background: 'rgba(192,57,43,0.1)', border: '1px solid rgba(192,57,43,0.3)',
              color: '#e74c3c', fontSize: 12, marginBottom: 16,
            }}>{error}</div>
          )}

          {/* Generating state */}
          {generating && (
            <div style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              gap: 12, padding: 40, color: 'rgba(232,229,222,.3)',
            }}>
              <div style={{
                fontFamily: "'DM Mono', monospace", fontSize: 10,
                letterSpacing: '0.1em', color: '#d4a847',
                animation: 'pulse 1.4s ease-in-out infinite',
              }}>⟳ GEMMA 4 SYNTHESIZING {selectedEventData?.total_cards} NEEDCARDS…</div>
              <div style={{ fontSize: 11, color: 'rgba(232,229,222,.2)' }}>
                This takes 15–30 seconds on edge hardware
              </div>
            </div>
          )}

          {/* Debrief result */}
          {debrief && !generating && (
            <div>
              {/* Stats row */}
              <div style={{
                display: 'flex', gap: 16, marginBottom: 20,
                padding: '10px 14px', borderRadius: 6,
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.07)',
              }}>
                <Stat label="Total cards" value={String(debrief.total_cards)} />
                <Stat label="Fulfilled" value={String(debrief.fulfilled_count)} color="#2a9d70" />
                <Stat
                  label="Fulfillment rate"
                  value={`${Math.round(debrief.fulfillment_rate * 100)}%`}
                  color={fulfillmentColor(debrief.fulfillment_rate)}
                />
                <Stat label="Generated" value={fmtDate(debrief.generated_at)} />
                {debrief.generation_failed && (
                  <Stat label="Status" value="FAILED" color="#c0392b" />
                )}
              </div>

              {/* Brief text — render each section */}
              {debrief.generation_failed ? (
                <div style={{
                  padding: '14px 16px', borderRadius: 6,
                  background: 'rgba(192,57,43,0.08)',
                  border: '1px solid rgba(192,57,43,0.25)',
                  fontSize: 12, color: '#e74c3c', lineHeight: 1.7,
                }}>
                  {debrief.brief_text}
                </div>
              ) : (
                <BriefSections text={debrief.brief_text} />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}


// ── Sub-components ────────────────────────────────────────────────────────────

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div>
      <div style={{
        fontFamily: "'DM Mono', monospace", fontSize: 8,
        letterSpacing: '0.1em', color: 'rgba(232,229,222,.3)',
        textTransform: 'uppercase', marginBottom: 2,
      }}>{label}</div>
      <div style={{ fontSize: 14, fontWeight: 500, color: color ?? '#e8e5de' }}>{value}</div>
    </div>
  )
}


const SECTION_LABELS = [
  'EVENT SUMMARY',
  'RESPONSE PERFORMANCE',
  'NEED PATTERN ANALYSIS',
  'GAPS AND SHORTFALLS',
  'PRE-POSITIONING RECOMMENDATIONS',
  'GEMMA 4 SYNTHESIS',
]

const SECTION_COLORS: Record<string, string> = {
  'EVENT SUMMARY': '#d4a847',
  'RESPONSE PERFORMANCE': '#2a9d70',
  'NEED PATTERN ANALYSIS': '#5b8dce',
  'GAPS AND SHORTFALLS': '#c0392b',
  'PRE-POSITIONING RECOMMENDATIONS': '#2a9d70',
  'GEMMA 4 SYNTHESIS': 'rgba(232,229,222,.55)',
}

function BriefSections({ text }: { text: string }) {
  // Parse the structured sections from the brief text
  const sections: { label: string; content: string }[] = []
  let remaining = text.trim()

  for (let i = 0; i < SECTION_LABELS.length; i++) {
    const label = SECTION_LABELS[i]
    const nextLabel = SECTION_LABELS[i + 1]
    const start = remaining.indexOf(label)
    if (start === -1) continue

    const contentStart = start + label.length
    const end = nextLabel ? remaining.indexOf(nextLabel, contentStart) : remaining.length
    const content = remaining.slice(contentStart, end === -1 ? undefined : end).trim()
    sections.push({ label, content })
  }

  // Fallback: if sections couldn't be parsed, render as plain text
  if (sections.length === 0) {
    return (
      <div style={{
        fontSize: 13, color: 'rgba(232,229,222,.75)', lineHeight: 1.7,
        whiteSpace: 'pre-wrap',
      }}>{text}</div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {sections.map(({ label, content }) => (
        <div
          key={label}
          style={{
            padding: '12px 16px', borderRadius: 6,
            background: 'rgba(255,255,255,0.025)',
            border: '1px solid rgba(255,255,255,0.06)',
            borderLeft: `3px solid ${SECTION_COLORS[label] ?? 'rgba(255,255,255,0.15)'}`,
          }}
        >
          <div style={{
            fontFamily: "'DM Mono', monospace", fontSize: 8,
            letterSpacing: '0.12em', textTransform: 'uppercase',
            color: SECTION_COLORS[label] ?? 'rgba(232,229,222,.4)',
            marginBottom: 8,
          }}>{label}</div>
          <div style={{
            fontSize: 13, color: 'rgba(232,229,222,.8)',
            lineHeight: 1.7, whiteSpace: 'pre-wrap',
          }}>{content}</div>
        </div>
      ))}
    </div>
  )
}