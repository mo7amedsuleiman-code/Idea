// The writer. One POST to the SIYAQ worker, whose contract is read from the
// SIYAQ_V4 repo (app.js builds the request, worker.js answers it):
//
//   POST <worker>
//   { text, tone, contentType, domain, tenant, entries[], limit }
//   -> { text, warnings[], issues[], review{passes,score,clean}, meta{} }
//
// CORS: the worker answers with Access-Control-Allow-Origin set to its
// ALLOWED_ORIGIN, which is the bare origin https://mo7amedsuleiman-code.github.io.
// A page served from /Idea/ on that host sends exactly that Origin header, so the
// call is allowed without touching Cloudflare.
//
// Everything here is one seam: when the worker is unreachable, times out or
// answers with an error, the caller falls back to the assembler and says so.

export const WORKER_URL = 'https://siyaq.mo7amedsuleiman.workers.dev'

export interface ModelEntry {
  original: string
  green: string
  white: string
  sector?: string
  fit?: string
  action?: string
  note?: string
  contentTypes?: string[]
  domains?: string[]
}

export interface ModelRequest {
  text: string
  tone: 'green' | 'white'
  /** The goal the person picked; absent means the writer decides. */
  goal?: string
  /** A framework the person chose by name. Null for now: none is offered. */
  framework?: string | null
  contentType: string
  domain: string
  tenant: string | null
  entries: ModelEntry[]
  limit: number
}

export interface ModelIssue {
  severity: string
  match: string
  why: string
  suggestion: string
}

export interface ModelReply {
  text: string
  warnings: string[]
  issues: ModelIssue[]
  review: { passes: number; score: number; clean: boolean }
  meta: Record<string, unknown>
}

export interface ModelCall {
  ok: boolean
  reply?: ModelReply
  error?: string
  status?: number
  ms: number
  request: ModelRequest
}

// The recorded reply is a real worker response, captured on 21 Dec 2026 from
// the deployed origin (gemini-3.5-flash-lite, 2.6s, review passes 2, score 75).
// It is replayed only to walk the whole pipeline without spending the free
// quota, and every surface that shows it says it is a recorded reply.
const RECORDED_REPLY: ModelReply = {
  "text": "محصول نوفمبر وصل، وكل فنجان وراه قصة مزرعة معروفة ☕️\n\nنحمص قهوتنا بدفعات صغيرة ما تتعدى ١٢ كجم، عشان يجيك التحميص طازج كل أسبوع.\n\nالخطوة الجاية عندك أنت… وش تحب يكون المحصول القادم؟\n\nشاركنا رأيك بالكومنت، وشوّف القهوة اللي تضبط صباحك.\n\n#أثر #قهوة_مختصة",
  "warnings": [
    "كلمة شوّف سليمة باللهجة السعودية ولا تعتبر شو الشامية",
    "أُبقي كما هو: شوّف"
  ],
  "issues": [
    {
      "severity": "high",
      "match": "شو",
      "why": "لهجة شامية",
      "suggestion": "وش / الحين / كذا / زين / عشان / كثير"
    }
  ],
  "review": {
    "passes": 2,
    "score": 75,
    "clean": false
  },
  "meta": {
    "provider": "recorded",
    "model": "gemini-3.5-flash-lite",
    "contentType": "social",
    "domain": "media",
    "register": "green",
    "selected": 3,
    "candidates": 3,
    "bankTotal": 3,
    "ms": 2585
  }
}

// The worker forwards the provider's error body. A 503 from the provider is the
// most common one on the free tier, and its raw JSON is unreadable in the UI, so
// it is turned into one short sentence.
const shortError = (message: string) => {
  const flat = message.replace(/\s+/g, ' ').trim()
  if (/UNAVAILABLE|high demand|overloaded|503/i.test(flat)) return 'المحرك مشغول الآن (٥٠٣ من المزوّد)'
  if (/quota|RESOURCE_EXHAUSTED|429/i.test(flat)) return 'حصة المحرك انتهت لهذا اليوم'
  return flat.length > 110 ? `${flat.slice(0, 107)}…` : flat
}

const stubOn = () => {
  if (typeof window === 'undefined') return false
  const flag = new URLSearchParams(window.location.search).get('stub')
  return flag === '1'
}

// The worker's own AI_TIMEOUT_MS is configured at 60000 ms, and a call carrying
// the full glossary has been seen to take 60s and more. A client timeout under
// that cuts the call before the writer answers, so the app fell back to its own
// rules and looked like the engine was broken. The wait here sits well above the
// worker's limit; the worker is the one that decides when to give up.
export const MODEL_TIMEOUT_MS = 120000

export interface CallOptions {
  /** The session token, when there is one. The writer answers either way; a
   *  session is what lets it name the framework it wrote with. */
  token?: string | null
  timeoutMs?: number
}

export async function callModel(request: ModelRequest, options: CallOptions = {}): Promise<ModelCall> {
  const started = Date.now()
  if (stubOn()) {
    await new Promise(r => setTimeout(r, 900))
    return { ok: true, reply: RECORDED_REPLY, ms: Date.now() - started, request }
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  // A visitor with no session still generates: the header is simply absent.
  if (options.token) headers.Authorization = `Bearer ${options.token}`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? MODEL_TIMEOUT_MS)
  try {
    const res = await fetch(WORKER_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify(request),
      signal: controller.signal,
    })
    const raw = await res.text()
    if (!res.ok) {
      let message = `HTTP ${res.status}`
      try {
        const parsed = JSON.parse(raw)
        if (parsed?.error) message = `${parsed.error}${parsed.details ? ` — ${parsed.details}` : ''}`
      } catch { /* keep the status line */ }
      return { ok: false, error: shortError(message), status: res.status, ms: Date.now() - started, request }
    }
    let data: Record<string, unknown>
    try { data = JSON.parse(raw) } catch { return { ok: false, error: 'رد غير مقروء من المحرك', status: res.status, ms: Date.now() - started, request } }
    const text = typeof data.text === 'string' ? data.text.trim() : ''
    if (!text) return { ok: false, error: 'المحرك رجع نصًا فارغًا', status: res.status, ms: Date.now() - started, request }
    const review = (data.review ?? {}) as { passes?: number; score?: number; clean?: boolean }
    return {
      ok: true,
      ms: Date.now() - started,
      request,
      reply: {
        text,
        warnings: Array.isArray(data.warnings) ? data.warnings.map(String) : [],
        issues: Array.isArray(data.issues) ? (data.issues as ModelIssue[]) : [],
        review: { passes: review.passes ?? 1, score: review.score ?? 0, clean: !!review.clean },
        meta: (data.meta ?? {}) as Record<string, unknown>,
      },
    }
  } catch (err) {
    const aborted = err instanceof DOMException && err.name === 'AbortError'
    return {
      ok: false,
      error: aborted ? 'انتهت مهلة المحرك' : 'تعذّر الوصول إلى المحرك (شبكة أو CORS)',
      ms: Date.now() - started,
      request,
    }
  } finally {
    clearTimeout(timer)
  }
}
