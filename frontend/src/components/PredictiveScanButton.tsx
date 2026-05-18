/**
 * PredictiveScanButton.tsx — "Scan for emerging needs" button for Command Centre
 *
 * Sits in the HomeSection header area (below the New Field Report button).
 * Opens a small inline panel to pick a region, then calls POST /api/v1/predictive/run.
 * Shows live status and result summary after the run completes.
 *
 * Predictive cards appear on the map and in the NeedCards feed automatically
 * (they're just NeedCards with source_channel=predictive — existing feed handles them).
 */

import { useState } from 'react'

const API = '/api/v1'

interface RunResult {
  cards_created: number
  cards_skipped: number
  articles_processed: number
  region: string
  errors: string[]
  ran_at: string
}

export function PredictiveScanButton() {
  const [open, setOpen]         = useState(false)
  const [region, setRegion]     = useState('')
  const [running, setRunning]   = useState(false)
  const [result, setResult]     = useState<RunResult | null>(null)
  const [error, setError]       = useState<string | null>(null)

  async function handleRun() {
    if (!region.trim()) return
    setRunning(true)
    setResult(null)
    setError(null)

    try {
      const resp = await fetch(`${API}/predictive/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          region: region.trim(),
          min_confidence: 0.35,
          max_articles: 25,
        }),
      })
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({ detail: resp.statusText }))
        throw new Error(body.detail ?? resp.statusText)
      }
      const data: RunResult = await resp.json()
      setResult(data)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setRunning(false)
    }
  }

  return (
    <div style={{ position: 'relative' }}>
      <button
        onClick={() => { setOpen(o => !o); setResult(null); setError(null) }}
        style={{
          background: 'transparent',
          border: '1px solid rgba(91,141,206,0.3)',
          padding: '12px 24px',
          fontFamily: "'DM Mono', monospace", fontSize: 10,
          letterSpacing: '0.1em', textTransform: 'uppercase',
          color: 'rgba(91,141,206,.7)',
          cursor: 'pointer',
          display: 'flex', alignItems: 'center', gap: 8,
          transition: 'border-color .15s, color .15s',
        }}
        onMouseEnter={e => {
          (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(91,141,206,0.6)'
          ;(e.currentTarget as HTMLButtonElement).style.color = 'rgba(91,141,206,1)'
        }}
        onMouseLeave={e => {
          (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(91,141,206,0.3)'
          ;(e.currentTarget as HTMLButtonElement).style.color = 'rgba(91,141,206,.7)'
        }}
      >
        <span style={{ fontSize: 11 }}>◈</span>
        Scan for emerging needs
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 8px)', left: 0,
          width: 320, zIndex: 100,
          background: '#0f0f0d',
          border: '1px solid rgba(91,141,206,0.25)',
          borderRadius: 6, padding: 16,
          boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
        }}>
          <div style={{
            fontFamily: "'DM Mono', monospace", fontSize: 9,
            color: 'rgba(91,141,206,.5)', letterSpacing: '0.1em',
            textTransform: 'uppercase', marginBottom: 12,
          }}>Predictive scan — powered by Gemma 4</div>

          <div style={{ fontSize: 11, color: 'rgba(232,229,222,.35)', marginBottom: 14, lineHeight: 1.5 }}>
            Scans recent news for this region and generates NeedCards for emerging situations
            before field reports arrive.
          </div>

          {/* Region input */}
          <input
            value={region}
            onChange={e => setRegion(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleRun()}
            placeholder="Region — e.g. Mumbai, Assam, Dharavi"
            disabled={running}
            style={{
              width: '100%', boxSizing: 'border-box',
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 4, padding: '9px 12px',
              fontFamily: "'DM Mono', monospace", fontSize: 11,
              color: '#e8e5de', outline: 'none',
              marginBottom: 10,
            }}
          />

          <button
            onClick={handleRun}
            disabled={running || !region.trim()}
            style={{
              width: '100%',
              background: running ? 'rgba(91,141,206,0.08)' : 'rgba(91,141,206,0.15)',
              border: '1px solid rgba(91,141,206,0.4)',
              borderRadius: 4, padding: '9px 0',
              fontFamily: "'DM Mono', monospace", fontSize: 10,
              letterSpacing: '0.08em', textTransform: 'uppercase',
              color: running ? 'rgba(91,141,206,.4)' : 'rgba(91,141,206,.9)',
              cursor: running || !region.trim() ? 'not-allowed' : 'pointer',
            }}
          >
            {running ? '⟳ scanning news + running Gemma 4…' : 'Run scan'}
          </button>

          {running && (
            <div style={{
              marginTop: 10, fontSize: 10,
              color: 'rgba(232,229,222,.25)', fontFamily: "'DM Mono', monospace",
              lineHeight: 1.6,
            }}>
              Fetching news → synthesising with Gemma 4<br />
              Takes 20–60s on edge hardware
            </div>
          )}

          {error && (
            <div style={{
              marginTop: 10, padding: '8px 10px', borderRadius: 4,
              background: 'rgba(192,57,43,0.1)', border: '1px solid rgba(192,57,43,0.25)',
              fontSize: 11, color: '#e74c3c',
            }}>{error}</div>
          )}

          {result && (
            <div style={{
              marginTop: 12, padding: '10px 12px', borderRadius: 4,
              background: 'rgba(91,141,206,0.06)',
              border: '1px solid rgba(91,141,206,0.2)',
            }}>
              <div style={{
                fontFamily: "'DM Mono', monospace", fontSize: 9,
                color: 'rgba(91,141,206,.5)', letterSpacing: '0.1em',
                textTransform: 'uppercase', marginBottom: 8,
              }}>Scan complete</div>
              <div style={{ display: 'flex', gap: 16 }}>
                <ResultStat label="Cards created" value={result.cards_created} color="#5b8dce" />
                <ResultStat label="Articles read" value={result.articles_processed} />
                <ResultStat label="Skipped" value={result.cards_skipped} color="rgba(232,229,222,.3)" />
              </div>
              {result.cards_created > 0 && (
                <div style={{
                  marginTop: 8, fontSize: 10,
                  color: 'rgba(91,141,206,.6)', fontFamily: "'DM Mono', monospace",
                }}>
                  ◈ {result.cards_created} predictive card{result.cards_created !== 1 ? 's' : ''} added to the feed and map
                </div>
              )}
              {result.errors.length > 0 && (
                <div style={{
                  marginTop: 8, fontSize: 10, color: 'rgba(212,168,71,.5)',
                  fontFamily: "'DM Mono', monospace",
                }}>
                  {result.errors.length} error{result.errors.length !== 1 ? 's' : ''} — check logs
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function ResultStat({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <div>
      <div style={{
        fontFamily: "'Fraunces', Georgia, serif",
        fontSize: 24, fontWeight: 300, lineHeight: 1,
        color: color ?? '#e8e5de', marginBottom: 2,
      }}>{value}</div>
      <div style={{
        fontFamily: "'DM Mono', monospace", fontSize: 8,
        color: 'rgba(232,229,222,.25)', letterSpacing: '0.08em',
        textTransform: 'uppercase',
      }}>{label}</div>
    </div>
  )
}