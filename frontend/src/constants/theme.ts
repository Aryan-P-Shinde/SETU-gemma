// ─── SETU Command Centre — shared theme constants ────────────────────────────

export const NEED_COLORS: Record<string, { bg: string; text: string }> = {
  rescue:    { bg: '#e03d25', text: '#fff' },
  medical:   { bg: '#e03d25', text: '#fff' },
  food:      { bg: '#b97200', text: '#fff' },
  water:     { bg: '#1a6bbf', text: '#fff' },
  shelter:   { bg: '#5b4fd4', text: '#fff' },
  logistics: { bg: '#3a7a5a', text: '#fff' },
  other:     { bg: '#5a5a52', text: '#fff' },
}

export const PREDICTIVE_COLOR = {
  bg:     '#1a2a3f',          // dark blue background
  border: 'rgba(91,141,206,0.35)',
  text:   '#5b8dce',
  badge:  'rgba(91,141,206,0.15)',
  map:    '#5b8dce',          // map marker colour
}

export function isPredictive(card: NeedCard): boolean {
  return (card as any).source_channel === 'predictive'
}

export const urgencyColor = (s: number) =>
  s >= 9 ? '#e03d25' : s >= 7 ? '#d4a847' : s >= 5 ? '#4a8fa8' : '#5a5a52'

export const urgencyLabel = (s: number) =>
  s >= 9 ? 'CRITICAL' : s >= 7 ? 'HIGH' : s >= 5 ? 'MODERATE' : 'LOW'

export const timeAgo = (iso: string) => {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

export const TICKER_LIVE = [
  'Extraction pipeline active — Gemini 1.5 Flash ready',
  'Semantic dedup: text-embedding-004 · cosine sim 0.88',
  'Decay: U(t) = U₀·e^(−0.08t) + 0.5·ln(reports+1)',
  'Hash dedup Layer 1 · Semantic dedup Layer 2 active',
  'Brief generator: WhatsApp-length · multilingual · 60–140w',
  'Channel-agnostic intake — text / voice / image / WhatsApp',
]

// Injected once into the shell — all child components inherit these classes
export const GLOBAL_STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Fraunces:ital,opsz,wght@0,9..144,300;0,9..144,400;0,9..144,500;0,9..144,600;0,9..144,700;1,9..144,300&family=DM+Sans:wght@300;400;500;600;700&display=swap');

  @keyframes pulseDot  { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:.3;transform:scale(.6)} }
  @keyframes tickIn    { from{opacity:0;transform:translateY(4px)} to{opacity:1;transform:translateY(0)} }
  @keyframes slideUp   { from{opacity:0;transform:translateY(12px)} to{opacity:1;transform:translateY(0)} }
  @keyframes shimmer   { 0%{background-position:-400px 0} 100%{background-position:400px 0} }
  @keyframes intakeIn  { from{opacity:0;transform:translateY(-10px) scale(.99)} to{opacity:1;transform:translateY(0) scale(1)} }
  @keyframes homeIn    { from{opacity:0;transform:translateY(20px)} to{opacity:1;transform:translateY(0)} }

  .live-dot { width:6px;height:6px;border-radius:50%;background:#2a9d70;animation:pulseDot 1.4s ease-in-out infinite;flex-shrink:0 }
  .live-dot.amber { background:#d4a847 }
  .live-dot.red   { background:#e03d25 }
  .tick-text { animation:tickIn .3s ease forwards }

  .cc-card-row { transition:background .1s;cursor:pointer }
  .cc-card-row:hover { background:rgba(255,255,255,.04) !important }

  .cc-btn { transition:all .15s;cursor:pointer }
  .cc-btn:hover:not(:disabled) { filter:brightness(1.18) }
  .cc-btn:active:not(:disabled) { transform:scale(.98) }
  .cc-btn:disabled { opacity:.32;cursor:not-allowed }

  .cc-nav-item { transition:color .12s,background .12s;cursor:pointer;position:relative }
  .cc-nav-item::after { content:'';position:absolute;bottom:0;left:0;right:0;height:2px;background:transparent;transition:background .12s }
  .cc-nav-item.active::after { background:#d4a847 }

  .skeleton {
    background:linear-gradient(90deg,rgba(255,255,255,.035) 25%,rgba(255,255,255,.07) 50%,rgba(255,255,255,.035) 75%);
    background-size:400px 100%;animation:shimmer 1.5s ease infinite;border-radius:2px
  }

  .intake-panel { animation:intakeIn .2s ease forwards }
  .stat-block   { animation:homeIn .5s ease both }

  .intake-mode-btn { transition:all .12s;cursor:pointer }
  .intake-mode-btn:hover { opacity:1 !important }
  .intake-drop-zone { border:1.5px dashed rgba(212,168,71,.2);transition:border-color .15s,background .15s }
  .intake-drop-zone:hover,.intake-drop-zone.drag-over { border-color:rgba(212,168,71,.55);background:rgba(212,168,71,.03) }
  .rec-pulse { animation:pulseDot .7s ease-in-out infinite }

  .panel-tab { transition:color .12s,border-color .12s;cursor:pointer }
  .vol-row { transition:background .1s;cursor:pointer }
  .vol-row:hover { background:rgba(255,255,255,.04) !important }

  ::-webkit-scrollbar { width:3px }
  ::-webkit-scrollbar-track { background:transparent }
  ::-webkit-scrollbar-thumb { background:rgba(255,255,255,.1);border-radius:2px }
  textarea,input { caret-color:#d4a847 }
  textarea:focus,input:focus { outline:none }
  textarea::placeholder,input::placeholder { color:rgba(232,229,222,.22) }
`
