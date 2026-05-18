import { useEffect, useRef } from 'react'
import type { NeedCard } from '../lib/api'
import { NEED_COLORS, PREDICTIVE_COLOR, isPredictive, urgencyColor } from '../constants/theme'

interface Props {
  cards: NeedCard[]
  onSelectCard: (card: NeedCard) => void
}

export function MapSection({ cards, onSelectCard }: Props) {
  const mapRef   = useRef<HTMLDivElement>(null)
  const mapReady = useRef(false)

  useEffect(() => {
    if (!mapRef.current || mapReady.current) return
    const key = (import.meta as any).env?.VITE_GOOGLE_MAPS_KEY
    if (!key) return

    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${key}`
    script.onload = () => {
      if (!mapRef.current || mapReady.current) return
      mapReady.current = true
      const g = (window as any).google
      const map = new g.maps.Map(mapRef.current, {
        center: { lat: 22.572, lng: 88.363 }, zoom: 11,
        styles: [
          { featureType: 'all', elementType: 'geometry', stylers: [{ saturation: -90 }, { lightness: -20 }] },
          { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#1a2a3a' }] },
          { featureType: 'poi', stylers: [{ visibility: 'off' }] },
        ],
      })

      cards.filter(c => c.geo_confidence > 0.3 || isPredictive(c)).forEach(card => {
        // Predictive cards: blue marker, slightly smaller
        // Human-filed cards: need-type colour, standard size
        const isP = isPredictive(card)
        const col = isP
          ? PREDICTIVE_COLOR.map
          : (NEED_COLORS[card.need_type]?.bg || '#5a5a52')

        const marker = new g.maps.Marker({
          position: { lat: card.geo_lat, lng: card.geo_lng },
          map,
          icon: {
            path: isP
              ? 'M 0,-8 L 8,8 L -8,8 Z'   // triangle for predictive (visually distinct shape)
              : g.maps.SymbolPath.CIRCLE,
            scale: isP ? 1 : 10,
            fillColor: col,
            fillOpacity: isP ? 0.7 : 0.9,
            strokeColor: '#0a0a08',
            strokeWeight: 2,
          },
        })
        marker.addListener('click', () => onSelectCard(card))
      })
    }
    document.head.appendChild(script)
  }, [cards])

  const geoCards = cards.filter(c => c.geo_confidence > 0.3 || isPredictive(c))
  const hasKey   = !!(import.meta as any).env?.VITE_GOOGLE_MAPS_KEY
  const predictiveCount = cards.filter(isPredictive).length

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

      {/* Header */}
      <div style={{
        padding: '16px 28px',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
        display: 'flex', alignItems: 'center', gap: 16, flexShrink: 0,
        background: '#080806',
      }}>
        <div>
          <div style={{
            fontFamily: "'DM Sans', sans-serif",
            fontSize: 16, fontWeight: 600, color: '#e8e5de',
            letterSpacing: '-0.01em', marginBottom: 2,
          }}>Geographic View</div>
          <div style={{
            fontFamily: "'DM Mono', monospace", fontSize: 9,
            color: 'rgba(232,229,222,.28)', letterSpacing: '0.06em',
          }}>
            {geoCards.length} cards with geo data
            {predictiveCount > 0 && (
              <span style={{ color: PREDICTIVE_COLOR.text, marginLeft: 8 }}>
                · {predictiveCount} predictive
              </span>
            )}
            {' · click marker to open card'}
          </div>
        </div>

        <div style={{ flex: 1 }} />

        {/* Legend */}
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
          {Object.entries(NEED_COLORS).slice(0, 5).map(([type, col]) => (
            <div key={type} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span style={{
                width: 8, height: 8, borderRadius: '50%',
                background: col.bg, display: 'inline-block',
              }} />
              <span style={{
                fontFamily: "'DM Mono', monospace", fontSize: 8,
                color: 'rgba(232,229,222,.35)', letterSpacing: '0.06em', textTransform: 'uppercase',
              }}>{type}</span>
            </div>
          ))}
          {/* Predictive legend entry */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span style={{
              width: 8, height: 8,
              background: PREDICTIVE_COLOR.map,
              display: 'inline-block',
              clipPath: 'polygon(50% 0%, 0% 100%, 100% 100%)',  // triangle
            }} />
            <span style={{
              fontFamily: "'DM Mono', monospace", fontSize: 8,
              color: PREDICTIVE_COLOR.text, letterSpacing: '0.06em', textTransform: 'uppercase',
            }}>◈ predictive</span>
          </div>
        </div>
      </div>

      {/* Map container */}
      <div ref={mapRef} style={{ flex: 1, background: '#161614' }}>
        {!hasKey && (
          <div style={{
            height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
            flexDirection: 'column', gap: 16,
          }}>
            <div style={{
              fontFamily: "'Fraunces', Georgia, serif",
              fontSize: 28, fontWeight: 300, color: 'rgba(232,229,222,.12)',
            }}>No Maps API Key</div>
            <div style={{
              fontFamily: "'DM Mono', monospace", fontSize: 10,
              color: 'rgba(232,229,222,.15)', letterSpacing: '0.06em',
            }}>set VITE_GOOGLE_MAPS_KEY in .env</div>

            {/* Fallback: list geo cards */}
            {geoCards.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
                {geoCards.slice(0, 8).map(c => {
                  const isP = isPredictive(c)
                  return (
                    <div
                      key={c.id}
                      onClick={() => onSelectCard(c)}
                      className="cc-btn"
                      style={{ display: 'flex', gap: 14, alignItems: 'center' }}
                    >
                      <span style={{
                        width: 8, height: 8,
                        borderRadius: isP ? '0' : '50%',
                        background: isP ? PREDICTIVE_COLOR.map : (NEED_COLORS[c.need_type]?.bg || '#5a5a52'),
                        flexShrink: 0,
                        clipPath: isP ? 'polygon(50% 0%, 0% 100%, 100% 100%)' : 'none',
                      }} />
                      <span style={{
                        fontFamily: "'DM Mono', monospace", fontSize: 10,
                        color: isP ? PREDICTIVE_COLOR.text : 'rgba(232,229,222,.35)',
                        letterSpacing: '0.04em',
                      }}>
                        {isP ? '◈ predictive' : `${c.geo_lat.toFixed(3)}, ${c.geo_lng.toFixed(3)}`}
                        {' · '}{c.need_type}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}