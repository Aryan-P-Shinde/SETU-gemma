import { useState, useRef } from 'react'
import type { NeedCard, IntakeResult } from '../lib/api'
import { submitText, submitImage, submitVoice } from '../lib/api'

export type IntakeMode = 'text' | 'image' | 'voice'

export interface IntakeState {
  mode: IntakeMode
  setMode: (m: IntakeMode) => void
  reportText: string
  setReportText: (s: string) => void
  imageFile: File | null
  imagePreview: string | null
  recording: boolean
  audioBlob: Blob | null
  audioSeconds: number
  audioFileName: string | null
  submitting: boolean
  submitStatus: { type: 'success' | 'error' | 'dup'; msg: string } | null
  setSubmitStatus: (s: IntakeState['submitStatus']) => void
  imageInputRef: React.RefObject<HTMLInputElement>
  audioInputRef: React.RefObject<HTMLInputElement>
  handleImagePick: (e: React.ChangeEvent<HTMLInputElement>) => void
  clearImage: () => void
  handleAudioFilePick: (e: React.ChangeEvent<HTMLInputElement>) => void
  startRecording: () => Promise<void>
  stopRecording: () => void
  clearVoice: () => void
  handleSubmit: (onResult: (card: NeedCard) => void, onDup: (mergedId: string) => void) => Promise<void>
}

export function useIntake(): IntakeState {
  const [mode, setMode]             = useState<IntakeMode>('text')
  const [reportText, setReportText] = useState('')
  const [imageFile, setImageFile]   = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [recording, setRecording]   = useState(false)
  const [audioBlob, setAudioBlob]   = useState<Blob | null>(null)
  const [audioSeconds, setAudioSeconds] = useState(0)
  const [audioFileName, setAudioFileName] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitStatus, setSubmitStatus] = useState<IntakeState['submitStatus']>(null)

  const imageInputRef = useRef<HTMLInputElement>(null)
  const audioInputRef = useRef<HTMLInputElement>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef   = useRef<Blob[]>([])
  const audioTimerRef    = useRef<ReturnType<typeof setInterval> | null>(null)

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return
    setImageFile(f)
    const r = new FileReader()
    r.onload = ev => setImagePreview(ev.target?.result as string)
    r.readAsDataURL(f)
  }

  const clearImage = () => {
    setImageFile(null); setImagePreview(null)
    if (imageInputRef.current) imageInputRef.current.value = ''
  }

  const handleAudioFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return
    setAudioFileName(f.name); setAudioSeconds(0); setAudioBlob(f)
  }

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mr = new MediaRecorder(stream, { mimeType: 'audio/webm' })
      audioChunksRef.current = []
      mr.ondataavailable = e => { if (e.data.size > 0) audioChunksRef.current.push(e.data) }
      mr.onstop = () => {
        setAudioBlob(new Blob(audioChunksRef.current, { type: 'audio/webm' }))
        stream.getTracks().forEach(t => t.stop())
      }
      mr.start(200)
      mediaRecorderRef.current = mr
      setRecording(true); setAudioSeconds(0)
      audioTimerRef.current = setInterval(() => setAudioSeconds(s => s + 1), 1000)
    } catch {
      setSubmitStatus({ type: 'error', msg: 'Microphone access denied' })
    }
  }

  const stopRecording = () => {
    mediaRecorderRef.current?.stop()
    if (audioTimerRef.current) clearInterval(audioTimerRef.current)
    setRecording(false)
  }

  const clearVoice = () => {
    setAudioBlob(null); setAudioSeconds(0); setAudioFileName(null); setRecording(false)
    if (audioTimerRef.current) clearInterval(audioTimerRef.current)
    mediaRecorderRef.current?.stop()
    if (audioInputRef.current) audioInputRef.current.value = ''
  }

  const handleSubmit = async (
    onResult: (card: NeedCard) => void,
    onDup: (mergedId: string) => void,
  ) => {
    if (submitting) return
    if (mode === 'text' && !reportText.trim()) return
    if (mode === 'image' && !imageFile) return
    if (mode === 'voice' && !audioBlob) return

    setSubmitting(true); setSubmitStatus(null)

    const processResult = (result: IntakeResult, rawDesc?: string) => {
      if (result.is_duplicate) {
        setSubmitStatus({ type: 'dup', msg: `Duplicate — merged into ${result.merged_into?.slice(0, 8)}` })
        onDup(result.merged_into ?? '')
      } else {
        const prov: NeedCard = {
          id: result.needcard_id, need_type: result.need_type,
          description_clean: rawDesc?.slice(0, 160) ?? `[${mode} intake] processing…`,
          urgency_score_base: result.urgency_score, urgency_score_eff: result.urgency_score,
          urgency_reasoning: '', affected_count: null, skills_needed: [],
          geo_lat: 0, geo_lng: 0, geo_confidence: -1, location_text_raw: '',
          contact_name: null, contact_detail: null, report_count: 1, status: 'open',
          needs_review: result.needs_review, extraction_failed: result.extraction_failed,
          created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
        }
        setSubmitStatus({ type: 'success', msg: `NeedCard ${result.needcard_id.slice(0, 8)} · urgency ${result.urgency_score.toFixed(1)}` })
        onResult(prov)
      }
    }

    try {
      if (mode === 'text') {
        const r = await submitText(reportText); processResult(r.data, reportText); setReportText('')
      } else if (mode === 'image' && imageFile) {
        const r = await submitImage(imageFile); processResult(r.data); clearImage()
      } else if (mode === 'voice' && audioBlob) {
        const r = await submitVoice(audioBlob); processResult(r.data); clearVoice()
      }
    } catch {
      setSubmitStatus({ type: 'error', msg: 'Failed — backend unreachable.' })
    } finally {
      setSubmitting(false)
    }
  }

  return {
    mode, setMode, reportText, setReportText,
    imageFile, imagePreview, recording, audioBlob, audioSeconds, audioFileName,
    submitting, submitStatus, setSubmitStatus,
    imageInputRef, audioInputRef,
    handleImagePick, clearImage, handleAudioFilePick,
    startRecording, stopRecording, clearVoice, handleSubmit,
  }
}
