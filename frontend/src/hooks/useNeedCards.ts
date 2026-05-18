import { useState, useEffect, useCallback } from 'react'
import type { NeedCard } from '../lib/api'
import { listOpenNeedCards } from '../lib/api'
import { SEED_NEEDCARDS } from '../lib/seedData'

export interface NeedCardsState {
  cards: NeedCard[]
  isLive: boolean
  loading: boolean
  openCount: number
  criticalCount: number
  highCount: number
  reviewCount: number
  reload: () => Promise<void>
  setCards: React.Dispatch<React.SetStateAction<NeedCard[]>>
}

export function useNeedCards(): NeedCardsState {
  const [cards, setCards] = useState<NeedCard[]>([])
  const [isLive, setIsLive] = useState(false)
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    try {
      const res = await listOpenNeedCards()
      const live = res.data
      if (live && live.length > 0) {
        setCards(live)
        setIsLive(true)
      } else {
        setCards(SEED_NEEDCARDS)
        setIsLive(false)
      }
    } catch {
      setCards(SEED_NEEDCARDS)
      setIsLive(false)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { reload() }, [reload])
  useEffect(() => {
    const t = setInterval(reload, 30000)
    return () => clearInterval(t)
  }, [reload])

  const openCount     = cards.filter(c => c.status === 'open').length
  const criticalCount = cards.filter(c => c.urgency_score_eff >= 9).length
  const highCount     = cards.filter(c => c.urgency_score_eff >= 7 && c.urgency_score_eff < 9).length
  const reviewCount   = cards.filter(c => c.needs_review).length

  return { cards, isLive, loading, openCount, criticalCount, highCount, reviewCount, reload, setCards }
}
