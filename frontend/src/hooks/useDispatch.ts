import { useState } from 'react'
import type { NeedCard, QuickDispatchResponse } from '../lib/api'
import { generateBrief, quickDispatch, runDecay } from '../lib/api'

export interface DispatchState {
  briefs: Record<string, string>
  dispatches: Record<string, QuickDispatchResponse>
  briefLoading: string | null
  decayRunning: boolean
  decayResult: string | null
  handleDispatchAndBrief: (card: NeedCard, onDone: () => void) => Promise<void>
  handleRunDecay: (onDone: () => Promise<void>) => Promise<void>
}

export function useDispatch(): DispatchState {
  const [briefs, setBriefs]         = useState<Record<string, string>>({})
  const [dispatches, setDispatches] = useState<Record<string, QuickDispatchResponse>>({})
  const [briefLoading, setBriefLoading] = useState<string | null>(null)
  const [decayRunning, setDecayRunning] = useState(false)
  const [decayResult, setDecayResult]   = useState<string | null>(null)

  const handleDispatchAndBrief = async (card: NeedCard, onDone: () => void) => {
    setBriefLoading(card.id)
    try {
      const dRes = await quickDispatch(card.id)
      setDispatches(prev => ({ ...prev, [card.id]: dRes.data }))
      const bRes = await generateBrief(dRes.data.dispatch_id)
      setBriefs(prev => ({ ...prev, [card.id]: bRes.data.brief_text }))
      onDone()
    } catch (err: any) {
      const detail = err?.response?.data?.detail || err?.message || 'Unknown error'
      setBriefs(prev => ({ ...prev, [card.id]: `[Error: ${detail}]` }))
      onDone()
    } finally {
      setBriefLoading(null)
    }
  }

  const handleRunDecay = async (onDone: () => Promise<void>) => {
    setDecayRunning(true); setDecayResult(null)
    try {
      const res = await runDecay()
      const d = res.data
      setDecayResult(`Decay — ${d.cards_updated} updated, ${d.cards_staled} staled`)
      await onDone()
      setTimeout(() => setDecayResult(null), 8000)
    } catch {
      setDecayResult('Decay endpoint unavailable')
      setTimeout(() => setDecayResult(null), 5000)
    } finally {
      setDecayRunning(false)
    }
  }

  return { briefs, dispatches, briefLoading, decayRunning, decayResult, handleDispatchAndBrief, handleRunDecay }
}
