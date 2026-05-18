import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1',
  timeout: 30000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('setu_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// ── Shared types ───────────────────────────────────────────────────────────────

export interface IntakeResult {
  needcard_id: string
  is_duplicate: boolean
  merged_into: string | null
  extraction_failed: boolean
  needs_review: boolean
  urgency_score: number
  need_type: string
}

export interface NeedCard {
  id: string
  need_type: string
  description_clean: string
  urgency_score_base: number
  urgency_score_eff: number
  urgency_reasoning: string
  affected_count: number | null
  skills_needed: string[]
  geo_lat: number
  geo_lng: number
  geo_confidence: number
  location_text_raw: string
  contact_name: string | null
  contact_detail: string | null
  report_count: number
  status: string
  needs_review: boolean
  extraction_failed: boolean
  created_at: string
  updated_at: string
}

export interface BriefResponse {
  dispatch_id: string
  brief_text: string
  brief_status: string
  map_link: string | null
  created_at: string
  language: string
  word_count: number
  generation_failed: boolean
}

// Mirrors backend DispatchRecord model
export interface DispatchRecord {
  id: string
  needcard_id: string
  volunteer_id: string
  match_score: number
  distance_km: number
  skill_overlap: string[]
  brief_text: string
  brief_status: string
  brief_edit_history: object[]
  status: 'pending' | 'accepted' | 'en_route' | 'completed' | 'cancelled'
  dispatched_at: string
  accepted_at: string | null
  completed_at: string | null
  cancelled_at: string | null
  cancellation_reason: string | null
}

// Mirrors backend Volunteer model
export interface Volunteer {
  id: string
  name: string
  phone: string
  language_pref: string
  skills: string[]
  current_lat: number
  current_lng: number
  availability: 'available' | 'busy' | 'offline'
  max_radius_km: number
  total_hours: number
  completed_missions: number
  current_dispatch_id: string | null
  fcm_token: string | null
  geohash_4: string
  geohash_5: string
  created_at: string
  updated_at: string
}

// ── NGO dashboard API calls ────────────────────────────────────────────────────

export const submitText = (text: string, submitter_id?: string) =>
  api.post<IntakeResult>('/intake/text', { text, submitter_id })

export const submitImage = (file: File, submitter_id?: string) => {
  const form = new FormData()
  form.append('file', file)
  if (submitter_id) form.append('submitter_id', submitter_id)
  return api.post<IntakeResult>('/intake/image', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  })
}

export const submitVoice = (blob: Blob, submitter_id?: string) => {
  const form = new FormData()
  form.append('file', blob, 'recording.webm')
  if (submitter_id) form.append('submitter_id', submitter_id)
  return api.post<IntakeResult>('/intake/voice', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  })
}

export const getNeedCard = (id: string) =>
  api.get<NeedCard>(`/needcards/${id}`)

export const listOpenNeedCards = () =>
  api.get<NeedCard[]>('/needcards?status=open&limit=50')

export const generateBrief = (dispatch_id: string) =>
  api.post<BriefResponse>(`/brief/${dispatch_id}`)

export const getBrief = (dispatch_id: string) =>
  api.get<BriefResponse>(`/brief/${dispatch_id}`)

// ── Volunteer app API calls ────────────────────────────────────────────────────

export const getDispatch = (dispatch_id: string) =>
  api.get<DispatchRecord>(`/dispatch/${dispatch_id}`)

export const acceptDispatch = (dispatch_id: string) =>
  api.post<DispatchRecord>(`/dispatch/${dispatch_id}/accept`)

export const enRouteDispatch = (dispatch_id: string) =>
  api.post<DispatchRecord>(`/dispatch/${dispatch_id}/en_route`)

export const completeDispatch = (dispatch_id: string) =>
  api.post<DispatchRecord>(`/dispatch/${dispatch_id}/complete`)

export const cancelDispatch = (dispatch_id: string, reason?: string) =>
  api.post<DispatchRecord>(`/dispatch/${dispatch_id}/cancel`, { reason })

export const getVolunteer = (volunteer_id: string) =>
  api.get<Volunteer>(`/volunteers/${volunteer_id}`)

export const getVolunteerHistory = (volunteer_id: string) =>
  api.get<DispatchRecord[]>(`/volunteers/${volunteer_id}/history`)

export interface VolunteerListResponse {
  volunteers: Volunteer[]
  total: number
  is_seed: boolean
}

export const listVolunteers = (limit = 100) =>
  api.get<VolunteerListResponse>(`/volunteers?limit=${limit}`)

export interface VolunteerCreate {
  name: string
  phone: string
  language_pref: string
  skills: string[]
  current_lat: number
  current_lng: number
  max_radius_km: number
}

export const createVolunteer = (body: VolunteerCreate) =>
  api.post<Volunteer>('/volunteers', body)

export const updateVolunteer = (volunteer_id: string, body: Partial<{ availability: string; skills: string[]; current_lat: number; current_lng: number; max_radius_km: number; language_pref: string }>) =>
  api.patch<Volunteer>(`/volunteers/${volunteer_id}`, body)

// ── New endpoints (Phase 2) ────────────────────────────────────────────────

export interface QuickDispatchResponse {
  dispatch_id: string
  needcard_id: string
  volunteer_id: string
  distance_km: number
  skill_overlap: string[]
  match_score: number
  status: string
}

export const quickDispatch = (needcard_id: string, volunteer_id?: string) =>
  api.post<QuickDispatchResponse>('/dispatch/quick', { needcard_id, volunteer_id })

export interface DecayRunResponse {
  cards_processed: number
  cards_updated: number
  cards_staled: number
  run_at: string
}

export const runDecay = () =>
  api.post<DecayRunResponse>('/admin/run-decay')

// ── Step 5A — Events + Debrief API calls ──────────────────────────────────────
// Append these to the bottom of api.ts (above the default export)

export interface EventSummary {
  event_id: string
  total_cards: number
  open_count: number
  fulfilled_count: number
  earliest_card: string | null
  latest_card: string | null
  has_debrief: boolean
}

export interface DebriefResponse {
  event_id: string
  brief_text: string
  total_cards: number
  fulfilled_count: number
  fulfillment_rate: number
  generation_failed: boolean
  prompt_version: string
  generated_at: string
}

// List all known event clusters
export const listEvents = () =>
  api.get<EventSummary[]>('/events')

// Generate (or regenerate) a post-crisis intelligence brief
export const generateDebrief = (event_id: string) =>
  api.post<DebriefResponse>(`/events/${encodeURIComponent(event_id)}/debrief`)

// Fetch the last stored debrief for an event
export const getDebrief = (event_id: string) =>
  api.get<DebriefResponse>(`/events/${encodeURIComponent(event_id)}/debrief`)

// List all NeedCards in an event cluster
export const getEventCards = (event_id: string) =>
  api.get(`/events/${encodeURIComponent(event_id)}/cards`)

// Assign a NeedCard to an event cluster (PATCH needcard)
// Note: backend must expose PATCH /needcards/{id} or use a direct Firestore write
export const assignEventId = (needcard_id: string, event_id: string) =>
  api.patch(`/needcards/${needcard_id}`, { event_id })

export default api

// ── Auth / registration calls ──────────────────────────────────────────────

export interface MeResponse {
  uid: string
  email: string
  display_name: string
  role: string
  org_id: string | null
  is_active: boolean
}

export interface NGORegisterPayload {
  uid: string
  email: string
  display_name: string
  org_name: string
  contact_phone: string
  address: string
  city: string
  state: string
  registration_number: string
  focus_areas: string[]
}

export interface NGORegisterResponse {
  user_uid: string
  role: string
  org_id: string
  org_status: string
}

export const registerNGO = (body: NGORegisterPayload) =>
  api.post<NGORegisterResponse>('/auth/register/ngo', body)

export const registerVolunteerUser = (body: { uid: string; email: string; display_name: string }) =>
  api.post('/auth/register/volunteer', body)

export const getMe = () =>
  api.get<MeResponse>('/auth/me')

export const getMyOrg = () =>
  api.get('/auth/me/org')

export const listPendingOrgs = () =>
  api.get('/admin/orgs?status_filter=pending')

export const approveOrg = (org_id: string) =>
  api.post(`/admin/orgs/${org_id}/approve`, {})

export const rejectOrg = (org_id: string) =>
  api.post(`/admin/orgs/${org_id}/reject`, {})
