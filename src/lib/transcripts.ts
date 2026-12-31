// التفريغات المحفوظة على السيرفر: كل مساحة عندها تفريغاتها، بتفضل موجودة لما
// ترجع من أي جهاز. القايمة بترجّع البيانات الخفيفة بس (لينك، مدة، طول النص،
// وقت التشغيل) والنص الكامل بييجي لما تفتح تفريغ بعينه — النص ممكن يبقى كبير.

import { apiCall } from './api'

export interface ReelIdea { title: string; hook: string; angle: string; start: string; end: string }

export interface TranscriptSummary {
  id: string
  /** عنوان الفيديو أو أول سطر مفيد من التفريغ — بيتحفظ وقت الحفظ. */
  title?: string
  url: string
  videoId: string
  duration: number
  chars: number
  failedChunks: number
  createdAt: string
  createdBy: string
  hasSummary: boolean
  /** مصدر العنوان: manual / platform / transcript. */
  titleSrc?: string
  reels: number
}

export interface SavedTranscript extends TranscriptSummary {
  transcript: string
  summary: string
  reelIdeas: ReelIdea[]
}

export const listTranscripts = (token: string, workspaceId: string) =>
  apiCall<{ transcripts?: TranscriptSummary[] }>('/api/transcripts/list', { workspaceId }, { token, timeoutMs: 20000 })

export const getTranscript = (token: string, workspaceId: string, id: string) =>
  apiCall<{ transcript?: SavedTranscript }>('/api/transcripts/get', { workspaceId, id }, { token, timeoutMs: 30000 })

/** عنوان التفريغ: أول سطر مفيد، من غير التوقيت، ومقصوص عند آخر كلمة كاملة. */
export function titleFromTranscript(text: string): string {
  const lines = String(text || '').split('\n').map(line => line.trim()).filter(Boolean)
  for (const line of lines) {
    const clean = line.replace(/^\[?\d{1,2}:\d{2}(?::\d{2})?\]?\s*/, '').replace(/\s+/g, ' ').trim()
    if (clean.length < 12) continue
    if (clean.length <= 70) return clean
    const cut = clean.slice(0, 70)
    return `${cut.replace(/\s+\S*$/, '') || cut}…`
  }
  return ''
}

export const saveTranscript = (token: string, workspaceId: string, input: {
  id?: string
  title?: string
  url: string
  videoId: string
  duration: number
  transcript: string
  summary: string
  reels: ReelIdea[]
  failedChunks: number
}) => apiCall<{ ok?: boolean; id?: string; createdAt?: string }>('/api/transcripts/save', { workspaceId, transcript: input }, { token, timeoutMs: 45000 })

export const setTranscriptTitle = (token: string, workspaceId: string, id: string, title: string) =>
  apiCall<{ ok?: boolean; id?: string; title?: string }>('/api/transcripts/title', { workspaceId, id, title }, { token, timeoutMs: 20000 })

export const deleteTranscript = (token: string, workspaceId: string, id: string) =>
  apiCall<{ ok?: boolean }>('/api/transcripts/delete', { workspaceId, id }, { token, timeoutMs: 20000 })

// نسخة على الجهاز لحد ما السيرفر يستقبل التفريغ: السيرفر ممكن مايكونش متحدّث
// أو الشبكة تقطع بعد آخر مقطع. مش بديل عن الحفظ — بس عشان الشغل ما يضيعش.
const PENDING_KEY = 'siyaq.transcribe.pending.v1'

export interface PendingTranscript {
  url: string
  videoId: string
  duration: number
  transcript: string
  summary: string
  reels: ReelIdea[]
  failedChunks: number
  at: number
}

export function readPending(): PendingTranscript | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as PendingTranscript
    return value && typeof value.transcript === 'string' && value.transcript ? value : null
  } catch { return null }
}

export function writePending(value: PendingTranscript | null) {
  try {
    if (!value) localStorage.removeItem(PENDING_KEY)
    else localStorage.setItem(PENDING_KEY, JSON.stringify(value))
  } catch { /* private mode: nothing to keep */ }
}
