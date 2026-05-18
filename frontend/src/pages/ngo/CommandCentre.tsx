/**
 * CommandCentre.tsx — SETU NGO Command Centre
 *
 * Sections:
 *   home        — operational overview
 *   needcards   — card feed + dispatch
 *   volunteers  — roster + availability
 *   map         — geo view
 *   debrief     — post-crisis intelligence brief (Step 5A — NEW)
 */

import { useState, useEffect } from 'react'
import type { NeedCard } from '../../lib/api'

import { useNeedCards } from '../../hooks/useNeedCards'
import { useVolunteers } from '../../hooks/useVolunteers'
import { useDispatch } from '../../hooks/useDispatch'

import { HomeSection }       from '../../sections/HomeSection'
import { NeedCardsSection }  from '../../sections/NeedCardsSection'
import { VolunteersSection } from '../../sections/VolunteersSection'
import { MapSection }        from '../../sections/MapSection'
import { DebriefPanel }      from '../../components/DebriefPanel'

import { GLOBAL_STYLES, TICKER_LIVE } from '../../constants/theme'

// ─── Types ────────────────────────────────────────────────────────────────────

type Section = 'home' | 'needcards' | 'volunteers' | 'map' | 'debrief'

// ═══════════════════════════════════════════════════════════════════════════════
// SHELL
// ═══════════════════════════════════════════════════════════════════════════════

export function CommandCentre({ onBack }: { onBack?: () => void }) {

  const nc       = useNeedCards()
  const vol      = useVolunteers()
  const dispatch = useDispatch()

  const [section, setSection]         = useState<Section>('home')
  const [pendingCard, setPendingCard] = useState<NeedCard | null>(null)
  const [openIntake, setOpenIntake]   = useState(false)
  const [tickerIdx, setTickerIdx]     = useState(0)

  useEffect(() => {
    const t = setInterval(() => setTickerIdx(i => (i + 1) % TICKER_LIVE.length), 4200)
    return () => clearInterval(t)
  }, [])

  // Nav helpers — allow sections to push navigation
  const goToNeedCards = (card?: NeedCard) => {
    setPendingCard(card ?? null)
    setSection('needcards')
  }

  const goToNeedCardsWithIntake = () => {
    setOpenIntake(true)
    setSection('needcards')
  }

  // Nav config
  const navItems: { id: Section; label: string; sub?: string }[] = [
    { id: 'home',       label: 'Overview' },
    { id: 'needcards',  label: 'NeedCards',  sub: nc.loading ? undefined : `${nc.openCount}` },
    { id: 'volunteers', label: 'Volunteers', sub: vol.volunteers.length > 0 ? `${vol.volAvailable} avail` : undefined },
    { id: 'map',        label: 'Map' },
    { id: 'debrief',    label: 'Debrief' },
  ]

  return (
    <div style={{
      height: '100vh', display: 'flex', flexDirection: 'column',
      background: '#0d0d0b', color: '#e8e5de',
      fontFamily: "'DM Sans', system-ui, sans-serif",
    }}>
      <style>{GLOBAL_STYLES}</style>

      {/* ── TOPBAR ─────────────────────────────────────────────────────────── */}
      <header style={{
        height: 56, flexShrink: 0,
        background: '#080806',
        borderBottom: '1px solid rgba(255,255,255,0.07)',
        display: 'flex', alignItems: 'stretch',
      }}>

        {/* Wordmark */}
        <div style={{
          padding: '0 24px',
          borderRight: '1px solid rgba(255,255,255,0.07)',
          display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0,
        }}>
          <span style={{
            fontFamily: "'Fraunces', Georgia, serif",
            fontSize: 20, fontWeight: 700, letterSpacing: '-0.03em', color: '#e8e5de',
          }}>SETU</span>
          <span style={{
            fontFamily: "'DM Mono', monospace", fontSize: 9,
            color: nc.isLive ? '#2a9d70' : '#d4a847',
            background: nc.isLive ? 'rgba(42,157,112,0.1)' : 'rgba(212,168,71,0.1)',
            padding: '2px 8px', letterSpacing: '0.1em',
          }}>{nc.isLive ? 'LIVE' : 'SEED'}</span>
        </div>

        {/* Section nav */}
        <nav style={{ display: 'flex', alignItems: 'stretch' }}>
          {navItems.map(({ id, label, sub }) => (
            <button
              key={id}
              onClick={() => {
                setPendingCard(null)
                setOpenIntake(false)
                setSection(id)
              }}
              className={`cc-nav-item${section === id ? ' active' : ''}`}
              style={{
                padding: '0 22px',
                border: 'none',
                borderRight: '1px solid rgba(255,255,255,0.05)',
                background: 'transparent',
                display: 'flex', alignItems: 'center', gap: 9,
              }}
            >
              <span style={{
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 13, fontWeight: section === id ? 600 : 400,
                letterSpacing: '-0.01em',
                color: section === id ? '#e8e5de' : 'rgba(232,229,222,.38)',
                transition: 'color .12s',
              }}>{label}</span>
              {sub && (
                <span style={{
                  fontFamily: "'DM Mono', monospace", fontSize: 9,
                  color: section === id ? '#d4a847' : 'rgba(212,168,71,.4)',
                  letterSpacing: '0.06em',
                }}>{sub}</span>
              )}
              {/* Amber dot on Debrief tab when not active — subtle signal */}
              {id === 'debrief' && section !== 'debrief' && (
                <span style={{
                  width: 4, height: 4, borderRadius: '50%',
                  background: 'rgba(212,168,71,0.5)',
                  flexShrink: 0,
                }} />
              )}
            </button>
          ))}
        </nav>

        {/* Ticker */}
        <div style={{
          flex: 1, display: 'flex', alignItems: 'center', gap: 9,
          padding: '0 20px', overflow: 'hidden',
          borderLeft: '1px solid rgba(255,255,255,0.07)', minWidth: 0,
        }}>
          <span className="live-dot" style={{ width: 5, height: 5 }} />
          <span
            key={dispatch.decayResult || tickerIdx}
            className="tick-text"
            style={{
              fontFamily: "'DM Mono', monospace", fontSize: 9,
              color: 'rgba(232,229,222,.25)', letterSpacing: '0.04em',
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
            }}
          >{dispatch.decayResult || TICKER_LIVE[tickerIdx]}</span>
        </div>

        {/* Decay · back · sign out */}
        <div style={{ display: 'flex', alignItems: 'stretch', borderLeft: '1px solid rgba(255,255,255,0.07)' }}>
          <button
            onClick={() => dispatch.handleRunDecay(nc.reload)}
            disabled={dispatch.decayRunning}
            className="cc-btn"
            style={{
              padding: '0 18px', border: 'none', background: 'transparent',
              fontFamily: "'DM Mono', monospace", fontSize: 9,
              letterSpacing: '0.08em', textTransform: 'uppercase',
              color: dispatch.decayRunning ? '#d4a847' : 'rgba(232,229,222,.22)',
              borderRight: '1px solid rgba(255,255,255,0.07)',
            }}
          >{dispatch.decayRunning ? '⟳ running…' : '⟳ decay'}</button>

          <button
            onClick={onBack}
            className="cc-btn"
            style={{
              padding: '0 18px', border: 'none', background: 'transparent',
              fontFamily: "'DM Mono', monospace", fontSize: 9,
              letterSpacing: '0.08em', textTransform: 'uppercase',
              color: 'rgba(232,229,222,.28)',
              borderRight: '1px solid rgba(255,255,255,0.07)',
            }}
          >← landing</button>

          <button
            onClick={onBack}
            className="cc-btn"
            style={{
              padding: '0 18px', border: 'none', background: 'transparent',
              fontFamily: "'DM Mono', monospace", fontSize: 9,
              letterSpacing: '0.08em', textTransform: 'uppercase',
              color: 'rgba(232,229,222,.18)',
            }}
          >sign out</button>
        </div>
      </header>

      {/* ── BODY — section router ────────────────────────────────────────── */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

        {section === 'home' && (
          <HomeSection
            nc={nc}
            vol={vol}
            onGoToNeedCards={goToNeedCards}
            onGoToVolunteers={() => setSection('volunteers')}
            onGoToMap={() => setSection('map')}
            onOpenIntake={goToNeedCardsWithIntake}
            onGoToDebrief={() => setSection('debrief')}
          />
        )}

        {section === 'needcards' && (
          <NeedCardsSection
            nc={nc}
            dispatch={dispatch}
            initialCard={pendingCard}
            openIntakeOnMount={openIntake}
          />
        )}

        {section === 'volunteers' && (
          <VolunteersSection vol={vol} />
        )}

        {section === 'map' && (
          <MapSection
            cards={nc.cards}
            onSelectCard={(card) => goToNeedCards(card)}
          />
        )}

        {section === 'debrief' && (
          <DebriefPanel />
        )}
      </div>
    </div>
  )
}