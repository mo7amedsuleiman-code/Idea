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
  /** The person's own brief, alone: what the model is asked to write. */
  request?: string
  /** هوية العلامة مقسومة طبقات؛ الوركر بيختار منها. */
  layers?: import('./layers').BrandLayers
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
  /** نصوص معتمدة من علامة العميل نفسه، تتبعت كأمثلة أسلوب. مش بتتبعت فاضية. */
  examples?: string[]
}

export interface ModelBriefReply {
  idea: string
  message: string
  objective: string
  points: string[]
  missing: string[]
  risks: string[]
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
  /** The writer's own review notes: short lines about what it did or left out. */
  notes: string[]
  /** How the writer read the request. Null when the worker did not send one. */
  brief: ModelBriefReply | null
  issues: ModelIssue[]
  review: { passes: number; score: number; clean: boolean }
  meta: Record<string, unknown>
}

export interface ModelCall {
  ok: boolean
  reply?: ModelReply
  error?: string
  /** The engine's free daily quota is spent: not a bug, and the screen waits. */
  quota?: boolean
  status?: number
  ms: number
  request: ModelRequest
}

// The worker forwards the provider's error body. A 503 from the provider is the
// most common one on the free tier, and its raw JSON is unreadable in the UI, so
// it is turned into one short sentence.
const shortError = (message: string) => {
  const flat = message.replace(/\s+/g, ' ').trim()
  if (/UNAVAILABLE|high demand|overloaded|503/i.test(flat)) return 'المحرك مشغول الآن (٥٠٣ من المزوّد)'
  if (/quota|RESOURCE_EXHAUSTED|429/i.test(flat)) return quotaMessage()
  return flat.length > 110 ? `${flat.slice(0, 107)}…` : flat
}

// The worker's own AI_TIMEOUT_MS is configured at 60000 ms, and a call carrying
// the full glossary has been seen to take 60s and more. A client timeout under
// that cuts the call before the writer answers, so the app fell back to its own
// rules and looked like the engine was broken. The wait here sits well above the
// worker's limit; the worker is the one that decides when to give up.
export const MODEL_TIMEOUT_MS = 120000

// الـworker بيبعت قراءة الطلب في brief. أي شكل غلط أو غياب الحقل بيرجع null،
// فالشاشة بتترسم زي ما هي مع وركر قديم.
const readBrief = (value: unknown): ModelBriefReply | null => {
  if (!value || typeof value !== 'object') return null
  const src = value as Record<string, unknown>
  const one = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const list = (v: unknown) => (Array.isArray(v) ? v.map(x => (typeof x === 'string' ? x.trim() : '')).filter(Boolean) : [])
  const brief: ModelBriefReply = {
    idea: one(src.idea),
    message: one(src.message),
    objective: one(src.objective),
    points: list(src.points),
    missing: list(src.missing),
    risks: list(src.risks),
  }
  const empty = !brief.idea && !brief.message && !brief.objective && !brief.points.length && !brief.missing.length && !brief.risks.length
  return empty ? null : brief
}

export interface CallOptions {
  /** The session token, when there is one. The writer answers either way; a
   *  session is what lets it name the framework it wrote with. */
  token?: string | null
  timeoutMs?: number
}

export async function callModel(request: ModelRequest, options: CallOptions = {}): Promise<ModelCall> {
  const started = Date.now()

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
      let gate = ''
      try {
        const parsed = JSON.parse(raw)
        if (parsed?.error) message = `${parsed.error}${parsed.details ? ` — ${parsed.details}` : ''}`
        if (typeof parsed?.gate === 'string') gate = parsed.gate
        if (typeof parsed?.message === 'string' && parsed.message.trim()) message = `${message} — ${parsed.message}`
      } catch { /* keep the status line */ }
      const quota = res.status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(message)
      if (quota) lastQuotaSentence = gate === 'ip_hourly' ? brakeMessage() : quotaMessage()
      return { ok: false, error: quota ? lastQuotaSentence : shortError(message), quota, status: res.status, ms: Date.now() - started, request }
    }
    let data: Record<string, unknown>
    try { data = JSON.parse(raw) } catch { return { ok: false, error: 'رد غير مقروء من المحرك', status: res.status, ms: Date.now() - started, request } }
    // The worker answers with a captured reply when its own engine did not run.
    // That is a failure here: a recorded text is never shown as a result.
    const meta = (data.meta ?? {}) as Record<string, unknown>
    if (meta.provider === 'recorded') {
      lastQuotaSentence = quotaMessage()
      return { ok: false, quota: true, error: lastQuotaSentence, status: res.status, ms: Date.now() - started, request }
    }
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
        notes: Array.isArray(data.notes) ? data.notes.map(String).filter(Boolean).slice(0, 5) : [],
        brief: readBrief(data.brief),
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


// The engine's free quota refills at midnight Pacific. The screen names that
// hour in the person's own timezone, so it reads right in summer and winter.
export function quotaResetAt(now: Date = new Date()): Date {
  const dayInLa = (date: Date) => new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date)
  const laMidnight = (day: string) => {
    const [year, month, date] = day.split('-').map(Number)
    // Los Angeles sits at UTC-8 or UTC-7: keep the hour that is exactly midnight there.
    for (let hour = 4; hour <= 12; hour += 1) {
      const candidate = new Date(Date.UTC(year, month - 1, date, hour, 0, 0))
      const shown = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit', hour12: false,
      }).format(candidate)
      if (shown === '00:00') return candidate
    }
    return new Date(Date.UTC(year, month - 1, date, 8, 0, 0))
  }
  const today = laMidnight(dayInLa(now))
  if (today.getTime() > now.getTime()) return today
  return laMidnight(dayInLa(new Date(today.getTime() + 24 * 60 * 60 * 1000)))
}

/** «١٠:٠٠ صباحًا» — the reset hour in the reader's own timezone. */
export function quotaResetLabel(now: Date = new Date()): string {
  const at = quotaResetAt(now)
  const parts = new Intl.DateTimeFormat('ar-EG', { timeZone: QUOTA_MESSAGE_TZ, hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(at)
  const hour = parts.find(part => part.type === 'hour')?.value ?? ''
  const minute = parts.find(part => part.type === 'minute')?.value ?? ''
  const localHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: QUOTA_MESSAGE_TZ, hour: '2-digit', hour12: false }).format(at))
  return `${hour}:${minute} ${localHour < 12 ? 'صباحًا' : 'مساءً'}`
}

/**
 * توقيت جملة الكوتة. الوركر بيحسب بنفس التوقيت ده بالظبط، فالرد والشاشة
 * بيقولوا نفس الجملة. لو السوق الأساسي اتغيّر، الرقم بيتغيّر في الاتنين مع بعض.
 */
export const QUOTA_MESSAGE_TZ = 'Africa/Cairo'

const arabicNumber = (value: number) => String(value).replace(/[0-9]/g, digit => '٠١٢٣٤٥٦٧٨٩'[Number(digit)])

/** «حصة المحرك خلصت. بترجع الساعة ١٠:٠٠ صباحًا.» — الوقت محسوب، مش مكتوب. */
export function quotaMessage(now: Date = new Date()): string {
  return `حصة المحرك خلصت. بترجع الساعة ${quotaResetLabel(now)}.`
}

/**
 * «الحد ساعة، ويرجع بعد ٢٣ دقيقة.» — فرامل الـIP بتتصفّر مع الساعة، فالباقي
 * بيتحسب من الساعة الحالية. أقل من دقيقة بتتقال «دقيقة»، مش «٠ دقيقة».
 */
export function brakeMessage(now: Date = new Date()): string {
  const left = 60 - now.getUTCMinutes()
  if (left <= 1) return 'الحد ساعة، ويرجع بعد دقيقة.'
  if (left === 2) return 'الحد ساعة، ويرجع بعد دقيقتين.'
  if (left <= 10) return `الحد ساعة، ويرجع بعد ${arabicNumber(left)} دقائق.`
  return `الحد ساعة، ويرجع بعد ${arabicNumber(left)} دقيقة.`
}

/**
 * آخر جملة كوتة قالها الرد نفسه (كوتة المحرك أو فرامل الـIP). الشاشة بتعرضها
 * زي ما هي، فاللي في الـAPI واللي على الشاشة جملة واحدة.
 */
let lastQuotaSentence = ''
export const lastQuotaSentenceText = (): string => lastQuotaSentence || quotaMessage()
