import { useState, useCallback } from 'react'
import type { Volunteer } from '../lib/api'
import { listVolunteers } from '../lib/api'

export type VolunteerFilter = 'all' | 'available' | 'busy' | 'offline'

export interface VolunteersState {
  volunteers: Volunteer[]
  isLive: boolean
  loading: boolean
  volAvailable: number
  volBusy: number
  volOffline: number
  filter: VolunteerFilter
  setFilter: (f: VolunteerFilter) => void
  search: string
  setSearch: (s: string) => void
  filtered: Volunteer[]
  load: () => Promise<void>
  setVolunteers: React.Dispatch<React.SetStateAction<Volunteer[]>>
}

export function useVolunteers(): VolunteersState {
  const [volunteers, setVolunteers] = useState<Volunteer[]>([])
  const [isLive, setIsLive]         = useState(false)
  const [loading, setLoading]       = useState(false)
  const [filter, setFilter]         = useState<VolunteerFilter>('all')
  const [search, setSearch]         = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await listVolunteers()
      setVolunteers(res.data.volunteers)
      setIsLive(!res.data.is_seed)
    } catch { /* keep empty */ }
    finally { setLoading(false) }
  }, [])

  const volAvailable = volunteers.filter(v => v.availability === 'available').length
  const volBusy      = volunteers.filter(v => v.availability === 'busy').length
  const volOffline   = volunteers.filter(v => v.availability === 'offline').length

  const filtered = volunteers
    .filter(v => filter === 'all' || v.availability === filter)
    .filter(v => !search ||
      v.name.toLowerCase().includes(search.toLowerCase()) ||
      v.skills.some(s => s.toLowerCase().includes(search.toLowerCase())))

  return {
    volunteers, isLive, loading,
    volAvailable, volBusy, volOffline,
    filter, setFilter, search, setSearch, filtered,
    load, setVolunteers,
  }
}
