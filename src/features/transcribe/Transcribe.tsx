import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Trash2 } from 'lucide-react'
import { useSession } from '../../lib/session'
import { apiCall } from '../../lib/api'
import { Modal } from '../brand/parts'
import {
  deleteTranscript, getTranscript, listTranscripts, readPending, saveTranscript, writePending,
  type ReelIdea, type TranscriptSummary,
} from '../../lib/transcripts'
import './transcribe.css'

// تفريغ فيديو YouTube: لينك واحد، والنص الكامل والملخص وأفكار الـReels.
// التقسيم في المتصفح مش في الـWorker: كل مقطع ١٥ دقيقة بيتنادى لوحده، فمفيش
// طلب واحد بيفضل مفتوح دقايق. الطول بنقراه من مشغّل YouTube نفسه، من غير أي
// مفتاح API ومن غير ما نطلب من المستخدم يكتبه.

const CHUNK_SECONDS = 900
const PACE_MS = 60_000
const MAX_SECONDS = 3 * 60 * 60

type ChunkState = { index: number; start: number; end: number; state: 'wait' | 'run' | 'ok' | 'failed'; chars: number; error?: string }
type Reel = { title: string; hook: string; angle: string; start: string; end: string }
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

type SavePayload = { url: string; videoId: string; duration: number; transcript: string; summary: string; reels: ReelIdea[]; failedChunks: number }

export function Transcribe() {
  const { token, activeWorkspace } = useSession()
  const workspaceId = activeWorkspace?.id ?? ''
  const [link, setLink] = useState('')
  const [phase, setPhase] = useState<'idle' | 'duration' | 'running' | 'summary' | 'done'>('idle')
  const [chunks, setChunks] = useState<ChunkState[]>([])
  const [duration, setDuration] = useState(0)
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
      const res = await saveTranscript(token, workspaceId, payload)
      writePending(null)
      setActiveId(typeof res.id === 'string' ? res.id : null)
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
      const res = await apiCall<{ summary?: string; reels?: Reel[] }>('/api/transcribe', { text: transcript.slice(0, 120000) }, { token: token ?? undefined, timeoutMs: 120000 })
      summary = String(res?.summary || '')
      reels = Array.isArray(res?.reels) ? res.reels : []
    } catch (err) {
      summary = ''
      reels = []
      setError(`النص جاهز، لكن الملخص ما جاش: ${err instanceof Error ? err.message : 'خطأ غير متوقع'}`)
    }
    setResult({ transcript, summary, reels, chunks, duration: total })
    setPhase('done')
    void persist({ url: `https://www.youtube.com/watch?v=${videoId}`, videoId, duration: total, transcript, summary, reels, failedChunks: failedTotal })
  }

  const sendToStudio = (reel: Reel) => {
    try {
      localStorage.setItem('siyaq.transcribe.reel', JSON.stringify({ ...reel, at: Date.now() }))
    } catch { /* private mode: the link still works */ }
  }

  const busy = phase === 'duration' || phase === 'running' || phase === 'summary'
  const pending = readPending()
  const deleting = deleteId ? saved.find(item => item.id === deleteId) : undefined
  const done = phase === 'done' && result
  const failedCount = (result?.chunks || chunks).filter(c => c.state === 'failed').length

  return <div className="tx-page">
    <header className="tx-head">
      <span className="tx-eyebrow">تفريغ فيديو</span>
      <h1>فيديو YouTube واحد، ونص كامل وملخص وأفكار Reels</h1>
      <p>الصق لينك الفيديو. بنقرأ طوله من المشغّل، وبنفرّغه على مقاطع ١٥ دقيقة، وبعدين نطلع الملخص وأفكار الـReels من النص.</p>
    </header>

    <section className="tx-card tx-input">
      <label htmlFor="tx-link">لينك الفيديو</label>
      <div className="tx-row">
        <input id="tx-link" value={link} onChange={e => setLink(e.target.value)} placeholder="https://youtu.be/…" disabled={busy} dir="ltr" />
        <button type="button" className="tx-btn tx-btn-primary" onClick={run} disabled={busy || !link.trim()}>{busy ? 'شغّال…' : 'ابدأ التفريغ'}</button>
      </div>
      <p className="tx-hint">حتى ساعة واحدة: أربع مقاطع، بين كل مقطع دقيقة انتظار عشان حصة المحرك.</p>
      {error && <p className="tx-error">{error}</p>}
    </section>

    {(saved.length > 0 || savedState === 'error' || pending) && <section className="tx-card tx-saved">
      <div className="tx-card-head">
        <h2>تفريغاتك المحفوظة</h2>
        <span>{saved.length ? `${saved.length.toLocaleString('en-US')} تفريغ` : ''}</span>
      </div>
      {pending && <div className="tx-pending">
        <span>فيه تفريغ من مرة سابقة محفوظ على الجهاز ده ولسه ما اتحفظش على السيرفر.</span>
        <button type="button" className="tx-btn tx-btn-ghost" onClick={() => void persist(pending)}>حفظ تاني</button>
      </div>}
      {savedState === 'error' && <p className="tx-empty">معرفناش نجيب التفريغات من السيرفر دلوقتي. حدّث الصفحة وجرّب تاني.</p>}
      {savedState !== 'error' && saved.length === 0 && <p className="tx-empty">لسه مفيش تفريغ محفوظ في المساحة دي. أول تفريغ بيتحفظ لوحده.</p>}
      <ul className="tx-saved-list">
        {saved.map(item => <li key={item.id} className={`tx-saved-row ${activeId === item.id ? 'is-active' : ''}`}>
          <div className="tx-saved-main">
            <a className="tx-saved-link" href={item.url} target="_blank" rel="noreferrer" dir="ltr">{item.url}</a>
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
            <button type="button" className="tx-btn tx-btn-quiet" aria-label={`حذف تفريغ ${item.url}`} title="حذف" onClick={() => setDeleteId(item.id)} disabled={busy}>
              <Trash2 size={15} />
            </button>
          </div>
        </li>)}
      </ul>
    </section>}

    {(busy || chunks.length > 0) && <section className="tx-card">
      <div className="tx-progress-head">
        <strong>{phase === 'duration' ? 'بنقرأ طول الفيديو…' : phase === 'summary' ? 'بنكتب الملخص وأفكار الـReels…' : `المقطع ${Math.min(chunks.filter(c => c.state === 'ok' || c.state === 'failed' || c.state === 'run').length + (chunks.some(c => c.state === 'run') ? 0 : 1), chunks.length)} من ${chunks.length}`}</strong>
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
        {saveState === 'failed' && <button type="button" className="tx-btn tx-btn-ghost" onClick={() => { if (lastPayload.current) void persist(lastPayload.current) }}>حفظ تاني</button>}
      </p>}
      {failedCount > 0 && <p className="tx-note">فيه {failedCount} مقطع فشل بعد محاولتين. النص المعروض ناقص الجزء ده، وباقي المقاطع مكتملة.</p>}

      <section className="tx-card">
        <div className="tx-card-head"><h2>النص الكامل</h2><span>{result.transcript.length.toLocaleString('en-US')} حرف</span></div>
        <div className="tx-transcript" dir="rtl">{result.transcript}</div>
      </section>

      <section className="tx-card">
        <div className="tx-card-head"><h2>الملخص</h2></div>
        {result.summary ? <p className="tx-summary">{result.summary}</p> : <p className="tx-empty">الملخص ما جاش. النص محفوظ وفوق.</p>}
      </section>

      <section className="tx-card">
        <div className="tx-card-head"><h2>أفكار Reels</h2><span>{result.reels.length} فكرة</span></div>
        {result.reels.length === 0 ? <p className="tx-empty">مفيش أفكار اتطلعت من النص ده.</p> : <ul className="tx-reels">
          {result.reels.map((reel, i) => <li key={`${reel.title}-${i}`}>
            <div className="tx-reel-top">
              <b>{reel.title}</b>
              <span className="tx-reel-time">{reel.start} – {reel.end}</span>
            </div>
            <p className="tx-reel-hook">{reel.hook}</p>
            <p className="tx-reel-angle">{reel.angle}</p>
            <div className="tx-reel-actions">
              <Link className="tx-btn tx-btn-ghost" to="/content-studio" onClick={() => sendToStudio(reel)}>ابدأ منها في الاستوديو</Link>
              <button type="button" className="tx-btn tx-btn-quiet" onClick={() => { void navigator.clipboard?.writeText(`${reel.hook}\n${reel.angle}`) }}>نسخ الفكرة</button>
            </div>
          </li>)}
        </ul>}
      </section>
    </div>}

    {deleting && <Modal
      title="حذف تفريغ"
      onClose={() => setDeleteId(null)}
      footer={<>
        <button className="button button-outline" onClick={() => setDeleteId(null)}>إلغاء</button>
        <button className="button button-danger" onClick={() => void removeSaved(deleting.id)}>حذف نهائي</button>
      </>}
    >
      <p>هيتحذف التفريغ ده نهائيًا من المساحة: النص والملخص وأفكار الـReels. الحذف ما بيترجعش.</p>
      <p className="tx-saved-link" dir="ltr">{deleting.url}</p>
    </Modal>}
  </div>
}
