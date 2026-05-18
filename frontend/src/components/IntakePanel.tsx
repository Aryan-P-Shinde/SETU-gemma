import type { NeedCard } from '../lib/api'
import type { IntakeState } from '../hooks/useIntake'

interface Props {
  intake: IntakeState
  onClose: () => void
  onNewCard: (card: NeedCard) => void
  onDup: (mergedId: string) => void
}

export function IntakePanel({ intake, onClose, onNewCard, onDup }: Props) {
  const {
    mode, setMode, reportText, setReportText,
    imageFile, imagePreview, recording, audioBlob, audioSeconds, audioFileName,
    submitting, submitStatus, setSubmitStatus,
    imageInputRef, audioInputRef,
    handleImagePick, clearImage, handleAudioFilePick,
    startRecording, stopRecording, clearVoice, handleSubmit,
  } = intake

  const submit = () => handleSubmit(
    (card) => { onNewCard(card) },
    (mergedId) => { onDup(mergedId) },
  )

  return (
    <div
      className="intake-panel"
      style={{
        position: 'absolute', inset: 0, zIndex: 10,
        background: '#0d0d0b',
        display: 'flex', flexDirection: 'column',
        borderLeft: '1px solid rgba(212,168,71,0.18)',
      }}
    >
      {/* Header */}
      <div style={{
        padding: '18px 24px',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
        display: 'flex', alignItems: 'center', gap: 16, flexShrink: 0,
        background: '#080806',
      }}>
        <span style={{ width: 5, height: 5, background: '#d4a847', borderRadius: '50%', display: 'inline-block' }} />
        <span style={{
          fontFamily: "'DM Sans', sans-serif", fontSize: 15, fontWeight: 600,
          color: '#e8e5de', flex: 1, letterSpacing: '-0.01em',
        }}>New Field Report</span>

        {/* Mode tabs */}
        <div style={{ display: 'flex', gap: 4 }}>
          {(['text', 'image', 'voice'] as const).map(m => (
            <button
              key={m}
              onClick={() => { setMode(m); setSubmitStatus(null) }}
              className="intake-mode-btn"
              style={{
                fontFamily: "'DM Mono', monospace", fontSize: 9,
                letterSpacing: '0.08em', textTransform: 'uppercase',
                padding: '6px 12px', border: 'none',
                background: mode === m ? 'rgba(212,168,71,0.12)' : 'transparent',
                color: mode === m ? '#d4a847' : 'rgba(232,229,222,.3)',
                outline: mode === m ? '1px solid rgba(212,168,71,0.28)' : 'none',
                opacity: mode === m ? 1 : 0.7,
              }}
            >{m === 'text' ? '⌨ text' : m === 'image' ? '◻ image' : '◉ voice'}</button>
          ))}
        </div>

        <button
          onClick={() => { onClose(); setSubmitStatus(null) }}
          style={{
            background: 'transparent', border: 'none', cursor: 'pointer',
            color: 'rgba(232,229,222,.3)', fontSize: 18, lineHeight: 1, padding: '2px 4px',
          }}
        >✕</button>
      </div>

      {/* Body */}
      <div style={{ flex: 1, padding: '32px 36px', display: 'flex', flexDirection: 'column', gap: 22, overflowY: 'auto' }}>

        {/* TEXT */}
        {mode === 'text' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{
              fontFamily: "'DM Mono', monospace", fontSize: 9,
              color: 'rgba(232,229,222,.28)', letterSpacing: '0.09em', textTransform: 'uppercase', marginBottom: 2,
            }}>field report · any language</div>
            <textarea
              value={reportText}
              onChange={e => setReportText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit() }}
              placeholder={'Paste or type a field report — Hindi, Bengali, Marathi, English, Tamil…\n\nExample: मंडल 4 में 200 परिवारों को भोजन की जरूरत है।'}
              autoFocus
              style={{
                width: '100%', border: 'none',
                borderBottom: '1px solid rgba(255,255,255,0.1)',
                background: 'transparent',
                fontFamily: "'DM Sans', sans-serif", fontSize: 15,
                padding: '6px 0', resize: 'none', minHeight: 200,
                color: '#e8e5de', lineHeight: 1.7,
              }}
            />
            <div style={{
              fontFamily: "'DM Mono', monospace", fontSize: 9,
              color: 'rgba(232,229,222,.2)', letterSpacing: '0.05em',
            }}>
              {reportText.length > 0
                ? `${reportText.length} chars · ⌘↵ to submit`
                : 'ⓘ Gemini extracts need_type · urgency · location · skills from raw text'}
            </div>
          </div>
        )}

        {/* IMAGE */}
        {mode === 'image' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{
              fontFamily: "'DM Mono', monospace", fontSize: 9,
              color: 'rgba(232,229,222,.28)', letterSpacing: '0.09em', textTransform: 'uppercase',
            }}>image intake · gemini vision ocr</div>

            {!imagePreview ? (
              <div
                className="intake-drop-zone"
                style={{ padding: '56px 32px', textAlign: 'center', cursor: 'pointer' }}
                onClick={() => imageInputRef.current?.click()}
                onDragOver={e => { e.preventDefault(); e.currentTarget.classList.add('drag-over') }}
                onDragLeave={e => e.currentTarget.classList.remove('drag-over')}
                onDrop={e => {
                  e.preventDefault(); e.currentTarget.classList.remove('drag-over')
                  const f = e.dataTransfer.files[0]
                  if (f) {
                    const r = new FileReader()
                    r.onload = ev => {
                      // delegate to handleImagePick logic inline
                      const input = imageInputRef.current
                      if (input) {
                        const dt = new DataTransfer(); dt.items.add(f)
                        input.files = dt.files
                        input.dispatchEvent(new Event('change', { bubbles: true }))
                      }
                    }
                    r.readAsDataURL(f)
                  }
                }}
              >
                <div style={{ fontSize: 32, marginBottom: 14, opacity: 0.2 }}>◻</div>
                <div style={{
                  fontFamily: "'DM Sans', sans-serif", fontSize: 14,
                  color: 'rgba(232,229,222,.35)', marginBottom: 8,
                }}>Drop image or click to select</div>
                <div style={{
                  fontFamily: "'DM Mono', monospace", fontSize: 9,
                  color: 'rgba(232,229,222,.2)', letterSpacing: '0.05em',
                }}>JPG · PNG · WEBP</div>
              </div>
            ) : (
              <div>
                <img src={imagePreview} alt="preview" style={{ maxHeight: 240, maxWidth: '100%', display: 'block', marginBottom: 14 }} />
                <button onClick={clearImage} className="cc-btn" style={{
                  background: 'transparent', border: '1px solid rgba(255,255,255,0.12)',
                  fontFamily: "'DM Mono', monospace", fontSize: 9,
                  letterSpacing: '0.08em', textTransform: 'uppercase',
                  padding: '7px 14px', color: 'rgba(232,229,222,.45)',
                }}>✕ clear</button>
              </div>
            )}
            <input ref={imageInputRef} type="file" accept="image/*" onChange={handleImagePick} style={{ display: 'none' }} />
          </div>
        )}

        {/* VOICE */}
        {mode === 'voice' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{
              fontFamily: "'DM Mono', monospace", fontSize: 9,
              color: 'rgba(232,229,222,.28)', letterSpacing: '0.09em', textTransform: 'uppercase',
            }}>voice intake · whisper transcription</div>

            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              {!recording && !audioBlob && (
                <button onClick={startRecording} className="cc-btn" style={{
                  background: 'rgba(224,61,37,0.1)', border: '1px solid rgba(224,61,37,0.25)',
                  fontFamily: "'DM Mono', monospace", fontSize: 9,
                  letterSpacing: '0.09em', textTransform: 'uppercase',
                  padding: '10px 20px', color: '#e03d25',
                }}>◉ Start recording</button>
              )}
              {recording && (
                <button onClick={stopRecording} className="cc-btn" style={{
                  background: 'rgba(224,61,37,0.15)', border: '1px solid rgba(224,61,37,0.4)',
                  fontFamily: "'DM Mono', monospace", fontSize: 9,
                  letterSpacing: '0.09em', textTransform: 'uppercase',
                  padding: '10px 20px', color: '#e03d25',
                }}>
                  <span className="rec-pulse" style={{ display: 'inline-block', width: 6, height: 6, background: '#e03d25', borderRadius: '50%', marginRight: 8 }} />
                  {audioSeconds}s · stop
                </button>
              )}
              {audioBlob && !recording && (
                <>
                  <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 9, color: '#2a9d70', letterSpacing: '0.06em' }}>
                    ✓ {audioFileName || `${audioSeconds}s recorded`}
                  </div>
                  <button onClick={clearVoice} className="cc-btn" style={{
                    background: 'transparent', border: '1px solid rgba(255,255,255,0.12)',
                    fontFamily: "'DM Mono', monospace", fontSize: 9,
                    letterSpacing: '0.08em', textTransform: 'uppercase',
                    padding: '7px 14px', color: 'rgba(232,229,222,.4)',
                  }}>✕ clear</button>
                </>
              )}
            </div>

            <div style={{
              fontFamily: "'DM Mono', monospace", fontSize: 9,
              color: 'rgba(232,229,222,.2)', letterSpacing: '0.05em',
            }}>or upload an audio file:</div>
            <input
              ref={audioInputRef} type="file" accept="audio/*"
              onChange={handleAudioFilePick}
              style={{
                fontFamily: "'DM Mono', monospace", fontSize: 9,
                color: 'rgba(232,229,222,.35)', background: 'transparent', border: 'none',
              }}
            />
          </div>
        )}

        {/* Submit row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <button
            onClick={submit}
            disabled={
              submitting ||
              (mode === 'text' && !reportText.trim()) ||
              (mode === 'image' && !imageFile) ||
              (mode === 'voice' && !audioBlob)
            }
            className="cc-btn"
            style={{
              background: 'rgba(212,168,71,0.1)', border: '1px solid rgba(212,168,71,0.3)',
              fontFamily: "'DM Mono', monospace", fontSize: 10,
              letterSpacing: '0.1em', textTransform: 'uppercase',
              padding: '13px 28px', color: '#d4a847',
            }}
          >{submitting ? '⟳ processing…' : '→ submit report'}</button>

          {submitStatus && (
            <div style={{
              fontFamily: "'DM Mono', monospace", fontSize: 9, letterSpacing: '0.05em',
              color: submitStatus.type === 'success' ? '#2a9d70'
                : submitStatus.type === 'dup' ? '#4a8fa8' : '#e03d25',
              animation: 'slideUp .25s ease',
            }}>{submitStatus.msg}</div>
          )}
        </div>
      </div>
    </div>
  )
}
