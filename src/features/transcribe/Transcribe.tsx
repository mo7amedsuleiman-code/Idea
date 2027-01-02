import { t, tf, num, useLang , tn } from '../../i18n'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FileVideo, Pencil, Trash2 } from 'lucide-react'
import { useSession } from '../../lib/session'
import { useBrandData } from '../brand/store'
import { apiCall } from '../../lib/api'
import { fillRequestFromSentence } from '../content/agent'
import {
  AUDIO_MAX_SECONDS, AudioFileError, audioErrorText, bytesToBase64, decodeAudio, FILE_MAX_BYTES, isProbablyMedia, piecesFor, wavFor,
} from './audio'
import { Modal } from '../brand/parts'
import {
  deleteTranscript, getTranscript, listTranscripts, readPending, saveTranscript, setTranscriptTitle, titleFromTranscript, writePending,
  type ReelIdea, type TranscriptSummary,
} from '../../lib/transcripts'
import { arabicDigits } from '../../data/brand'
import { generateIdeas, generateShape, minutesLabel, parseCarousel, parsePosts, reelTargetFor, REEL_TARGET_CHOICES, shapeById, shapeText, SHAPES, type DerivedOutput, type Idea, type ShapeId } from './derive'
import { downloadShapeDocx } from './docx'
import { parseScript } from '../content/script-docx'
import { downloadIdeasDocx } from './ideas-docx'
import { ShapeView } from './ShapeView'
import { aspectFor, composeImage, downloadImage, generateImage, imageTextFor, slideCount, type Aspect } from './image'
import { imageStyleFor, marketLookFor, referencesLine } from './market-look'
import { compressForLibrary, saveImage } from '../../lib/images'
import { detectDialect, dialectOptions, resolveDialect, sourceNote, type DialectChoice } from './dialect'
import { dialectName } from '../../data/brand'
import './transcribe.css'

// تفريغ فيديو YouTube: لينك واحد، والنص الكامل والملخص وأفكار الـReels.
// التقسيم في المتصفح مش في الـWorker: كل مقطع ١٥ دقيقة بيتنادى لوحده، فمفيش
// طلب واحد بيفضل مفتوح دقايق. الطول بنقراه من مشغّل YouTube نفسه، من غير أي
// مفتاح API ومن غير ما نطلب من المستخدم يكتبه.

const CHUNK_SECONDS = 900
const PACE_MS = 60_000
const MAX_SECONDS = 3 * 60 * 60

type ChunkState = { index: number; start: number; end: number; state: 'wait' | 'run' | 'ok' | 'failed'; chars: number; error?: string }
type Reel = { title: string; hook: string; angle: string; start: string; end: string; seconds?: number }
type Result = { transcript: string; summary: string; reels: Reel[]; chunks: ChunkState[]; duration: number }

const clock = (total: number) => {
  const m = Math.floor(total / 60)
  const s = Math.round(total % 60)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

// نفس إزاحة التوقيت اللي في الـWorker: كل مقطع بيبدأ من [00:00] محليًا،
// فبنحوّله لوقت الفيديو الحقيقي قبل الدمج.
const shift = (text: string, offset: number) => {
  if (!offset) return text.trim()
  return text.split('\n').map(line => {
    const hit = line.match(/^\s*\[(\d{1,2}):(\d{2})(?::(\d{2}))?\]\s*/)
    if (!hit) return line.trim()
    const secs = (hit[3] ? Number(hit[1]) * 3600 + Number(hit[2]) * 60 + Number(hit[3]) : Number(hit[1]) * 60 + Number(hit[2])) + offset
    return `[${clock(secs)}] ${line.slice(hit[0].length).trim()}`
  }).filter(Boolean).join('\n')
}

const videoIdOf = (raw: string): string | null => {
  const s = raw.trim()
  const m = s.match(/^https?:\/\/(?:www\.|m\.)?youtube\.com\/watch\?(?:[^\s]*&)?v=([A-Za-z0-9_-]{6,20})/)
    || s.match(/^https?:\/\/youtu\.be\/([A-Za-z0-9_-]{6,20})/)
    || s.match(/^https?:\/\/(?:www\.|m\.)?youtube\.com\/(?:shorts|live|embed)\/([A-Za-z0-9_-]{6,20})/)
  return m ? m[1] : null
}

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

// الملخص وأفكار الريلز: نداء واحد بيرجّع الاتنين من نص التفريغ. النص الطويل
// بيتقسم نصين وبيتدمج — نفس فكرة تقسيم التفريغ، عشان نداء واحد على ٣٣ ألف حرف
// بيبقى هشّ. والعطلة اللحظية من المزوّد بتتعاد مرة لوحدها قبل ما تتحوّل لخطأ.
const TRANSIENT = /UNAVAILABLE|high demand|overload|overloaded|503|timeout|aborted|مشغول|تعذّر الوصول|تأخر/i
const SPLIT_AT = 20_000
const RETRY_WAIT_MS = 4_000

async function askCoreOnce(text: string, token: string | null | undefined) {
  const res = await apiCall<{ summary?: string; reels?: Reel[] }>('/api/transcribe', { text }, { token: token ?? undefined, timeoutMs: 150000 })
  return { summary: String(res?.summary || ''), reels: Array.isArray(res?.reels) ? res.reels : [] }
}

async function askCore(text: string, token: string | null | undefined) {
  const parts = text.length > SPLIT_AT
    ? [text.slice(0, Math.floor(text.length / 2)), text.slice(Math.floor(text.length / 2))]
    : [text]
  const summaries: string[] = []
  const reels: Reel[] = []
  for (const part of parts) {
    let attempt = 0
    for (;;) {
      try {
        const out = await askCoreOnce(part, token)
        if (out.summary.trim()) summaries.push(out.summary.trim())
        for (const reel of out.reels) if (!reels.some(item => item.title === reel.title)) reels.push(reel)
        break
      } catch (err) {
        attempt += 1
        const message = err instanceof Error ? err.message : ''
        if (attempt < 2 && TRANSIENT.test(message)) { await sleep(RETRY_WAIT_MS); continue }
        throw err instanceof Error ? err : new Error('تعذّر الوصول للمحرك')
      }
    }
  }
  return { summary: summaries.join('\n\n').trim(), reels: reels.slice(0, 8) }
}

// تابات النتيجة: التفريغ والملخص والأفكار جاهزين؛ التلاتة التانية بتتولّد بالطلب.
type ShapeEntry = { ideas?: Idea[]; pieces?: Record<string, DerivedOutput> }

// تاب واحد للريل: الأفكار الغنية واللي بيتولد منها سكريبت. «أفكار الريلز»
// القديم اتدمج هنا، والترتيب من الشكل الأول لآخر شكل.
const TABS: { id: 'transcript' | 'summary' | ShapeId; label: string; generated: boolean }[] = [
  { id: 'transcript', label: 'التفريغ', generated: false },
  { id: 'summary', label: 'الملخص', generated: false },
  ...SHAPES.map(shape => ({ id: shape.id as ShapeId, label: shape.label, generated: true })),
]

// وصف قصير للقطعة في سطرها المطوي: كام شريحة/بوست، أو «مقال».
const pieceSummary = (piece: DerivedOutput) => {
  if (piece.shape === 'carousel') {
    const count = parseCarousel(piece.body).slides.length
    return count ? `${arabicDigits(count)} شرائح` : 'كاروسيل'
  }
  if (piece.shape === 'posts') {
    const count = parsePosts(piece.body).length
    return count > 1 ? `${arabicDigits(count)} بوستات` : count === 1 ? 'بوست واحد' : 'بوستات'
  }
  if (piece.shape === 'reel') {
    const count = parseScript(shapeText(piece)).shots.length
    return count ? tn(count, 'لقطة واحدة', '{n} لقطات') : t('سكريبت ريل')
  }
  return 'مقال'
}

// السكريبت كامل قبل ما يتحوّل قطعة: المحرك بيرجّع الـCaption في حقل لوحده،
// فبيرجع لمكانه تحت سطر «Caption» — بدل ما يتدلق آخر النص أو يضيع. لو النص
// فيه السطر أصلًا، مفيش حاجة بتتكرر.
const reelScriptText = (output: DerivedOutput) => {
  const body = String(output.body || '').trim()
  const cta = String(output.cta || '').trim()
  if (!cta) return body
  const flat = (value: string) => value.replace(/\s+/g, ' ').trim()
  if (body.split('\n').some(line => flat(line) === flat(cta))) return body
  const lines = body.split('\n')
  const captionAt = lines.findIndex(line => /^caption\s*[:：]?\s*$/i.test(line.trim()))
  if (captionAt >= 0) { lines.splice(captionAt + 1, 0, '', cta); return lines.join('\n') }
  const tagAt = lines.findIndex(line => /^#/.test(line.trim()))
  if (tagAt >= 0) { lines.splice(tagAt, 0, cta, ''); return lines.join('\n') }
  return `${body}\n\n${cta}`
}

// مشغّل YouTube المخفي: بيدينا الطول من غير مفتاح ولا سكرابر.
function loadYouTubeApi(): Promise<any> {
  const w = window as any
  if (w.YT?.Player) return Promise.resolve(w.YT)
  if (!w.__siyaqYt) {
    w.__siyaqYt = new Promise((resolve, reject) => {
      w.onYouTubeIframeAPIReady = () => resolve(w.YT)
      const tag = document.createElement('script')
      tag.src = 'https://www.youtube.com/iframe_api'
      tag.onerror = () => reject(new Error('youtube_api'))
      document.head.appendChild(tag)
      setTimeout(() => reject(new Error('youtube_api_timeout')), 12000)
    })
  }
  return w.__siyaqYt
}

async function readDuration(videoId: string): Promise<number> {
  const YT = await loadYouTubeApi()
  const host = document.createElement('div')
  host.className = 'tx-yt-host'
  document.body.appendChild(host)
  return new Promise<number>((resolve, reject) => {
    let done = false
    const finish = (value: number | null) => {
      if (done) return
      done = true
      try { player?.destroy?.() } catch { /* the iframe may already be gone */ }
      host.remove()
      if (value && value > 0) resolve(Math.round(value))
      else reject(new Error('duration_unavailable'))
    }
    const player = new YT.Player(host, {
      videoId,
      playerVars: { autoplay: 0, controls: 0, rel: 0 },
      events: {
        onReady: () => finish(Number(player.getDuration?.() || 0)),
        onError: () => finish(null),
      },
    })
    setTimeout(() => finish(null), 15000)
  })
}

/** وقت التشغيل بعربي واضح: يوم وشهر وساعة. */
const when = (iso: string) => {
  const at = new Date(iso)
  if (isNaN(at.getTime())) return ''
  return at.toLocaleString('ar-EG', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
}

type SavePayload = { url: string; videoId: string; duration: number; transcript: string; summary: string; reels: ReelIdea[]; failedChunks: number; title?: string }

export function Transcribe() {
  // تبديل اللغة بيعيد رسم الشاشة كلها.
  useLang()
  const { token, activeWorkspace } = useSession()
  const workspaceId = activeWorkspace?.id ?? ''
  const [link, setLink] = useState('')
  // مصدر التفريغ: لينك YouTube أو ملف من الجهاز. الاتنين بيمشوا في نفس المسار
  // بعد التفريغ — نفس الملخص، نفس التعديل، نفس الحفظ.
  const [source, setSource] = useState<'link' | 'file'>('link')
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState('')
  const [dragging, setDragging] = useState(false)
  const fileInput = useRef<HTMLInputElement | null>(null)
  const navigate = useNavigate()
  // تعديل النص بعد التفريغ: التفريغ الخام بيطلع فيه أغلاط، والشخص بيمسك النص
  // قبل ما يبني عليه طلب. التعديل بيتحفظ على السيرفر لو التفريغ محفوظ.
  const [editingTranscript, setEditingTranscript] = useState(false)
  const [draftTranscript, setDraftTranscript] = useState('')
  const [editBusy, setEditBusy] = useState(false)
  const [editError, setEditError] = useState('')
  // تعبئة طلب الاستوديو من النص: نفس نداء المايك، بس الجملة جاية من التفريغ.
  const [fillBusy, setFillBusy] = useState(false)
  const [fillError, setFillError] = useState('')
  const [phase, setPhase] = useState<'idle' | 'duration' | 'running' | 'summary' | 'done'>('idle')
  const [chunks, setChunks] = useState<ChunkState[]>([])
  const [duration, setDuration] = useState(0)
  // طول الريل المستهدف: اختياره هو لو اختار، وإلا رقم محسوب من المصدر.
  const [reelTarget, setReelTarget] = useState<number | null>(null)
  const [waitLeft, setWaitLeft] = useState(0)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const cancelled = useRef(false)

  // التفريغات المحفوظة في المساحة: بتتقري من السيرفر أول ما الصفحة تفتح.
  const [saved, setSaved] = useState<TranscriptSummary[]>([])
  const [savedState, setSavedState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [activeId, setActiveId] = useState<string | null>(null)
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')
  // التابات: التفريغ والملخص والأفكار جاهزين من التفريغ نفسه؛ الأشكال التلاتة
  // التانية بتتولّد لما الشخص يطلبها بس (كل توليد مكالمة على حصته).
  const [tab, setTab] = useState<'transcript' | 'summary' | ShapeId>('transcript')
  // لكل شكل: قايمة أفكار، وتحت كل فكرة القطعة اللي اتولدت منها (مفتاحها رقم الفكرة).
  const [derived, setDerived] = useState<Record<string, ShapeEntry>>({})
  const [busyShape, setBusyShape] = useState<string | null>(null)
  const [shapeError, setShapeError] = useState<Record<string, string>>({})
  // فشل القطعة بيتسجل على صف الفكرة نفسها، عشان زرار «حاول مرة أخرى» يبقى جنبها.
  const [pieceError, setPieceError] = useState<Record<string, string>>({})
  // القطعة المولّدة بتظهر مطوية في سطر واحد تحت فكرتها، وبتتفتح بـ«عرض» بس،
  // عشان باقي الأفكار تفضل في مكانها مش مدفونة تحت كاروسيل كامل.
  const [openPiece, setOpenPiece] = useState<Record<string, boolean>>({})
  // لهجة التوليد: تلقائي من التفريغ، أو لهجة العلامة، أو اختيار صريح.
  const [dialectChoice, setDialectChoice] = useState<DialectChoice>('auto')
  // صور القطع: في الذاكرة بس، مش بتتكتب على السيرفر. مفتاحها صف الفكرة،
  // وللكاروسيل مفتاح لكل شريحة: `${spec}:${index}#${slide}`.
  const [images, setImages] = useState<Record<string, { photo: string; composed: string; prompt: string }>>({})
  const [imgBusy, setImgBusy] = useState<string | null>(null)
  const [imgError, setImgError] = useState<Record<string, string>>({})
  const [coreBusy, setCoreBusy] = useState(false)
  const [coreError, setCoreError] = useState('')
  const [allState, setAllState] = useState<{ running: boolean; done: number; total: number; current: string }>({ running: false, done: 0, total: 0, current: '' })
  const brand = useBrandData()
  // لهجة العلامة: لهجة نمط الكتابة المرتبط بسوق المساحة (نفس اللي الاستوديو بيمشي عليها).
  const brandMarket = brand.markets.find(item => item.id === brand.workspaceMarketId) ?? brand.markets[0]
  const brandProfile = (brandMarket ? brand.profiles.find(item => item.marketId === brandMarket.id) : undefined) ?? brand.profiles[0]
  const brandDialectCode = (brandProfile as unknown as { dialect?: string })?.dialect || null
  const [saveNote, setSaveNote] = useState('')
  const lastPayload = useRef<SavePayload | null>(null)

  useEffect(() => () => { cancelled.current = true }, [])

  const refresh = useCallback(async () => {
    if (!token || !workspaceId) { setSaved([]); return }
    setSavedState('loading')
    try {
      const res = await listTranscripts(token, workspaceId)
      setSaved(Array.isArray(res.transcripts) ? res.transcripts : [])
      setSavedState('idle')
    } catch {
      setSavedState('error')
    }
  }, [token, workspaceId])

  useEffect(() => { void refresh() }, [refresh])

  // الحفظ على السيرفر. لو فشل، النص بيفضل على الجهاز ومعاه «حفظ تاني» —
  // الشغل ما يضيعش، واللي بيحصل على الشاشة بيقول الحقيقة.
  // تعديل عنوان تفريغ محفوظ: حقل جوه الكارت، Enter بيحفظ وEscape بيرجّع.
  const [editingTitle, setEditingTitle] = useState<string | null>(null)
  const [titleDraft, setTitleDraft] = useState('')
  const [titleBusy, setTitleBusy] = useState(false)
  const [titleError, setTitleError] = useState<Record<string, string>>({})

  const startTitleEdit = (item: TranscriptSummary) => {
    setEditingTitle(item.id)
    setTitleDraft(item.title || '')
    setTitleError(current => { const next = { ...current }; delete next[item.id]; return next })
  }

  const cancelTitleEdit = () => { setEditingTitle(null); setTitleDraft('') }

  const saveTitle = async (item: TranscriptSummary) => {
    const value = titleDraft.replace(/\s+/g, ' ').trim()
    if (!value) { setTitleError(current => ({ ...current, [item.id]: 'العنوان ما ينفعش يبقى فاضي.' })); return }
    if (!token || !workspaceId) { setTitleError(current => ({ ...current, [item.id]: 'مفيش جلسة شغالة، فالتعديل ما اتحفظش.' })); return }
    setTitleBusy(true)
    setTitleError(current => { const next = { ...current }; delete next[item.id]; return next })
    try {
      const res = await setTranscriptTitle(token, workspaceId, item.id, value)
      const saved = String(res?.title || value)
      setSaved(current => current.map(row => (row.id === item.id ? { ...row, title: saved, titleSrc: 'manual' } : row)))
      setEditingTitle(null)
      setTitleDraft('')
    } catch (err) {
      // فشل الحفظ: العنوان القديم بيرجع زي ما كان، والسبب بيتقال على الكارت.
      setTitleError(current => ({ ...current, [item.id]: err instanceof Error && err.message ? err.message : 'التعديل ما اتحفظش. جرّب تاني.' }))
      setTitleDraft(item.title || '')
    } finally {
      setTitleBusy(false)
    }
  }

  const persist = useCallback(async (payload: SavePayload) => {
    lastPayload.current = payload
    writePending({ ...payload, at: Date.now() })
    if (!token || !workspaceId) {
      setSaveState('failed')
      setSaveNote('مفيش جلسة أو مساحة شغالة، فالتفريغ محفوظ على الجهاز ده بس.')
      return
    }
    setSaveState('saving')
    setSaveNote('')
    try {
      // العنوان بيتحسب وقت الحفظ من التفريغ نفسه: أول سطر مفيد، مش لينك.
      const res = await saveTranscript(token, workspaceId, { ...payload, title: payload.title || titleFromTranscript(payload.transcript) })
      writePending(null)
      const savedId = typeof res.id === 'string' ? res.id : null
      setActiveId(savedId)
      // أشكال اتولدت قبل ما التفريغ يتحفظ: بتتربط برقمه أول ما ييجي.
      if (savedId) for (const [shape, value] of Object.entries(derivedRef.current)) brand.saveDerived(savedId, shape, value as unknown as Record<string, unknown>)
      setSaveState('saved')
      void refresh()
    } catch (err) {
      setSaveState('failed')
      const reason = err instanceof Error && err.message ? err.message : 'تعذّر الوصول للسيرفر.'
      setSaveNote(`${reason} التفريغ محفوظ على الجهاز، و«حفظ تاني» بيبعته للسيرفر.`)
    }
  }, [token, workspaceId, refresh])

  const openSaved = async (id: string) => {
    if (!token || !workspaceId) return
    setOpeningId(id)
    setError('')
    try {
      const res = await getTranscript(token, workspaceId, id)
      const doc = res.transcript
      if (!doc) throw new Error('empty')
      setResult({
        transcript: doc.transcript,
        summary: doc.summary,
        reels: Array.isArray(doc.reelIdeas) ? doc.reelIdeas : [],
        chunks: [],
        duration: doc.duration,
      })
      setChunks([])
      setDuration(doc.duration)
      setLink(doc.url)
      setActiveId(doc.id)
      setDerived((brand.derivedFor(doc.id) ?? {}) as Record<string, ShapeEntry>)
      setCoreError(doc.summary ? '' : 'الملخص ناقص على التفريغ ده — اضغط «ولّد الملخص».')
      setAllState({ running: false, done: 0, total: 0, current: '' })
      setTab('transcript')
      setSaveState('saved')
      setSaveNote('')
      setPhase('done')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      setError('معرفناش نفتح التفريغ ده من السيرفر. جرّب تاني.')
    } finally {
      setOpeningId(null)
    }
  }

  const removeSaved = async (id: string) => {
    setDeleteId(null)
    if (!token || !workspaceId) return
    try {
      await deleteTranscript(token, workspaceId, id)
      brand.dropDerived(id)
      if (activeId === id) { setActiveId(null); setResult(null); setPhase('idle'); setLink('') }
      void refresh()
    } catch {
      setError('التفريغ ما اتحذفش من السيرفر. جرّب تاني.')
    }
  }

  const chunkPlan = useMemo(() => {
    if (!duration) return []
    const count = Math.min(12, Math.ceil(duration / CHUNK_SECONDS))
    return Array.from({ length: count }, (_, i) => ({ index: i, start: i * CHUNK_SECONDS, end: Math.min(duration, (i + 1) * CHUNK_SECONDS) }))
  }, [duration])

  const patchChunk = (index: number, next: Partial<ChunkState>) =>
    setChunks(prev => prev.map(c => (c.index === index ? { ...c, ...next } : c)))

  const callChunk = async (videoId: string, start: number, end: number) => {
    const res = await apiCall<{ transcript?: { text?: string } }>(
      '/api/transcribe',
      { url: `https://www.youtube.com/watch?v=${videoId}`, start, end, only: 'transcribe' },
      { token: token ?? undefined, timeoutMs: 240000 },
    )
    return String(res?.transcript?.text || '').trim()
  }

  const run = async () => {
    const videoId = videoIdOf(link)
    setError('')
    setResult(null)
    setChunks([])
    if (!videoId) { setError('اللينك مش لينك YouTube صالح.'); return }
    cancelled.current = false
    setPhase('duration')
    let total = 0
    try { total = await readDuration(videoId) } catch {
      setPhase('idle')
      setError('معرفناش نقرأ طول الفيديو من YouTube. جرّب تفتح الفيديو مرة في تاب تاني وبعدين ابدأ تاني.')
      return
    }
    if (!total) { setPhase('idle'); setError('الفيديو ده مش متاح للقراءة.'); return }
    if (total > MAX_SECONDS) { setPhase('idle'); setError('الحد الأقصى ٣ ساعات.'); return }
    setDuration(total)
    const plan = Array.from({ length: Math.min(12, Math.ceil(total / CHUNK_SECONDS)) }, (_, i) => ({ index: i, start: i * CHUNK_SECONDS, end: Math.min(total, (i + 1) * CHUNK_SECONDS) }))
    setChunks(plan.map(p => ({ ...p, state: 'wait', chars: 0 })))
    setPhase('running')

    const pieces: string[] = []
    let failedTotal = 0
    for (let i = 0; i < plan.length; i++) {
      if (cancelled.current) return
      if (i > 0) {
        for (let left = Math.round(PACE_MS / 1000); left > 0; left--) {
          if (cancelled.current) return
          setWaitLeft(left)
          await sleep(1000)
        }
        setWaitLeft(0)
      }
      patchChunk(i, { state: 'run' })
      let text = ''
      let failed = ''
      for (let attempt = 0; attempt < 2; attempt++) {
        try { text = await callChunk(videoId, plan[i].start, plan[i].end); failed = ''; break } catch (err) {
          failed = err instanceof Error ? err.message : 'تعذّر الرد من المحرك'
        }
      }
      if (text) { patchChunk(i, { state: 'ok', chars: text.length, error: undefined }); pieces.push(shift(text, plan[i].start)) }
      else { failedTotal += 1; patchChunk(i, { state: 'failed', chars: 0, error: failed || 'مفيش نص في المقطع ده' }) }
    }
    const transcript = pieces.filter(Boolean).join('\n')
    if (!transcript) { setPhase('idle'); setError('مفيش نص اتفرّغ. جرّب فيديو تاني.'); return }

    setPhase('summary')
    let summary = ''
    let reels: Reel[] = []
    try {
      const core = await askCore(transcript, token)
      summary = core.summary
      reels = core.reels
      if (!summary) setCoreError('الملخص رجع فاضي. النص محفوظ، وجرّب «أعد التوليد» من تاب الملخص.')
    } catch (err) {
      // التفريغ نفسه محفوظ ومظبوط: الفشل هنا في الملخص بس، والزر بيعيده من النص.
      const reason = err instanceof Error && err.message ? err.message : 'خطأ غير متوقع'
      setCoreError(`الملخص ما جاش: ${reason}`)
    }
    setResult({ transcript, summary, reels, chunks, duration: total })
    setPhase('done')
    void persist({ url: `https://www.youtube.com/watch?v=${videoId}`, videoId, duration: total, transcript, summary, reels, failedChunks: failedTotal })
  }

  // ملف من الجهاز: المتصفح بيسحب الصوت من الملف محليًا (audio.ts)، والقطع
  // بتتبعت للسيرفر واحدة ورا التانية. بعد آخر مقطع المسار واحد مع اللينك:
  // نفس الملخص، نفس الحفظ، نفس التعديل.
  const pickFile = (next: File | null) => {
    setFileError('')
    setError('')
    if (!next) { setFile(null); return }
    if (!isProbablyMedia(next)) { setFile(null); setFileError(audioErrorText(new AudioFileError('type'), next.name)); return }
    if (next.size > FILE_MAX_BYTES) { setFile(null); setFileError(audioErrorText(new AudioFileError('size'), next.name)); return }
    setFile(next)
  }

  const runFile = async () => {
    if (!file) return
    if (phase === 'duration' || phase === 'running' || phase === 'summary') return
    setError('')
    setFileError('')
    setResult(null)
    setChunks([])
    cancelled.current = false
    setPhase('duration')
    let decoded: Awaited<ReturnType<typeof decodeAudio>> | null = null
    try {
      decoded = await decodeAudio(file)
    } catch (err) {
      setPhase('idle')
      setFileError(audioErrorText(err, file.name))
      return
    }
    if (!decoded) return
    if (cancelled.current) return
    const total = Math.round(decoded.duration)
    setDuration(total)
    const plan = piecesFor(decoded.duration)
    const states: ChunkState[] = plan.map(step => ({ ...step, state: 'wait', chars: 0 }))
    setChunks(states)
    setPhase('running')

    const pieces: string[] = []
    let failedTotal = 0
    for (const step of plan) {
      if (cancelled.current) return
      patchChunk(step.index, { state: 'run' })
      let text = ''
      let failed = ''
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          // الـbase64 بيتبني هنا لكل مقطع لوحده: الذاكرة بتشيل مقطع واحد، مش الملف كله.
          const audio = bytesToBase64(wavFor(decoded, step.start, step.end))
          const res = await apiCall<{ transcript?: { text?: string } }>(
            '/api/transcribe',
            { audio, mime: 'audio/wav', start: step.start, end: step.end, only: 'transcribe' },
            { token: token ?? undefined, timeoutMs: 240000 },
          )
          text = String(res?.transcript?.text || '').trim()
          failed = text ? '' : 'مفيش نص في المقطع ده'
        } catch (err) {
          failed = err instanceof Error && err.message ? err.message : 'تعذّر الرد من المحرك'
        }
        if (text) break
      }
      const row = states.find(item => item.index === step.index)
      if (row) { row.state = text ? 'ok' : 'failed'; row.chars = text.length; row.error = text ? undefined : failed }
      if (text) { patchChunk(step.index, { state: 'ok', chars: text.length, error: undefined }); pieces.push(shift(text, step.start)) }
      else { failedTotal += 1; patchChunk(step.index, { state: 'failed', chars: 0, error: failed || 'مفيش نص في المقطع ده' }) }
    }
    const transcript = pieces.filter(Boolean).join('\n')
    if (!transcript) {
      setPhase('idle')
      setError('مفيش نص اتفرّغ من الملف ده. جرّب ملف تاني، أو الصق لينك YouTube.')
      return
    }

    setPhase('summary')
    let summary = ''
    let reels: Reel[] = []
    try {
      const core = await askCore(transcript, token)
      summary = core.summary
      reels = core.reels
      if (!summary) setCoreError('الملخص رجع فاضي. النص محفوظ، وجرّب «أعد التوليد» من تاب الملخص.')
    } catch (err) {
      const reason = err instanceof Error && err.message ? err.message : 'خطأ غير متوقع'
      setCoreError(`الملخص ما جاش: ${reason}`)
    }
    if (cancelled.current) return
    setResult({ transcript, summary, reels, chunks: states, duration: total })
    setPhase('done')
    // التفريغ من ملف مالوش لينك: بنحفظ اسم الملف عنوانًا، واللينك بيفضل فاضي.
    void persist({
      url: '',
      videoId: '',
      duration: total,
      transcript,
      summary,
      reels,
      failedChunks: failedTotal,
      title: file.name.replace(/\.[^.]+$/, '').slice(0, 140),
    })
  }

  const startTranscriptEdit = () => {
    setDraftTranscript(result?.transcript || '')
    setEditError('')
    setEditingTranscript(true)
  }

  const cancelTranscriptEdit = () => {
    setEditingTranscript(false)
    setDraftTranscript('')
    setEditError('')
  }

  // حفظ التعديل: النص الجديد بيبقى هو النص المعتمد، والملخص وأفكار الريل
  // اللي اتولدت قبل كده بتفضل زي ما هي (تعديل كلمة مش بيلغي شغل).
  const saveTranscriptEdit = async () => {
    if (!result) return
    const text = draftTranscript.trim()
    if (text.length < 40) { setEditError('النص أقصر من إنه يبقى تفريغ. عدّل من غير ما تمسح المحتوى.'); return }
    const next = { ...result, transcript: text }
    setResult(next)
    setEditingTranscript(false)
    const payload: SavePayload = {
      url: lastPayload.current?.url ?? '',
      videoId: lastPayload.current?.videoId ?? '',
      duration: next.duration,
      transcript: text,
      summary: next.summary,
      reels: next.reels,
      failedChunks: 0,
      title: saved.find(item => item.id === activeId)?.title || lastPayload.current?.title,
    }
    lastPayload.current = payload
    writePending({ ...payload, at: Date.now() })
    if (!token || !workspaceId) { setSaveState('failed'); setSaveNote('التعديل على الشاشة، والجهاز محفوظ. مفيش جلسة، فالسيرفر ما اتحدّثش.'); return }
    if (!activeId) return
    setEditBusy(true)
    try {
      await saveTranscript(token, workspaceId, { ...payload, id: activeId, title: payload.title || titleFromTranscript(text) })
      writePending(null)
      setSaveState('saved')
      void refresh()
    } catch (err) {
      setEditError(err instanceof Error && err.message ? err.message : 'التعديل ما اتحفظش على السيرفر. جرّب تاني.')
    } finally {
      setEditBusy(false)
    }
  }

  // تعبئة طلب الاستوديو من التفريغ: نفس نداء المايك (أربع خانات بس)، والنص
  // نفسه بينزل في خانة «فكرة المحتوى» عشان الشخص يشوفه ويعدّله قبل التوليد.
  const fillFromTranscript = async () => {
    const text = (result?.transcript || '').trim()
    if (!text || fillBusy) return
    setFillBusy(true)
    setFillError('')
    try {
      const sample = (result?.summary || text).replace(/\s+/g, ' ').trim().slice(0, 600)
      const filled = await fillRequestFromSentence(sample, token ?? undefined)
      const brief = `اكتب من التفريغ ده: ${text.slice(0, 3000)}`
      try {
        localStorage.setItem('siyaq.transcribe.handoff', JSON.stringify({
          typeId: filled.fields?.typeId,
          channelId: filled.fields?.channelId,
          formatId: filled.fields?.formatId,
          objectiveId: filled.fields?.objectiveId,
          brief,
        }))
      } catch { /* private mode: the studio still opens, the fields are just empty */ }
      navigate('/content-studio')
    } catch (err) {
      setFillError(err instanceof Error && err.message ? err.message : 'تعذّرت تعبئة الطلب. جرّب تاني.')
    } finally {
      setFillBusy(false)
    }
  }

  const sendToStudio = (reel: Reel) => {
    try {
      localStorage.setItem('siyaq.transcribe.reel', JSON.stringify({ ...reel, at: Date.now() }))
    } catch { /* private mode: the link still works */ }
  }

  const derivedRef = useRef<Record<string, ShapeEntry>>({})
  derivedRef.current = derived

  // إعادة الملخص وأفكار الريلز من النص المحفوظ نفسه — مش من الفيديو.
  const regenerateCore = async (): Promise<boolean> => {
    const text = result?.transcript || ''
    if (!text.trim()) { setCoreError('مفيش نص محفوظ يعاد عليه.'); return false }
    setCoreBusy(true)
    setCoreError('')
    try {
      const core = await askCore(text, token)
      if (!core.summary && !core.reels.length) throw new Error('المحرك رجّع نتيجة فاضية')
      setResult(current => current ? {
        ...current,
        summary: core.summary || current.summary,
        reels: core.reels.length ? core.reels : current.reels,
      } : current)
      // الملخص بيتحفظ على نفس التفريغ المحفوظ، فما بيكلفش نداء تاني لما يفتحه.
      if (activeId && token && workspaceId) {
        const videoId = videoIdOf(link) ?? ''
        try {
          await saveTranscript(token, workspaceId, {
            id: activeId,
            url: link || `https://www.youtube.com/watch?v=${videoId}`,
            videoId,
            duration: result?.duration || duration,
            transcript: text,
            summary: core.summary || (result?.summary ?? ''),
            reels: core.reels.length ? core.reels : (result?.reels ?? []),
            failedChunks: 0,
          })
          void refresh()
        } catch { /* الشاشة بتقول إنه محفوظ على الجهاز */ }
      }
      return true
    } catch (err) {
      setCoreError(err instanceof Error && err.message ? err.message : 'تعذّر توليد الملخص.')
      return false
    } finally {
      setCoreBusy(false)
    }
  }

  // تاب «ريل» بيقرا الأفكار من نفس قايمة التفريغ (reelIdeas المحفوظة أو اللي
  // جت من آخر نداء): فكرة واحدة بشكلها الغني — عنوان، زاوية، Hook، الثواني،
  // والمدى اللي اتقالت فيه. التحويل بيحصل مرة واحدة، وما بيمسحش أي قطعة اتولدت.
  useEffect(() => {
    if (derived.reel?.ideas?.length) return
    const reels = result?.reels || []
    if (!reels.length) return
    const mapped = reels.map(reel => ({
      title: reel.title || reel.hook || 'فكرة ريل',
      angle: reel.angle || '',
      hook: reel.hook || '',
      seconds: reel.seconds,
      start: reel.start,
      end: reel.end,
    }))
    // العرض بس: الأفكار دي بتتحفظ مع التفريغ نفسه (reelIdeas)، والتاب بيعرضها
    // من الذاكرة. مفيش كتابة على المساحة هنا خالص — الحفظ بيحصل لما الشخص
    // يولّد سكريبت أو يمسح، يعني بفعل منه هو.
    setDerived(current => {
      if (current.reel?.ideas?.length) return current
      return { ...current, reel: { ...(current.reel || {}), ideas: mapped } }
    })
  }, [result, activeId, derived.reel?.ideas?.length, brand])

  // «ولّد الكل»: الأجزاء الناقصة بالترتيب، وواحد بيفشل ما بيوقّفش الباقي.
  const runAll = async () => {
    const text = result?.transcript || ''
    if (!text.trim()) return
    const needsCore = !(result?.summary || '').trim() || !(result?.reels.length)
    // الريل مش نداء أفكار لوحده: أفكاره بتيجي مع الملخص في نفس النداء.
    const missingShapes = SHAPES.filter(spec => spec.id !== 'reel' && !derived[spec.id]?.ideas?.length)
    const steps: { label: string; run: () => Promise<boolean> }[] = []
    if (needsCore) steps.push({ label: 'الملخص وأفكار الريل', run: regenerateCore })
    for (const spec of missingShapes) steps.push({ label: `أفكار ${spec.label}`, run: async () => { await runIdeas(spec.id); return true } })
    if (!steps.length) return
    setAllState({ running: true, done: 0, total: steps.length, current: steps[0].label })
    let done = 0
    for (const step of steps) {
      setAllState({ running: true, done, total: steps.length, current: step.label })
      try { await step.run() } catch { /* الفشل بيتسجّل على الجزء نفسه */ }
      done += 1
      setAllState({ running: true, done, total: steps.length, current: step.label })
    }
    setAllState({ running: false, done, total: steps.length, current: '' })
  }

  // «امسح اللي اتولد وابدأ من جديد»: القايمة كلها (والقطع اللي اتولدت منها)
  // بتروح، عشان يقدر يطلب قايمة تانية من غير ما يعمل تحديث للصفحة.
  const clearShape = (shape: ShapeId) => {
    // أفكار الريل بقت جاية من قايمة التفريغ نفسها، فالمسح بيمسحها هي كمان
    // وإلا اللي اتولد بيرجع تاني من نفسه.
    if (shape === 'reel') setResult(current => current ? { ...current, reels: [] } : current)
    setDerived(current => {
      const next = { ...current, [shape]: {} }
      if (activeId) brand.saveDerived(activeId, shape, {} as Record<string, unknown>)
      return next
    })
    setShapeError(current => ({ ...current, [shape]: '' }))
    setPieceError(current => {
      const next = { ...current }
      for (const key of Object.keys(next)) if (key.startsWith(`${shape}:`)) delete next[key]
      return next
    })
    setImgError(current => {
      const next = { ...current }
      for (const key of Object.keys(next)) if (key.startsWith(`${shape}:`)) delete next[key]
      return next
    })
    setImages(current => {
      const next = { ...current }
      for (const key of Object.keys(next)) if (key.startsWith(`${shape}:`)) delete next[key]
      return next
    })
    setOpenPiece(current => {
      const next = { ...current }
      for (const key of Object.keys(next)) if (key.startsWith(`${shape}:`)) delete next[key]
      return next
    })
  }

  // حذف صورة واحدة من الشاشة، ومن مكتبة الصور لو كانت اتحفظت مع القطعة.
  const dropImage = (key: string) => {
    setImages(current => { const next = { ...current }; delete next[key]; return next })
    setImgError(current => { const next = { ...current }; delete next[key]; return next })
  }

  // توليد قايمة أفكار الشكل: نداء واحد للشكل، ومنه الشخص يختار.
  const runIdeas = async (shape: ShapeId) => {
    const spec = shapeById(shape)
    setShapeError(current => ({ ...current, [shape]: '' }))
    setBusyShape(`${shape}:ideas`)
    try {
      const res = await generateIdeas(brand.writeRequest, spec, result?.transcript || '', token, resolvedDialect.label)
      if (!res.ok) { setShapeError(current => ({ ...current, [shape]: res.error })); return }
      setShapeError(current => ({ ...current, [shape]: '' }))
      setDerived(current => {
        const next = { ...current, [shape]: { ...(current[shape] || {}), ideas: res.ideas } }
        if (activeId) brand.saveDerived(activeId, shape, next[shape] as unknown as Record<string, unknown>)
        return next
      })
    } finally { setBusyShape(null) }
  }

  // توليد القطعة من فكرة بعينها: نداء واحد لكل اختيار، والقطعة بتتحفظ مع الفكرة.
  const runIdea = async (shape: ShapeId, index: number) => {
    const spec = shapeById(shape)
    const idea = derived[shape]?.ideas?.[index]
    setShapeError(current => ({ ...current, [shape]: '' }))
    setBusyShape(`${shape}:${index}`)
    try {
      // طول الفكرة المختارة بيبقى الافتراضي، والرقم الظاهر على الشاشة بيتظبط
      // عليه قبل النداء — فاللي بيتبعت هو اللي الشخص شايفه.
      const derivedTarget = reelTargetFor(result?.duration || 0, (result?.transcript || '').length).seconds
      const ideaSeconds = Number(idea?.seconds) > 0 ? Number(idea?.seconds) : 0
      const target = spec.id === 'reel' ? (reelTarget ?? (ideaSeconds || derivedTarget)) : undefined
      if (spec.id === 'reel' && reelTarget == null && ideaSeconds) setReelTarget(ideaSeconds)
      const res = await generateShape(brand.writeRequest, spec, result?.transcript || '', idea, resolvedDialect.label, resolvedDialect.code || undefined, target)
      if (!res.ok) { setPieceError(current => ({ ...current, [`${shape}:${index}`]: res.error })); return }
      setPieceError(current => { const next = { ...current }; delete next[`${shape}:${index}`]; return next })
      setDerived(current => {
        const entry = current[shape] || {}
        const next = { ...current, [shape]: { ...entry, pieces: { ...(entry.pieces || {}), [String(index)]: res.output } } }
        if (activeId) brand.saveDerived(activeId, shape, next[shape] as unknown as Record<string, unknown>)
        return next
      })
    } finally { setBusyShape(null) }
  }

  // «افتح السكريبت في الاستوديو»: الريل بيتحوّل قطعة مسودة بالنص كله زي ما
  // هو، والاستوديو بيفتح عليها. مفيش نداء للمحرك، ومفيش قص، ومفيش إعادة كتابة
  // — الاعتماد من جوه الاستوديو هو اللي بيحطه في المكتبة.
  const openReelInStudio = (output: DerivedOutput) => {
    const spec = shapeById(output.shape)
    const piece = brand.carryReel({
      title: output.title,
      body: reelScriptText(output),
      typeId: spec.typeId,
      formatId: spec.formatId,
      targetSeconds: output.targetSeconds,
      sourceTitle: saved.find(item => item.id === activeId)?.title,
    })
    if (!piece) {
      setShapeError(current => ({ ...current, [output.shape]: 'السكريبت فاضي، مفيش حاجة تتحوّل للاستوديو.' }))
      return
    }
    navigate(`/content-studio/${piece.id}`)
  }

  // «ابدأ منه في الاستوديو» لغير الريل: طلب مكتوب بالنوع والشكل بتاع الشكل ده.
  // الريل مش بيمشي من هنا: سكريبت كامل بيتحط في بريف بيتقص وبيتعاد كتابته.
  const sendShapeToStudio = (output: DerivedOutput) => {
    if (output.shape === 'reel') return
    const spec = shapeById(output.shape)
    const brief = `اكتب ${spec.label} من الفكرة دي: ${output.title ? `${output.title}. ` : ''}${String(output.body || '').slice(0, 400).trim()}`
    // الهدف والقناة كمان بيتحددوا، عشان الاستوديو يفتح جاهز للضغط على «توليد»
    // مش واقف على «اختر…».
    try { localStorage.setItem('siyaq.transcribe.handoff', JSON.stringify({ typeId: spec.typeId, formatId: spec.formatId, objectiveId: 'engage', channelId: 'instagram', brief, targetSeconds: output.targetSeconds })) } catch { /* private mode */ }
  }

  // صورة واحدة: نداء للمحرك، وبعدها النص العربي بيتحط عليها في المتصفح.
  const runImage = async (shape: ShapeId, index: number, slideIndex?: number) => {
    const spec = shapeById(shape)
    const piece = derived[shape]?.pieces?.[String(index)]
    if (!piece) return
    const key = `${shape}:${index}${slideIndex == null ? '' : `#${slideIndex}`}`
    const text = imageTextFor(piece, slideIndex)
    const aspect: Aspect = aspectFor(shape)
    setImgBusy(key)
    setImgError(current => { const next = { ...current }; delete next[key]; return next })
    try {
      const res = await generateImage({
        token,
        title: piece.title || text.heading,
        line: text.line || text.heading,
        shape,
        aspect,
        // الستايل: عالم السوق لما الصورة مشهد بس، وستايل العلامة بيغلب عليه،
        // ووصف الصور المرجعية لو العلامة رفعت صور.
        style: [imageStyleFor({ text: `${text.heading} ${text.line}`, marketId: brand.workspaceMarketId, brandStyle: brand.profile?.imageStyle }), referencesLine(brand.profile?.references)]
          .filter(Boolean)
          .join(', '),
        market: brand.workspaceMarketId,
        look: marketLookFor({ text: `${text.heading} ${text.line}`, marketId: brand.workspaceMarketId, brandStyle: brand.profile?.imageStyle }),
      })
      if (!res.ok) { setImgError(current => ({ ...current, [key]: res.error })); return }
      const composed = await composeImage(res.photo, {
        heading: text.heading,
        line: text.line,
        aspect,
        brandName: brand.brandName,
        // اللوجو المرفوع بيترسم على الصورة، مش اسم العلامة.
        logo: brand.profile?.logo,
      })
      setImages(current => ({ ...current, [key]: { photo: res.photo, composed, prompt: res.prompt } }))
      // الصورة بتتحفظ على السيرفر مع القطعة أول ما تتولد: مفيش ضغطة زيادة،
      // واعتماد القطعة بعد كده بياخد صورها معاها.
      void persistImage(shape, index, composed, text.heading)
      if (shape !== 'carousel') setOpenPiece(current => ({ ...current, [`${shape}:${index}`]: true }))
    } catch (err) {
      setImgError(current => ({ ...current, [key]: err instanceof Error ? err.message : 'الصورة ما اتركبتش.' }))
    } finally { setImgBusy(null) }
  }

  // حفظ صورة القطعة في مكتبة الصور، وربط معرّفها بالقطعة في مستند المساحة.
  const persistImage = async (shape: ShapeId, index: number, composed: string, title: string) => {
    if (!token || !workspaceId) return
    try {
      const packed = await compressForLibrary(composed)
      const saved = await saveImage(token, workspaceId, { data: packed.data, title: title || 'صورة القطعة', shape, width: packed.width, height: packed.height })
      if (!saved?.id) return
      setDerived(current => {
        const entry = current[shape] || {}
        const piece = entry.pieces?.[String(index)]
        if (!piece) return current
        const ids = [...((piece as unknown as { imageIds?: string[] }).imageIds || []), saved.id!].filter((id, i, all) => all.indexOf(id) === i)
        const nextPiece = { ...piece, imageIds: ids } as typeof piece
        const next = { ...current, [shape]: { ...entry, pieces: { ...(entry.pieces || {}), [String(index)]: nextPiece } } }
        if (activeId) brand.saveDerived(activeId, shape, next[shape] as unknown as Record<string, unknown>)
        return next
      })
    } catch { /* الحفظ فشل: الصورة لسه ظاهرة في الشاشة، والسبب بيظهر لو حاول يحفظ من المكتبة */ }
  }

  // «صور كل الشرائح»: نداء ورا نداء بالترتيب، وبيكمّل لو واحدة فشلت.
  const runAllSlides = async (shape: ShapeId, index: number) => {
    const piece = derived[shape]?.pieces?.[String(index)]
    if (!piece) return
    const count = slideCount(piece)
    setOpenPiece(current => ({ ...current, [`${shape}:${index}`]: true }))
    for (let slide = 0; slide < count; slide += 1) {
      if (images[`${shape}:${index}#${slide}`]) continue
      await runImage(shape, index, slide)
    }
  }

  const resolvedDialect = resolveDialect(dialectChoice, result?.transcript || '', brandDialectCode)
  const detected = detectDialect(result?.transcript || '')

  const busy = phase === 'duration' || phase === 'running' || phase === 'summary'
  const pending = readPending()
  const deleting = deleteId ? saved.find(item => item.id === deleteId) : undefined
  const done = phase === 'done' && result
  const failedCount = (result?.chunks || chunks).filter(c => c.state === 'failed').length
  // الأجزاء الناقصة: كل واحد ليه زراره، و«ولّد الكل» بيمشي عليهم بالترتيب.
  const missingParts = [
    ...((result?.summary || '').trim() ? [] : ['الملخص']),
    ...(result?.reels.length ? [] : ['أفكار ريل']),
    ...SHAPES.filter(spec => spec.id !== 'reel' && !derived[spec.id]?.ideas?.length).map(spec => `أفكار ${spec.label}`),
  ]

  return <div className="tx-page">
    <header className="tx-head">
      <span className="tx-eyebrow">{t('تفريغ فيديو')}</span>
      <h1>{t('فيديو، ونص كامل وملخص وأفكار Reels')}</h1>
      <p>{t('لينك YouTube أو ملف من جهازك. بنفرّغ الصوت، وبعدين نطلع الملخص وأفكار الـReels من النص — والنص نفسه تقدر تعدّله وتعبّي بيه طلب الاستوديو.')}</p>
    </header>

    <section className="tx-card tx-input">
      <div className="tx-source" role="tablist" aria-label={t('مصدر الفيديو')}>
        <button type="button" role="tab" aria-selected={source === 'link'} className={`tx-source-btn ${source === 'link' ? 'is-active' : ''}`} onClick={() => setSource('link')} disabled={busy}>{t('لينك YouTube')}</button>
        <button type="button" role="tab" aria-selected={source === 'file'} className={`tx-source-btn ${source === 'file' ? 'is-active' : ''}`} onClick={() => setSource('file')} disabled={busy}>{t('ملف من جهازك')}</button>
      </div>

      {source === 'link' ? <>
        <label htmlFor="tx-link">{t('لينك الفيديو')}</label>
        <div className="tx-row">
          <input id="tx-link" value={link} onChange={e => setLink(e.target.value)} placeholder="https://youtu.be/…" disabled={busy} dir="ltr" />
          <button type="button" className="tx-btn tx-btn-primary" onClick={run} disabled={busy || !link.trim()}>{busy ? t('شغّال…') : t('ابدأ التفريغ')}</button>
        </div>
        <p className="tx-hint">{t('حتى ٣ ساعات: مقاطع ١٥ دقيقة، بين كل مقطع دقيقة انتظار عشان حصة المحرك.')}</p>
      </> : <>
        <label htmlFor="tx-file">{t('ملف الفيديو أو الصوت')}</label>
        <label
          className={`tx-drop ${file ? 'has-file' : ''} ${dragging ? 'is-drag' : ''}`}
          htmlFor="tx-file"
          onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={event => { event.preventDefault(); setDragging(false); if (!busy) pickFile(event.dataTransfer?.files?.[0] ?? null) }}
        >
          <input id="tx-file" ref={fileInput} type="file" className="tx-file-input" accept="video/*,audio/*,.mp4,.mov,.m4v,.webm,.mkv,.mp3,.m4a,.wav,.ogg,.opus" disabled={busy}
            onChange={event => pickFile(event.target.files?.[0] ?? null)} />
          <FileVideo size={22} aria-hidden="true" />
          {file
            ? <span className="tx-drop-main"><b>{file.name}</b><small>{(file.size / (1024 * 1024)).toFixed(1)} ميجا · اضغط لتغيير الملف</small></span>
            : <span className="tx-drop-main"><b>{t('اسحب الفيديو هنا أو اختَر من الجهاز')}</b><small>MP4 · MOV · WebM · MP3 — لحد ١٠٠ ميجا و{arabicDigits(Math.round(AUDIO_MAX_SECONDS / 60))} دقايق</small></span>}
        </label>
        <div className="tx-row tx-file-actions">
          <button type="button" className="tx-btn tx-btn-primary" onClick={() => void runFile()} disabled={busy || !file}>{busy ? t('شغّال…') : t('ابدأ التفريغ')}</button>
          {file && !busy && <button type="button" className="tx-btn tx-btn-quiet" onClick={() => pickFile(null)}>{t('شيل الملف')}</button>}
        </div>
        <p className="tx-hint">{t('الفيديو نفسه ما بيطلعش من جهازك: بنسحب منه مسار الصوت بس ونحوّله نص، والملف ما بيتخزن على السيرفر.')}</p>
      </>}

      {error && <p className="tx-error">{error}</p>}
      {fileError && <p className="tx-error">{fileError}</p>}
    </section>

    {(saved.length > 0 || savedState === 'error' || pending) && <section className="tx-card tx-saved">
      <div className="tx-card-head">
        <h2>{t('تفريغاتك المحفوظة')}</h2>
        <span>{saved.length ? `${saved.length.toLocaleString('en-US')} تفريغ` : ''}</span>
      </div>
      {pending && <div className="tx-pending">
        <span>{t('فيه تفريغ من مرة سابقة محفوظ على الجهاز ده ولسه ما اتحفظش على السيرفر.')}</span>
        <button type="button" className="tx-btn tx-btn-ghost" onClick={() => void persist(pending)}>{t('حفظ تاني')}</button>
      </div>}
      {savedState === 'error' && <p className="tx-empty">{t('معرفناش نجيب التفريغات من السيرفر دلوقتي. حدّث الصفحة وجرّب تاني.')}</p>}
      {savedState !== 'error' && saved.length === 0 && <p className="tx-empty">{t('لسه مفيش تفريغ محفوظ في المساحة دي. أول تفريغ بيتحفظ لوحده.')}</p>}
      <ul className="tx-saved-list">
        {saved.map(item => <li key={item.id} className={`tx-saved-row ${activeId === item.id ? 'is-active' : ''}`}>
          <div className="tx-saved-main">
            {/* العنوان هو رأس الكارت؛ اللينك بينزل سطر صغير تحته. */}
            {editingTitle === item.id
              ? <div className="tx-title-edit">
                  <input
                    autoFocus
                    value={titleDraft}
                    onChange={event => setTitleDraft(event.target.value)}
                    onKeyDown={event => {
                      if (event.key === 'Enter') { event.preventDefault(); void saveTitle(item) }
                      if (event.key === 'Escape') { event.preventDefault(); cancelTitleEdit() }
                    }}
                    aria-label={t('عنوان التفريغ')}
                    maxLength={140}
                  />
                  <button type="button" className="tx-btn tx-btn-primary" onClick={() => void saveTitle(item)} disabled={titleBusy}>{titleBusy ? 'بيتحفظ…' : 'حفظ'}</button>
                  <button type="button" className="tx-btn tx-btn-ghost" onClick={cancelTitleEdit} disabled={titleBusy}>{t('إلغاء')}</button>
                </div>
              : <div className="tx-title-row">
                  <button type="button" className="tx-saved-title" onClick={() => void openSaved(item.id)} disabled={openingId === item.id || busy}>
                    {item.title?.trim() || 'تفريغ محفوظ'}
                  </button>
                  <button type="button" className="tx-title-edit-btn" aria-label={`تعديل عنوان ${item.title || 'التفريغ'}`} title={t('تعديل العنوان')} onClick={() => startTitleEdit(item)} disabled={busy}>
                    <Pencil size={13} />
                  </button>
                </div>}
            {titleError[item.id] && <p className="tx-title-error">{titleError[item.id]}</p>}
            {/^https?:\/\//i.test(item.url)
              ? <a className="tx-saved-link" href={item.url} target="_blank" rel="noreferrer" dir="ltr">{item.url}</a>
              : item.url ? <span className="tx-saved-link" dir="ltr">{item.url}</span> : null}
            <span className="tx-saved-meta">
              {when(item.createdAt)}
              {item.duration ? ` · ${clock(item.duration)}` : ''}
              {` · ${item.chars.toLocaleString('en-US')} حرف`}
              {item.reels ? ` · ${item.reels.toLocaleString('en-US')} فكرة` : ''}
            </span>
          </div>
          <div className="tx-saved-actions">
            <button type="button" className="tx-btn tx-btn-ghost" onClick={() => void openSaved(item.id)} disabled={openingId === item.id || busy}>
              {openingId === item.id ? 'بيفتح…' : 'افتح'}
            </button>
            <button type="button" className="tx-btn tx-btn-quiet" aria-label={`حذف تفريغ ${item.url}`} title={t('حذف')} onClick={() => setDeleteId(item.id)} disabled={busy}>
              <Trash2 size={15} />
            </button>
          </div>
        </li>)}
      </ul>
    </section>}

    {(busy || chunks.length > 0) && <section className="tx-card">
      <div className="tx-progress-head">
        <strong>{phase === 'duration' ? (source === 'file' ? 'بنقرا الصوت من الملف…' : 'بنقرأ طول الفيديو…') : phase === 'summary' ? 'بنكتب الملخص وأفكار الـReels…' : `المقطع ${Math.min(chunks.filter(c => c.state === 'ok' || c.state === 'failed' || c.state === 'run').length + (chunks.some(c => c.state === 'run') ? 0 : 1), chunks.length)} من ${chunks.length}`}</strong>
        <span>{duration ? `${clock(duration)} إجمالي` : ''}</span>
      </div>
      <div className="tx-bar"><i style={{ width: `${chunks.length ? (chunks.filter(c => c.state === 'ok' || c.state === 'failed').length / chunks.length) * 100 : 0}%` }} /></div>
      {waitLeft > 0 && <p className="tx-wait">المقطع الجاي بعد {waitLeft} ثانية</p>}
      <ul className="tx-chunks">
        {chunks.map(c => <li key={c.index} className={`tx-chunk is-${c.state}`}>
          <span className="tx-chunk-range">{clock(c.start)} – {clock(c.end)}</span>
          <span className="tx-chunk-state">
            {c.state === 'wait' ? 'في الانتظار' : c.state === 'run' ? 'بيتفرّغ…' : c.state === 'ok' ? `${c.chars.toLocaleString('en-US')} حرف` : 'فشل — كمّلنا من غيره'}
          </span>
          {c.error && c.state === 'failed' && <span className="tx-chunk-error">{c.error}</span>}
        </li>)}
      </ul>
    </section>}

    {done && <div className="tx-results">
      {saveState !== 'idle' && <p className={`tx-save-note is-${saveState}`}>
        {saveState === 'saving' ? 'بنحفظ التفريغ في المساحة…' : saveState === 'saved' ? 'التفريغ اتحفظ في المساحة، وهتلاقيه في «تفريغاتك المحفوظة» من أي جهاز.' : saveNote}
        {saveState === 'failed' && <button type="button" className="tx-btn tx-btn-ghost" onClick={() => { if (lastPayload.current) void persist(lastPayload.current) }}>{t('حفظ تاني')}</button>}
      </p>}
      {failedCount > 0 && <p className="tx-note">فيه {failedCount} مقطع فشل بعد محاولتين. النص المعروض ناقص الجزء ده، وباقي المقاطع مكتملة.</p>}

      <div className="tx-genall">
        <button type="button" className="tx-btn tx-btn-primary" onClick={() => void runAll()} disabled={allState.running || coreBusy || busyShape !== null || !activeId}>
          {allState.running ? `بيتولّد… ${allState.done}/${allState.total}` : 'ولّد الكل'}
        </button>
        <span className="tx-genall-note">
          {allState.running
            ? `دلوقتي: ${allState.current}`
            : missingParts.length
              ? `ناقص: ${missingParts.join('، ')}`
              : 'كل الأجزاء موجودة'}
        </span>
      </div>

      {result && <section className="tx-card tx-dialect">
        <div className="tx-dialect-row">
          <label className="tx-dialect-field">
            <span>{t('لهجة التوليد')}</span>
            <select value={dialectChoice} onChange={event => setDialectChoice(event.target.value)} aria-label={t('لهجة التوليد')}>
              {dialectOptions(brandDialectCode ? dialectName(brandDialectCode) : 'مش محددة').map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
          <p className={`tx-dialect-note is-${resolvedDialect.source}`}>{sourceNote(resolvedDialect)}</p>
        </div>
        {detected && <p className="tx-dialect-hint">من التفريغ: لهجة {detected.label} ({detected.hits} كلمة دالة){detected.confident ? '' : ' — الإشارات مش قوية'}. القطع والأفكار بتتولّد باللهجة اللي فوق، وتقدر تغيّرها قبل أي توليد.</p>}
      </section>}

      <div className="tx-tabs" role="tablist">
        {TABS.map(item => <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={tab === item.id}
          className={`tx-tab ${tab === item.id ? 'is-active' : ''}`}
          onClick={() => setTab(item.id)}
        >
          {item.label}
          {item.generated && derived[item.id] ? <span className="tx-tab-mark" aria-hidden="true">✓</span> : null}
        </button>)}
      </div>

      {tab === 'transcript' && <section className="tx-card">
        <div className="tx-card-head"><h2>{t('النص الكامل')}</h2><span>{result.transcript.length.toLocaleString('en-US')} حرف</span></div>
        {editingTranscript
          ? <>
              <textarea className="tx-edit" dir="rtl" rows={14} value={draftTranscript} onChange={event => setDraftTranscript(event.target.value)} disabled={editBusy} aria-label={t('تعديل نص التفريغ')} />
              <div className="tx-derived-actions">
                <button type="button" className="tx-btn tx-btn-primary" onClick={() => void saveTranscriptEdit()} disabled={editBusy}>{editBusy ? 'بيتحفظ…' : 'حفظ التعديل'}</button>
                <button type="button" className="tx-btn tx-btn-ghost" onClick={cancelTranscriptEdit} disabled={editBusy}>{t('إلغاء')}</button>
              </div>
              {editError && <p className="tx-error">{editError}</p>}
            </>
          : <>
              <div className="tx-transcript" dir="rtl">{result.transcript}</div>
              <div className="tx-derived-actions">
                <button type="button" className="tx-btn tx-btn-primary" onClick={() => void fillFromTranscript()} disabled={fillBusy}>{fillBusy ? 'بعبّي الطلب…' : 'املا الطلب من التفريغ'}</button>
                <button type="button" className="tx-btn tx-btn-ghost" onClick={startTranscriptEdit}>{t('عدّل النص')}</button>
              </div>
              {fillError && <p className="tx-error">{fillError}</p>}
              <p className="tx-hint">{t('«املا الطلب» بيفتح الاستوديو بالنوع والمنصة والشكل والهدف، والنص بينزل في خانة «فكرة المحتوى» — تعدّله قبل التوليد.')}</p>
            </>}
      </section>}

      {tab === 'summary' && <section className="tx-card">
        <div className="tx-card-head"><h2>{t('الملخص')}</h2><span className={result.summary ? '' : 'tx-missing'}>{result.summary ? 'جاهز' : 'ناقص'}</span></div>
        {result.summary ? <p className="tx-summary">{result.summary}</p> : <p className="tx-empty">{t('الملخص ما جاش. الزر تحت بيعيد النداء على النص المحفوظ — مش على الفيديو.')}</p>}
        <div className="tx-derived-actions">
          <button type="button" className="tx-btn tx-btn-primary" onClick={() => void regenerateCore()} disabled={coreBusy || allState.running}>
            {coreBusy ? 'بيتولّد…' : result.summary ? 'أعد التوليد' : 'ولّد الملخص'}
          </button>
        </div>
        {coreError && <p className="tx-error">{coreError}</p>}
        <p className="tx-hint">{t('الملخص وأفكار ريل بيتولّدوا من نفس النداء، فلو واحد فيهم ناقص الزر بيجيب الاتنين.')}</p>
      </section>}

      {SHAPES.map(spec => tab === spec.id && <section className="tx-card" key={spec.id}>
        <div className="tx-card-head"><h2>{spec.label}</h2>
          <span className={derived[spec.id]?.ideas?.length ? '' : 'tx-missing'}>{derived[spec.id]?.ideas?.length ? `${arabicDigits(derived[spec.id].ideas!.length)} فكرة` : 'ناقص'}</span>
          {!!derived[spec.id]?.ideas?.length && <button type="button" className="tx-btn tx-btn-ghost" onClick={() => { void downloadIdeasDocx(spec.label, derived[spec.id].ideas!.map((idea, index) => ({ idea, body: derived[spec.id]?.pieces?.[String(index)]?.body, cta: derived[spec.id]?.pieces?.[String(index)]?.cta })), { brand: brand.brandName }) }}>{t('تنزيل كل الأفكار (Word)')}</button>}
          {!!derived[spec.id]?.ideas?.length && <button type="button" className="tx-btn tx-btn-quiet tx-clear" onClick={() => clearShape(spec.id)} disabled={busyShape !== null || allState.running}>{t('امسح اللي اتولد وابدأ من جديد')}</button>}
        </div>
        {spec.id === 'reel' && (() => {
          const base = reelTargetFor(result?.duration || 0, (result?.transcript || '').length)
          const value = reelTarget ?? base.seconds
          const basis = reelTarget != null
            ? 'اختيارك'
            : base.basis === 'duration'
              ? `افتراضي مقتبس من مدة الفيديو ${clock(result?.duration || 0)}`
              : 'افتراضي مقتبس من طول النص'
          return <div className="tx-reel-target">
            <label htmlFor="tx-reel-target">{t('طول الريل المستهدف')}</label>
            <select id="tx-reel-target" value={value} onChange={event => setReelTarget(Number(event.target.value))}>
              {REEL_TARGET_CHOICES.map(choice => <option key={choice.seconds} value={choice.seconds}>{choice.label}</option>)}
              {!REEL_TARGET_CHOICES.some(choice => choice.seconds === value) && <option value={value}>{minutesLabel(value)}</option>}
            </select>
            <span className="tx-reel-basis">{basis}</span>
          </div>
        })()}
        {!(derived[spec.id]?.ideas?.length) ? <>
          <p className="tx-empty">{spec.hint}. الأول بنجيب قايمة أفكار من التفريغ (نداء واحد)، وبعدها أنت تختار اللي يتولّد.</p>
          {!activeId && <p className="tx-note">{t('التفريغ لسه ما اتحفظش على السيرفر، والأفكار بتتحفظ معاه. جرّب «حفظ تاني» فوق الأول.')}</p>}
          <div className="tx-derived-actions">
            {/* أفكار الريل بتيجي من نفس نداء الملخص: مكالمة واحدة، نفس التكلفة. */}
            <button type="button" className="tx-btn tx-btn-primary"
              onClick={() => void (spec.id === 'reel' ? regenerateCore() : runIdeas(spec.id))}
              disabled={(spec.id === 'reel' ? coreBusy : busyShape !== null) || !activeId || allState.running}>
              {spec.id === 'reel'
                ? (coreBusy ? 'بيجيب أفكار…' : 'هات أفكار ريل')
                : (busyShape === `${spec.id}:ideas` ? 'بيجيب أفكار…' : shapeError[spec.id] ? 'حاول مرة أخرى' : `هات أفكار ${spec.label}`)}
            </button>
          </div>
          {shapeError[spec.id] && <p className="tx-error">{shapeError[spec.id]}</p>}
        </> : <>
          <ul className="tx-ideas">
            {derived[spec.id].ideas!.map((idea, index) => {
              const piece = derived[spec.id]?.pieces?.[String(index)]
              const rowKey = `${spec.id}:${index}`
              const open = !!openPiece[rowKey]
              const failed = pieceError[rowKey]
              // أي خطأ صورة على الصف ده أو على شريحة منه بيتعرض تحت الفكرة،
              // مش على مفتاح الشريحة اللي محدش بيراقبه.
              const imgFailed = Object.entries(imgError).find(([key]) => key === rowKey || key.startsWith(`${rowKey}#`))?.[1] || ''
              return <li key={`${spec.id}-${index}`} className={`tx-idea ${piece ? 'has-piece' : ''}`}>
                <div className="tx-idea-top">
                  <div className="tx-idea-main">
                    <b>{idea.title}</b>
                    {idea.angle && <span className="tx-idea-angle">{idea.angle}</span>}
                    {idea.hook && <span className="tx-idea-hook">{idea.hook}</span>}
                    {(idea.start || idea.end) && <span className="tx-idea-time">
                      {idea.seconds ? `${idea.seconds} ث · ` : ''}{idea.start} – {idea.end}
                    </span>}
                  </div>
                  <div className="tx-idea-btns">
                    <button type="button" className="tx-btn tx-btn-quiet" onClick={() => { void navigator.clipboard?.writeText(`${idea.hook || idea.title}${idea.angle ? `\n${idea.angle}` : ''}`) }}>{t('نسخ الفكرة')}</button>
                    <Link className="tx-btn tx-btn-ghost" to="/content-studio" onClick={() => sendToStudio({ title: idea.title, hook: idea.hook || '', angle: idea.angle || '', start: idea.start || '', end: idea.end || '', seconds: idea.seconds })}>{t('ابدأ منها في الاستوديو')}</Link>
                    {!piece && <button type="button" className="tx-btn tx-btn-ghost" onClick={() => void runIdea(spec.id, index)} disabled={busyShape !== null || allState.running}>
                      {busyShape === rowKey ? 'بيتولّد…' : failed ? 'حاول مرة أخرى' : 'ولّد'}
                    </button>}
                  </div>
                </div>
                {failed && <p className="tx-error tx-idea-error">{failed}</p>}
                {piece && <div className="tx-piece-row">
                  <div className="tx-piece-meta">
                    <span className="tx-piece-title">{piece.title || idea.title}</span>
                    <span className="tx-piece-count">{pieceSummary(piece)}</span>
                  </div>
                  <div className="tx-piece-actions">
                    <button type="button" className="tx-btn tx-btn-ghost" onClick={() => setOpenPiece(current => ({ ...current, [rowKey]: !current[rowKey] }))} aria-expanded={open}>
                      {open ? 'إخفاء' : 'عرض'}
                    </button>
                    {/* الريل سكريبت مالوش صورة: اللقطات بتتصوّر بكاميرا، مش بصورة مولّدة من نص. */}
                    {/* الكاروسيل بيتصوّر كله: صورة لكل شريحة، مش غلاف واحد. */}
                    {spec.id === 'carousel' && <button type="button" className="tx-btn tx-btn-ghost" onClick={() => void runAllSlides(spec.id, index)} disabled={imgBusy !== null || allState.running}>
                      {imgBusy && imgBusy.startsWith(`${rowKey}#`) ? 'بيتصوّر…' : slideCount(piece) > 1 ? `صور الشرائح (${slideCount(piece)})` : 'صورة'}
                    </button>}
                    {spec.id !== 'reel' && spec.id !== 'carousel' && <button type="button" className="tx-btn tx-btn-ghost" onClick={() => void runImage(spec.id, index)} disabled={imgBusy !== null || allState.running}>
                      {imgBusy === rowKey ? 'بيتصوّر…' : images[rowKey] ? 'صورة تانية' : 'صورة'}
                    </button>}
                    <button type="button" className="tx-btn tx-btn-ghost" onClick={() => { void navigator.clipboard?.writeText(shapeText(piece)) }}>{t('نسخ')}</button>
                    <button type="button" className="tx-btn tx-btn-ghost" onClick={() => { void downloadShapeDocx(piece, spec.label, { brand: brand.brandName, images: spec.id === 'carousel' ? Object.fromEntries(Object.entries(images).filter(([key]) => key.startsWith(`${rowKey}#`)).map(([key, value]) => [Number(key.split('#')[1]), value.composed])) : (images[rowKey] ? { 0: images[rowKey].composed } : {}) }) }}>{t('تنزيل Word')}</button>
                    {spec.id === 'reel'
                      ? <button type="button" className="tx-btn tx-btn-ghost" onClick={() => openReelInStudio(piece)}>{t('افتح السكريبت في الاستوديو')}</button>
                      : <Link className="tx-btn tx-btn-ghost" to="/content-studio" onClick={() => sendShapeToStudio(piece)}>{t('ابدأ منه في الاستوديو')}</Link>}
                    <button type="button" className="tx-btn tx-btn-ghost" onClick={() => void runIdea(spec.id, index)} disabled={busyShape !== null || allState.running}>
                      {busyShape === rowKey ? 'بيتولّد…' : failed ? 'حاول مرة أخرى' : 'أعد التوليد'}
                    </button>
                  </div>
                </div>}
                {imgFailed && <p className="tx-error tx-idea-error">{imgFailed}</p>}
                {piece && open && <div className="tx-idea-piece">
                  {spec.id === 'carousel' && <div className="tx-slides-actions">
                    <button type="button" className="tx-btn tx-btn-ghost" onClick={() => void runAllSlides(spec.id, index)} disabled={imgBusy !== null || allState.running}>
                      {imgBusy && imgBusy.startsWith(`${rowKey}#`) ? 'بيتصوّر…' : 'صور كل الشرائح'}
                    </button>
                    <span className="tx-slides-count">{slideCount(piece)} شريحة · {Object.keys(images).filter(key => key.startsWith(`${rowKey}#`)).length} صورة</span>
                  </div>}
                  <ShapeView
                    output={piece}
                    slideImages={spec.id === 'carousel'
                      ? Object.fromEntries(Object.entries(images).filter(([key]) => key.startsWith(`${rowKey}#`)).map(([key, value]) => [Number(key.split('#')[1]), value.composed]))
                      : undefined}
                    slideBusy={imgBusy && imgBusy.startsWith(`${rowKey}#`) ? Number(imgBusy.split('#')[1]) : null}
                    onSlideImage={spec.id === 'carousel' ? (slide: number) => void runImage(spec.id, index, slide) : undefined}
                    onSlideRemove={spec.id === 'carousel' ? (slide: number) => dropImage(`${rowKey}#${slide}`) : undefined}
                  />
                  {spec.id !== 'carousel' && spec.id !== 'reel' && images[rowKey] && <figure className="tx-image">
                    <img src={images[rowKey].composed} alt={`صورة ${spec.label}`} />
                    <figcaption>
                      <span>{aspectFor(spec.id).label} · {spec.label}</span>
                      <span className="tx-image-actions">
                        <button type="button" className="tx-btn tx-btn-ghost" onClick={() => downloadImage(images[rowKey].composed, `siyaq-${spec.id}-${index + 1}.jpg`)}>{t('تنزيل الصورة')}</button>
                        <button type="button" className="tx-btn tx-btn-ghost" onClick={() => downloadImage(images[rowKey].photo, `siyaq-${spec.id}-${index + 1}-photo.jpg`)}>{t('الصورة الأصلية')}</button>
                        <button type="button" className="tx-btn tx-btn-ghost" onClick={() => void runImage(spec.id, index)} disabled={imgBusy !== null}>{t('صورة تانية')}</button>
                        <button type="button" className="tx-btn tx-btn-ghost" onClick={() => dropImage(rowKey)}>{t('حذف الصورة')}</button>
                      </span>
                    </figcaption>
                  </figure>}
                </div>}
              </li>
            })}
          </ul>
          {shapeError[spec.id] && <p className="tx-error">{shapeError[spec.id]}</p>}
        </>}
      </section>)}
    </div>}

    {deleting && <Modal
      title={t('حذف تفريغ')}
      onClose={() => setDeleteId(null)}
      footer={<>
        <button className="button button-outline" onClick={() => setDeleteId(null)}>{t('إلغاء')}</button>
        <button className="button button-danger" onClick={() => void removeSaved(deleting.id)}>{t('حذف نهائي')}</button>
      </>}
    >
      <p>{t('هيتحذف التفريغ ده نهائيًا من المساحة: النص والملخص وأفكار الـReels. الحذف ما بيترجعش.')}</p>
      <p className="tx-saved-link" dir="ltr">{deleting.url}</p>
    </Modal>}
  </div>
}
