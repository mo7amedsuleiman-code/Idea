// The one door to the worker's /api/* routes.
//
// The worker answers POST with JSON and reports a failure as { error, message }
// with an HTTP status. Everything that talks to it goes through apiCall, so the
// session token is attached in exactly one place and every failure reaches the
// screen as an ApiError carrying a sentence a person can read.
//
// The base is the same worker the writer already calls. VITE_API_BASE exists so
// a local mock can stand in while building, without touching the real one.

import { WORKER_URL } from '../features/content/model'

const override = (import.meta.env.VITE_API_BASE as string | undefined)?.trim()
export const API_BASE = (override && override.replace(/\/+$/, '')) || WORKER_URL

export class ApiError extends Error {
  code: string
  status: number
  retryAfter?: number
  // The parsed body of a failed response, for the routes whose failure carries
  // data the screen needs: a workspace conflict sends the server's own copy.
  body?: Record<string, unknown>
  constructor(code: string, message: string, status = 0, retryAfter?: number, body?: Record<string, unknown>) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.retryAfter = retryAfter
    this.body = body
  }
}

// The worker's own messages are written in the voice of the dashboard, so a
// known code is mapped here and anything else falls back to what it sent.
const ARABIC: Record<string, string> = {
  network: 'تعذّر الوصول إلى السيرفر. تحقّق من الاتصال ثم حاول مرة أخرى.',
  timeout: 'تأخر السيرفر في الرد. حاول مرة أخرى.',
  bad_json: 'تعذّر قراءة رد السيرفر. حاول مرة أخرى.',
  server_error: 'حدث خطأ غير متوقع. حاول بعد قليل.',
  not_found: 'هذا المسار غير متاح.',
  method_not_allowed: 'هذا المسار غير متاح.',
  bad_email: 'صيغة البريد الإلكتروني غير صحيحة.',
  bad_secret: 'تعذّر تجهيز كلمة المرور في هذا المتصفح. حدّث الصفحة وحاول مرة أخرى.',
  bad_name: 'الاسم أطول من المسموح.',
  bad_workspace_name: 'اسم مساحة العمل أطول من المسموح.',
  email_taken: 'هذا البريد له حساب بالفعل. سجّل الدخول بدلًا من إنشاء حساب جديد.',
  invite_required: 'التسجيل بالدعوة حاليًا. اكتب كود الدعوة.',
  invite_invalid: 'كود الدعوة غير موجود. راجع الكود.',
  invite_used: 'هذا الكود استُخدم بالكامل.',
  invite_disabled: 'هذا الكود متوقف.',
  invite_expired: 'انتهت صلاحية هذا الكود.',
  bad_credentials: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  too_many_attempts: 'محاولات كثيرة في وقت قصير. حاول بعد قليل.',
  account_disabled: 'هذا الحساب متوقف.',
  no_token: 'انتهت الجلسة. سجّل الدخول من جديد.',
  bad_token: 'انتهت الجلسة. سجّل الدخول من جديد.',
  expired: 'انتهت الجلسة. سجّل الدخول من جديد.',
  no_pepper: 'السيرفر غير جاهز للحسابات الآن. حاول بعد قليل.',
  no_db_binding: 'السيرفر غير جاهز للحسابات الآن. حاول بعد قليل.',
  schema_missing: 'السيرفر غير جاهز للحسابات الآن. حاول بعد قليل.',
  conflict: 'هناك نسخة أحدث على السيرفر. نسختك على هذا الجهاز محفوظة.',
  not_member: 'مساحة العمل هذه ليست لحسابك.',
  read_only: 'دورك في هذه المساحة للقراءة فقط.',
  bad_workspace: 'لم تُحدَّد مساحة العمل.',
  bad_data: 'تعذّر تجهيز نسخة المساحة للرفع.',
  bad_rev: 'رقم إصدار المساحة غير صحيح.',
  doc_too_large: 'حجم المساحة تجاوز الحد المسموح على السيرفر.',
}

export const messageFor = (code: string, fallback?: string) =>
  ARABIC[code] || (fallback && fallback.trim()) || 'حدث خطأ غير متوقع. حاول مرة أخرى.'

export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err
  const text = err instanceof Error ? err.message : ''
  if (text === 'webcrypto_unavailable') return new ApiError('bad_secret', ARABIC.bad_secret, 0)
  return new ApiError('unknown', 'حدث خطأ غير متوقع. حاول مرة أخرى.', 0)
}

export interface CallOptions {
  token?: string | null
  method?: 'POST' | 'GET'
  timeoutMs?: number
}

export interface ExtractedFieldRow {
  key: string
  label: string
  value: string
  quote: string
  confidence: number
}

/** One document, one extraction call. The worker asks the writer for fields. */
export const extractFields = (token: string, text: string, name: string) =>
  apiCall<{ fields?: ExtractedFieldRow[]; clipped?: boolean }>('/api/extract', { text, name }, { token, timeoutMs: 90000 })

/**
 * طلب مساعدة في هوية العلامة. مش اشتراك ومش تنفيذ محتوى: طلب لوحده بيدخل طابور
 * الأدمن، ومعه اسم العلامة والحساب، والأدمن بيوصله تنبيه بالبريد. مفيش سعر ولا
 * مدة هنا — دول بيتقالوا للمستخدم في المكالمة.
 */
export const requestIdentityHelp = (token: string, workspaceId: string, note: string, currency: 'EGP' | 'USD') =>
  apiCall<{ ok?: boolean; state?: string; brand?: string; price?: string; amount?: number; currency?: string }>(
    '/api/identity/request', { workspaceId, note, currency }, { token, timeoutMs: 30000 })

export interface AdminIdentityRequest {
  id: string
  workspaceId: string
  brandName: string
  email: string | null
  ownerName: string | null
  note: string
  priceAmount: number | null
  priceCurrency: string | null
  priceLabel: string
  state: 'new' | 'in_progress' | 'done' | string
  requestedAt: string | null
  updatedAt: string | null
}

export const adminIdentityRequests = (token: string) =>
  apiCall<{ requests?: AdminIdentityRequest[]; count?: number }>('/api/admin/identity-requests', undefined, { token, method: 'GET' })

export const adminIdentityUpdate = (token: string, id: string, state: string) =>
  apiCall<{ ok?: boolean }>('/api/admin/identity/update', { id, state }, { token })

export async function apiCall<T>(path: string, body?: unknown, options: CallOptions = {}): Promise<T> {
  const method = options.method ?? 'POST'
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (options.token) headers.Authorization = `Bearer ${options.token}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 20000)

  let res: Response
  try {
    res = await fetch(API_BASE + path, {
      method,
      headers,
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
      signal: controller.signal,
    })
  } catch (err) {
    clearTimeout(timer)
    const aborted = err instanceof DOMException && err.name === 'AbortError'
    const code = aborted ? 'timeout' : 'network'
    throw new ApiError(code, messageFor(code), 0)
  }
  clearTimeout(timer)

  const raw = await res.text()
  let data: Record<string, unknown> = {}
  if (raw.trim()) {
    try { data = JSON.parse(raw) as Record<string, unknown> }
    catch { if (res.ok) throw new ApiError('bad_json', messageFor('bad_json'), res.status) }
  }
  if (!res.ok) {
    const code = typeof data.error === 'string' ? data.error : `http_${res.status}`
    const retryAfter = typeof data.retryAfter === 'number' ? data.retryAfter : undefined
    const sent = typeof data.message === 'string' ? data.message : undefined
    throw new ApiError(code, messageFor(code, sent), res.status, retryAfter, data)
  }
  return data as T
}
