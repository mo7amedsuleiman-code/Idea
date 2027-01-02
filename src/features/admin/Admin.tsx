import { t as tr } from '../../i18n'
import { PRODUCT } from '../../data/product'
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Copy, MessageCircle, Plus, RefreshCw, ShieldCheck, Ticket, Users } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { ApiError, adminIdentityRequests, adminIdentityUpdate, apiCall, messageFor, type AdminIdentityRequest } from '../../lib/api'
import { useSession } from '../../lib/session'
import { formatWhen } from '../../data/content'
import { arabicDigits } from '../../data/brand'
import { ALL_PLANS, APP_PLANS, MANAGED_BADGE_LABEL, MANAGED_PLANS, UNKNOWN_PLAN_LABEL, isManagedPlan, planById, planName } from '../plan'

// One page, for the platform owner only: every account, its workspace, its
// plan, its state. The worker decides who may open it (a session whose email is
// ADMIN_EMAIL); this screen just shows what the worker answered, and it never
// asks for a workspace document, so no customer content passes through here.
//
// It also stands on its own: its shell carries the platform's name and a way
// out, and nothing of a brand — no sidebar, no workspace switcher, no content
// links. Opening a brand's page is one quiet link, not the frame around it.

interface AdminAccount {
  workspaceId: string
  workspaceName: string
  plan: string | null
  /** null = العمود مش موجود على السيرفر، يعني مش عارفين — مش «self-serve». */
  accountKind: string | null
  createdAt: string
  updatedAt: string
  userId: string | null
  email: string | null
  ownerName: string | null
  phone: string | null
  disabled: boolean
  userCreatedAt: string | null
  /** عدد القطع من مستند المساحة. null = لسه مفيش مستند. */
  pieces?: number | null
  /** حد المنشورات المخصص لهذه المساحة. null = ماشية على حد الباقة. */
  postsLimit?: number | null
  /** وقت آخر تصفير لعدّ الشهر. null = ما اتصفّرش. */
  postsResetAt?: string | null
  /** قطع الشهر الحالي من مستند المساحة (بعرض القاهرة). null = مفيش مستند. */
  postsThisMonth?: number | null
  versions?: number | null
  savedAt?: string | null
  savedBy?: string | null
  members?: number | null
}

const UNKNOWN = 'غير معروف'


interface AdminInvite {
  code: string
  uses: number
  maxUses: number
  disabled: boolean
  expiresAt: string | null
  note: string
  createdAt: string | null
  status: 'active' | 'used' | 'disabled' | 'expired'
}

const inviteStatusLabel: Record<AdminInvite['status'], string> = {
  active: 'شغال',
  used: 'مستخدم',
  disabled: 'متوقف',
  expired: 'منتهي',
}

// قيد مراجعة سياق (كان «طابور التنفيذ»): طلبات كل العلامات في مكان واحد. السيرفر بيرجّع صفًا لكل طلب
// من فهرسه، والفهرس بيتبني من مستندات المساحات نفسها.
interface AdminExecutionRequest {
  workspaceId: string
  workspaceName: string
  email: string | null
  ownerName: string | null
  phone: string | null
  pieceId: string
  title: string
  kind: string
  state: 'requested' | 'in_progress' | 'delivered'
  requestedAt: string | null
  deliverableName: string | null
  /** ملاحظة العميل مع طلب التعديل — هي سبب الطلب. */
  note: string | null
  updatedAt: string | null
}

// طلبات الاشتراك: مفيش دفع إلكتروني — الأدمن بيتواصل، بيكتب تعليمات الدفع،
// وبيفعّل الباقة بنفس منطق التفعيل الموجود.
interface AdminPlanRequest {
  id: string
  workspaceId: string
  workspaceName: string
  email: string | null
  phone: string | null
  plan: string
  planLabel: string
  planPrice: string
  ownerName: string | null
  state: 'new' | 'contacted' | 'activated'
  note: string
  requestedBy: string | null
  createdAt: string | null
  updatedAt: string | null
}

const identityStateLabel = (state: string) =>
  ({ new: 'جديد', in_progress: 'بيتشتغل عليه', done: 'خلص' } as Record<string, string>)[state] || UNKNOWN

const planRequestStateLabel: Record<AdminPlanRequest['state'], string> = {
  new: 'جديد',
  contacted: 'تم التواصل',
  activated: 'مفعّل',
}
const planRequestTone = (state: AdminPlanRequest['state']) =>
  state === 'activated' ? 'success' : state === 'contacted' ? 'info' : 'warning'

const executionKindLabel: Record<string, string> = { design: 'تصميم', motion: 'تحريك', publish: 'نشر', edit: 'تعديل من الفريق' }
const executionStateLabel: Record<AdminExecutionRequest['state'], string> = {
  requested: 'بانتظار البدء',
  in_progress: 'قيد التنفيذ',
  delivered: 'تم التسليم',
}
const executionTone = (state: string) =>
  state === 'delivered' ? 'success' : state === 'in_progress' ? 'info' : 'warning'
const requestKey = (request: AdminExecutionRequest) => `${request.workspaceId}::${request.pieceId}`

// رقم واتساب جاهز للضغط: wa.me بالرقم من غير علامة +. لو مفيش رقم، مفيش أيقونة.
const whatsappHref = (phone: string) => `https://wa.me/${phone.replace(/[^0-9]/g, '')}`

// رسالة الاشتراك: تحية باسم العميل، الباقة والمبلغ، تعليمات الدفع، والتوقيع.
const planWhatsappMessage = (request: AdminPlanRequest, fallback: string) => {
  const instructions = (request.note || '').trim() || fallback.trim()
  return [
    `أهلاً ${request.ownerName || request.workspaceName || ''}،`,
    `طلب اشتراك باقة «${request.planLabel || request.plan}»${request.planPrice ? ` — ${request.planPrice}` : ''} في {PRODUCT.name} وصلنا.`,
    instructions ? instructions : '',
    `فريق ${PRODUCT.name}`,
  ].filter(line => line !== '').join('\n')
}

const whatsappWithText = (phone: string, text: string) =>
  `https://wa.me/${phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(text)}`

function PhoneActions({ phone, onCopied }: { phone: string | null; onCopied: (phone: string) => void }) {
  if (!phone) return null
  return <span className="phone-actions">
    <a className="icon-button" href={whatsappHref(phone)} target="_blank" rel="noreferrer" aria-label={`واتساب ${phone}`} title={tr('افتح واتساب')}>
      <MessageCircle size={15} />
    </a>
    <button className="icon-button" onClick={() => onCopied(phone)} aria-label={`نسخ ${phone}`} title={tr('انسخ الرقم')}>
      <Copy size={14} />
    </button>
  </span>
}

const inviteTone = (status: AdminInvite['status']) =>
  status === 'active' ? 'success' : status === 'used' ? 'info' : status === 'expired' ? 'warning' : 'danger'

const asApiError = (err: unknown) => (err instanceof ApiError ? err : null)

export function Admin() {
  const { token, signOut, signedIn } = useSession()
  const navigate = useNavigate()
  const [accounts, setAccounts] = useState<AdminAccount[]>([])
  const [loading, setLoading] = useState(true)
  const [forbidden, setForbidden] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState('')
  // مسودة الحد المخصص لكل مساحة: الخانة بتتكتب فيها القيمة قبل الحفظ.
  const [limitDrafts, setLimitDrafts] = useState<Record<string, string>>({})
  // صف تعديل الحد المفتوح: مساحة واحدة في المرة، والصف بيتفتح تحت حسابها.
  const [limitOpen, setLimitOpen] = useState<string | null>(null)
  // Invite codes: the other half of the invite-gated signup. The worker makes
  // them; this screen is the only place that asks it to.
  const [invites, setInvites] = useState<AdminInvite[]>([])
  const [invitesLoading, setInvitesLoading] = useState(true)
  const [invitesError, setInvitesError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [count, setCount] = useState('1')
  const [maxUses, setMaxUses] = useState('1')
  const [expires, setExpires] = useState('')
  const [note, setNote] = useState('')
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<string[]>([])
  const [copied, setCopied] = useState('')
  const [copiedPhone, setCopiedPhone] = useState('')
  const [queue, setQueue] = useState<AdminExecutionRequest[]>([])
  const [queueLoading, setQueueLoading] = useState(true)
  const [queueError, setQueueError] = useState('')
  const [queueNotice, setQueueNotice] = useState('')
  const [queueFilter, setQueueFilter] = useState<'all' | AdminExecutionRequest['state']>('all')
  const [openRequest, setOpenRequest] = useState('')
  const [queueBusy, setQueueBusy] = useState('')
  const [planRequests, setPlanRequests] = useState<AdminPlanRequest[]>([])
  const [planRequestsLoading, setPlanRequestsLoading] = useState(true)
  const [planRequestsError, setPlanRequestsError] = useState('')
  const [planRequestsNotice, setPlanRequestsNotice] = useState('')
  const [openPlanRequest, setOpenPlanRequest] = useState('')
  // سجل الباقات: كل طلب وكل تفعيل، مش الطلبات المفتوحة بس.
  const [planLogFilter, setPlanLogFilter] = useState<'all' | 'open'>('all')
  const [planNoteDraft, setPlanNoteDraft] = useState('')
  const [planReqBusy, setPlanReqBusy] = useState('')
  const [defaultInstructions, setDefaultInstructions] = useState('')
  const [instructionsDraft, setInstructionsDraft] = useState('')
  const [instructionsBusy, setInstructionsBusy] = useState(false)
  const [instructionsNotice, setInstructionsNotice] = useState('')
  const [planMsgCopied, setPlanMsgCopied] = useState('')

  const copyPhone = (phone: string) => {
    void navigator.clipboard?.writeText(phone).then(() => {
      setCopiedPhone(phone)
      setTimeout(() => setCopiedPhone(''), 1500)
    }).catch(() => setCopiedPhone(''))
  }

  const load = useCallback(async () => {
    if (!token) return
    setLoading(true)
    setError('')
    try {
      const res = await apiCall<{ accounts?: AdminAccount[] }>('/api/admin/accounts', {}, { token })
      setAccounts(Array.isArray(res.accounts) ? res.accounts : [])
      setForbidden(false)
    } catch (err) {
      const api = asApiError(err)
      if (api && (api.status === 403 || api.code === 'not_admin')) {
        setForbidden(true)
        setAccounts([])
      } else {
        setError(api ? api.message : messageFor('unknown'))
      }
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => { void load() }, [load])

  // A worker without the invites route answers 404, and one without the table
  // answers 503: both are said in the person's own words, not as a raw code.
  const invitesMessage = (err: unknown) => {
    const api = asApiError(err)
    if (!api) return messageFor('unknown')
    if (api.code === 'invites_table_missing') return 'جدول الدعوات لسه مش موجود — نفّذ siyaq-invites.sql في D1.'
    if (api.status === 404) return 'مسار الدعوات لسه مش على الـworker — انشر نسخة الـworker الجديدة.'
    if (api.status === 403 || api.code === 'not_admin') return 'الحساب الده مش مصرّح له يعمل أكواد دعوة.'
    return api.message
  }

  const loadInvites = useCallback(async () => {
    if (!token) return
    setInvitesLoading(true)
    setInvitesError('')
    try {
      const res = await apiCall<{ invites?: AdminInvite[] }>('/api/admin/invites', undefined, { token, method: 'GET' })
      setInvites(Array.isArray(res.invites) ? res.invites : [])
    } catch (err) {
      setInvitesError(invitesMessage(err))
      setInvites([])
    } finally {
      setInvitesLoading(false)
    }
  }, [token])

  useEffect(() => { void loadInvites() }, [loadInvites])

  // A worker that does not have the queue route answers 404, and that is said
  // plainly instead of showing an empty queue that looks like "no requests".
  const queueMessage = (err: unknown) => {
    const api = asApiError(err)
    if (!api) return messageFor('unknown')
    if (api.status === 404) return 'مسار الطابور لسه مش على الـworker — انشر نسخة الـworker الجديدة.'
    if (api.status === 403 || api.code === 'not_admin') return `الحساب الده مش مصرّح له يشوف «قيد مراجعة ${PRODUCT.name}».`
    return api.message
  }

  const loadQueue = useCallback(async () => {
    if (!token) return
    setQueueLoading(true)
    setQueueError('')
    try {
      const res = await apiCall<{ requests?: AdminExecutionRequest[] }>('/api/admin/execution-queue', undefined, { token, method: 'GET' })
      setQueue(Array.isArray(res.requests) ? res.requests : [])
    } catch (err) {
      setQueueError(queueMessage(err))
      setQueue([])
    } finally {
      setQueueLoading(false)
    }
  }, [token])

  useEffect(() => { void loadQueue() }, [loadQueue])

  // طلبات مساعدة الهوية: طابور لوحده جانب «قيد مراجعة سياق»، بنفس الشكل.
  const [identityRequests, setIdentityRequests] = useState<AdminIdentityRequest[]>([])
  const [identityLoading, setIdentityLoading] = useState(true)
  const [identityError, setIdentityError] = useState('')
  const [identityBusy, setIdentityBusy] = useState('')

  const loadIdentity = useCallback(async () => {
    if (!token) return
    setIdentityLoading(true)
    setIdentityError('')
    try {
      const res = await adminIdentityRequests(token)
      setIdentityRequests(Array.isArray(res.requests) ? res.requests : [])
    } catch {
      setIdentityError('تعذّر قراءة طلبات مساعدة الهوية. جرّب تحديث تاني.')
      setIdentityRequests([])
    } finally {
      setIdentityLoading(false)
    }
  }, [token])

  useEffect(() => { void loadIdentity() }, [loadIdentity])

  const setIdentityState = async (id: string, state: string) => {
    if (!token) return
    setIdentityBusy(id)
    try {
      await adminIdentityUpdate(token, id, state)
      await loadIdentity()
    } catch {
      setIdentityError('الحالة ما اتغيرتش. جرّب تاني.')
    } finally {
      setIdentityBusy('')
    }
  }

  const loadPlanRequests = useCallback(async () => {
    if (!token) return
    setPlanRequestsLoading(true)
    setPlanRequestsError('')
    try {
      const res = await apiCall<{ requests?: AdminPlanRequest[] }>('/api/admin/plan-requests', undefined, { token, method: 'GET' })
      setPlanRequests(Array.isArray(res.requests) ? res.requests : [])
    } catch (err) {
      const api = asApiError(err)
      setPlanRequestsError(api && api.status === 404
        ? 'مسار طلبات الاشتراك لسه مش على الـworker — انشر نسخة الـworker الجديدة.'
        : (api ? api.message : messageFor('unknown')))
      setPlanRequests([])
    } finally {
      setPlanRequestsLoading(false)
    }
  }, [token])

  useEffect(() => { void loadPlanRequests() }, [loadPlanRequests])

  // تعليمات الدفع الافتراضية: بتتكتب مرة واحدة هنا، وبتستخدم في رسالة واتساب
  // لكل طلب اشتراك. تعليمات الطلب نفسه (لو اتكتبت) بتغلب عليها.
  const loadSettings = useCallback(async () => {
    if (!token) return
    try {
      const res = await apiCall<{ paymentInstructions?: string }>('/api/admin/settings', undefined, { token, method: 'GET' })
      const value = res.paymentInstructions || ''
      setDefaultInstructions(value)
      setInstructionsDraft(current => current || value)
    } catch { /* الشاشة بتكمل: التعليمات الفاضية بتظهر كخانة فاضية */ }
  }, [token])

  useEffect(() => { void loadSettings() }, [loadSettings])

  const saveInstructions = async () => {
    if (!token) return
    setInstructionsBusy(true)
    setInstructionsNotice('')
    try {
      const res = await apiCall<{ paymentInstructions?: string }>('/api/admin/settings', { paymentInstructions: instructionsDraft }, { token })
      setDefaultInstructions(res.paymentInstructions || instructionsDraft)
      setInstructionsNotice('تعليمات الدفع الافتراضية اتحفظت.')
    } catch (err) {
      const api = asApiError(err)
      setInstructionsNotice(api && api.status === 404 ? 'إعدادات الأدمن محتاجة نسخة الـworker الجديدة.' : (api ? api.message : messageFor('unknown')))
    } finally {
      setInstructionsBusy(false)
    }
  }

  const updatePlanRequest = async (request: AdminPlanRequest, patch: { state?: AdminPlanRequest['state']; note?: string; activate?: boolean }) => {
    if (!token) return
    setPlanReqBusy(request.id)
    setPlanRequestsError('')
    setPlanRequestsNotice('')
    try {
      const res = await apiCall<{ request?: AdminPlanRequest }>('/api/admin/plan-request/update', { id: request.id, ...patch }, { token })
      const updated = res.request ?? null
      if (updated) setPlanRequests(current => current.map(row => row.id === request.id ? updated : row))
      if (patch.activate) setPlanRequestsNotice(`باقة «${request.workspaceName}» اتفعّلت: ${request.planLabel || request.plan}.`)
      else if (patch.note !== undefined) setPlanRequestsNotice('تعليمات الدفع اتحفظت.')
      else if (patch.state) setPlanRequestsNotice(`حالة طلب «${request.workspaceName}» بقت ${planRequestStateLabel[patch.state]}.`)
    } catch (err) {
      const api = asApiError(err)
      setPlanRequestsError(api ? api.message : messageFor('unknown'))
    } finally {
      setPlanReqBusy('')
    }
  }

  const setRequestState = async (request: AdminExecutionRequest, state: AdminExecutionRequest['state']) => {
    if (!token) return
    setQueueBusy(requestKey(request))
    setQueueError('')
    setQueueNotice('')
    try {
      await apiCall('/api/admin/execution/update', { workspaceId: request.workspaceId, pieceId: request.pieceId, state }, { token })
      setQueue(current => current.map(row => requestKey(row) === requestKey(request) ? { ...row, state } : row))
      setQueueNotice(`«${request.title || 'المنشور'}» بقت ${executionStateLabel[state]}.`)
    } catch (err) {
      setQueueError(queueMessage(err))
    } finally {
      setQueueBusy('')
    }
  }

  // The file goes to the brand's own library: the worker writes it into that
  // workspace's document, so it shows up there exactly like a file they made.
  const uploadDeliverable = async (request: AdminExecutionRequest, file: File) => {
    if (!token) return
    if (file.size > 1024 * 1024) {
      setQueueError('الحد الأقصى للمخرج ١ ميجابايت. اضغط الملف أو ارفع نسخة أصغر.')
      return
    }
    setQueueBusy(requestKey(request))
    setQueueError('')
    setQueueNotice('')
    try {
      const url = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result || ''))
        reader.onerror = () => reject(new Error('unreadable'))
        reader.readAsDataURL(file)
      })
      await apiCall('/api/admin/execution/update', { workspaceId: request.workspaceId, pieceId: request.pieceId, deliverable: { name: file.name, url } }, { token })
      setQueue(current => current.map(row => requestKey(row) === requestKey(request) ? { ...row, state: 'delivered', deliverableName: file.name } : row))
      setQueueNotice(`تم تسليم «${file.name}» — ظاهر في مكتبة ${request.workspaceName}.`)
    } catch (err) {
      setQueueError(queueMessage(err))
    } finally {
      setQueueBusy('')
    }
  }

  const createInvites = async () => {
    if (!token) return
    setCreating(true)
    setInvitesError('')
    setCreated([])
    try {
      const res = await apiCall<{ invites?: AdminInvite[] }>('/api/admin/invites', {
        count: Number(count) || 1,
        maxUses: Number(maxUses) || 1,
        expiresAt: expires.trim(),
        note: note.trim(),
      }, { token })
      const fresh = Array.isArray(res.invites) ? res.invites : []
      setCreated(fresh.map(invite => invite.code))
      setFormOpen(false)
      setNote('')
      setExpires('')
      await loadInvites()
    } catch (err) {
      setInvitesError(invitesMessage(err))
    } finally {
      setCreating(false)
    }
  }

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(code)
      window.setTimeout(() => setCopied(current => (current === code ? '' : current)), 2000)
    } catch (err) {
      setCopied('')
      setInvitesError('المتصفح منع النسخ. حدّد الكود وانسخه بإيدك.')
    }
  }

  const changePlan = async (account: AdminAccount, plan: string) => {
    if (!token || !plan || plan === account.plan) return
    setBusyId(account.workspaceId)
    setError('')
    setNotice('')
    try {
      // planLabel بيتبعت مع التغيير عشان يبان في سجل الباقات بنفس الاسم اللي في الكتالوج.
      await apiCall('/api/admin/plan', { workspaceId: account.workspaceId, plan, planLabel: planById(plan).label, planPrice: planById(plan).price }, { token })
      setAccounts(current => current.map(a => (a.workspaceId === account.workspaceId ? { ...a, plan } : a)))
      const managed = isManagedPlan(plan)
      void loadPlanRequests()
      setNotice(`«${account.workspaceName}» بقت ${planById(plan).label} (${managed ? 'منصة + تنفيذ' : 'منصة فقط'}). الباقة بتتكتب في نفس العمود، والتطبيق بياخدها في أول مزامنة، فحدود التنفيذ بتتغير معاها. اختار الباقة بالظبط من القائمة لو مش هي الافتراضية.`)
    } catch (err) {
      const api = asApiError(err)
      setError(api ? api.message : messageFor('unknown'))
    } finally {
      setBusyId('')
    }
  }

  // حد المنشورات المخصص: تعويض أو تمديد تجربة أو حساب ديمو. الباقة نفسها ما
  // بتتغيّرش؛ اللي بيتغيّر استثناء على المساحة، والتطبيق بياخده في أول مزامنة.
  const saveLimit = async (account: AdminAccount, value: string) => {
    if (!token) return
    const raw = value.trim()
    let limit: number | null = null
    if (raw !== '') {
      const n = Number(raw)
      if (!Number.isFinite(n) || n < 0 || n > 100000 || !Number.isInteger(n)) {
        setNotice('')
        setError('الحد لازم يكون رقم صحيح من ٠ لـ ١٠٠٠٠٠، أو سيب الخانة فاضية عشان ترجع لحد الباقة.')
        return
      }
      limit = n
    }
    setBusyId(account.workspaceId)
    setError('')
    setNotice('')
    try {
      const res = await apiCall<{ postsLimit?: number | null; postsResetAt?: string | null }>(
        '/api/admin/limits',
        { workspaceId: account.workspaceId, limit },
        { token },
      )
      setAccounts(current => current.map(a => (a.workspaceId === account.workspaceId
        ? { ...a, postsLimit: typeof res.postsLimit === 'number' ? res.postsLimit : null, postsResetAt: res.postsResetAt ?? null }
        : a)))
      setLimitDrafts(current => ({ ...current, [account.workspaceId]: '' }))
      setNotice(limit === null
        ? `«${account.workspaceName}» رجعت لحد باقتها في المنشورات الشهري.`
        : `حد «${account.workspaceName}» بقى ${arabicDigits(limit)} منشور في الشهر.`)
    } catch (err) {
      const api = asApiError(err)
      setError(api ? api.message : messageFor('unknown'))
    } finally {
      setBusyId('')
    }
  }

  const resetMonth = async (account: AdminAccount) => {
    if (!token) return
    setBusyId(account.workspaceId)
    setError('')
    setNotice('')
    try {
      const res = await apiCall<{ postsLimit?: number | null; postsResetAt?: string | null }>(
        '/api/admin/limits',
        { workspaceId: account.workspaceId, reset: true },
        { token },
      )
      setAccounts(current => current.map(a => (a.workspaceId === account.workspaceId
        ? { ...a, postsLimit: typeof res.postsLimit === 'number' ? res.postsLimit : null, postsResetAt: res.postsResetAt ?? null, postsThisMonth: 0 }
        : a)))
      setNotice(`عدّاد شهر «${account.workspaceName}» اتصفّر: القطع القديمة ما بتتحسبش، والجديد بيبدأ يعدّ من دلوقتي.`)
    } catch (err) {
      const api = asApiError(err)
      setError(api ? api.message : messageFor('unknown'))
    } finally {
      setBusyId('')
    }
  }

  const toggleStatus = async (account: AdminAccount) => {
    if (!token || !account.userId) return
    const disabled = !account.disabled
    setBusyId(account.workspaceId)
    setError('')
    setNotice('')
    try {
      await apiCall('/api/admin/status', { userId: account.userId, disabled }, { token })
      setAccounts(current => current.map(a => (a.workspaceId === account.workspaceId ? { ...a, disabled } : a)))
      setNotice(disabled ? `تم إيقاف «${account.workspaceName}».` : `تم تفعيل «${account.workspaceName}».`)
    } catch (err) {
      const api = asApiError(err)
      setError(api ? api.message : messageFor('unknown'))
    } finally {
      setBusyId('')
    }
  }

  const leave = async () => {
    await signOut()
    navigate('/auth', { replace: true })
  }

  const shell = (body: ReactNode) => <div className="admin-shell">
    <header className="admin-bar">
      <div className="admin-brand"><strong>{PRODUCT.name}</strong><small>{tr('إدارة المنصة')}</small></div>
      <div className="admin-bar-actions">
        <Link className="button button-outline button-small" to="/dashboard">{tr('مساحة العمل')}</Link>
        <Link className="button button-outline button-small" to="/">{tr('الصفحة الرئيسية')}</Link>
        {signedIn && <button className="button button-outline button-small" onClick={() => void leave()}>{tr('تسجيل الخروج')}</button>}
      </div>
    </header>
    <main className="admin-main">{body}</main>
    <div className="admin-foot">الحسابات والباقات وقيد مراجعة {PRODUCT.name} · المحتوى مش جزء من الصفحة دي</div>
  </div>

  if (forbidden) {
    return shell(<section className="panel">
      <div className="empty-piece">
        <ShieldCheck size={22} />
        <strong>{tr('الصفحة دي لصاحب المنصة بس')}</strong>
        <span>{tr('الحساب اللي داخل مش مصرّح له يشوف الحسابات.')}</span>
      </div>
    </section>)
  }

  const active = accounts.filter(a => !a.disabled).length
  const visibleRequests = queueFilter === 'all' ? queue : queue.filter(row => row.state === queueFilter)
  const openCount = queue.filter(row => row.state !== 'delivered').length
  const opened = queue.find(row => requestKey(row) === openRequest) || null
  const stateOrder: AdminExecutionRequest['state'][] = ['requested', 'in_progress', 'delivered']

  return shell(<>
    <div className="welcome-row">
      <div>
        <div className="eyebrow"><ShieldCheck size={14} />{tr('إدارة المنصة')}</div>
        <h1>{tr('الحسابات والباقات')}</h1>
        <p>{tr('كل حساب، ومساحته، وباقته، وحالته، وطابور طلبات التنفيذ اللي جاية من كل العلامات. المحتوى نفسه مش هنا: الوصول ليه بييجي من طلب تعديل صاحبه.')}</p>
      </div>
      <button className="button button-outline" disabled={loading} onClick={() => void load()}>
        <RefreshCw size={15} /> {loading ? 'بيحدّث…' : 'تحديث'}
      </button>
    </div>

    <section className="panel table-panel">
      <SectionTitle
        title={tr('الحسابات')}
        subtitle={loading ? 'بيقرأ من السيرفر…' : `${arabicDigits(accounts.length)} حساب · ${arabicDigits(active)} نشط`}
        action={<span className="muted-note"><Users size={14} /> {arabicDigits(accounts.length)}</span>}
      />
      {error && <div className="inline-warn">{error}</div>}
      {notice && <div className="inline-success">{notice}</div>}

      {!loading && accounts.length === 0 && !error
        ? <p className="muted-note" style={{ padding: '14px 0' }}>{tr('مفيش حسابات لسه.')}</p>
        : <div className="responsive-table">
          <table>
            <thead>
              <tr><th>{tr('الحساب')}</th><th>{tr('المساحة')}</th><th>{tr('الباقة')}</th><th>{tr('نوع الاشتراك')}</th><th>{tr('القطع')}</th><th>{tr('منشورات الشهر')}</th><th>{tr('آخر حفظ')}</th><th>{tr('الحالة')}</th><th>{tr('أُنشئ')}</th><th></th></tr>
            </thead>
            <tbody>
              {accounts.map(account => {
                const knownLabel = planName(account.plan)
                const managedAccount = isManagedPlan(account.plan) || account.accountKind === 'managed'
                const busy = busyId === account.workspaceId
                // حد الباقة نفسه (مش الاستثناء): بيتقال في الخانة عشان الأدمن
                // يعرف «مخصص» يعني إيه، ومن غير ما يفتح الكتالوج.
                const planLimit = planName(account.plan) ? planById(account.plan).limit : null
                // الحدود فتحت بقرار المالك: الحد المخصص لسه بيتسجل في القاعدة،
                // لكنه مش بيوقف حد، والخانة بتقول الحقيقة دلوقتي: بلا حد.
                const effectiveLimit = null
                return <Fragment key={account.workspaceId}><tr>
                  <td>
                    <div className="table-name">
                      <span className="table-file-icon"><Users size={16} /></span>
                      <strong>{account.email || account.ownerName || UNKNOWN}</strong>
                      {managedAccount && <span className="managed-badge">{MANAGED_BADGE_LABEL}</span>}
                      <PhoneActions phone={account.phone} onCopied={copyPhone} />
                      {copiedPhone && copiedPhone === account.phone && <small className="muted-note">{tr('اتنسخ')}</small>}
                    </div>
                  </td>
                  <td>{account.workspaceName}</td>
                  <td>
                    <select
                      value={account.plan || ''}
                      className="admin-plan"
                      disabled={busy}
                      onChange={e => void changePlan(account, e.target.value)}
                    >
                      {/* بلا باقة = حالة حقيقية، ما تتعرضش كأنها باقة البداية. */}
                      {!account.plan && <option value="">{tr('بلا باقة مفعّلة')}</option>}
                      {!knownLabel && account.plan && <option value={account.plan}>{UNKNOWN_PLAN_LABEL}</option>}
                      <optgroup label="المنصة فقط">
                        {APP_PLANS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                      </optgroup>
                      <optgroup label="المنصة + تنفيذ كامل">
                        {MANAGED_PLANS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                      </optgroup>
                    </select>
                  </td>
                  <td>
                    {account.accountKind == null
                      ? <Badge tone="neutral">{UNKNOWN}</Badge>
                      : <Badge tone={managedAccount ? 'success' : 'neutral'}>{managedAccount ? 'منصة + تنفيذ' : 'منصة فقط'}</Badge>}
                  </td>
                  {/* رقم من السيرفر = نعرضه. null = مفيش مستند. مش موجود خالص =
                      الوركر مش بيقول، فبنقول إننا مش عارفين بدل ما نخترع صفر. */}
                  <td>{typeof account.pieces === 'number'
                    ? <span title={`${arabicDigits(account.versions ?? 0)} نسخة هوية`}>{arabicDigits(account.pieces)}</span>
                    : account.pieces === null
                      ? <span className="muted-note">{tr('لسه مفيش')}</span>
                      : <span className="muted-note">{UNKNOWN}</span>}</td>
                  <td>
                    <div className="admin-limit-usage">
                      {typeof account.postsThisMonth === 'number'
                        ? <span>
                            <strong>{arabicDigits(account.postsThisMonth)}</strong>
                            {' / '}
                            {effectiveLimit === null ? 'بلا حد' : arabicDigits(effectiveLimit)}
                          </span>
                        : <span className="muted-note">{UNKNOWN}</span>}
                      {account.postsLimit != null && <span className="managed-badge">{tr('مخصص')}</span>}
                    </div>
                    {account.postsResetAt && <small className="muted-note">مصفّر {formatWhen(account.postsResetAt)}</small>}
                  </td>
                  <td>{account.savedAt
                    ? formatWhen(account.savedAt)
                    : account.savedAt === null
                      ? <span className="muted-note">{tr('لسه ما اتحفظش')}</span>
                      : <span className="muted-note">{UNKNOWN}</span>}</td>
                  <td><Badge tone={account.disabled ? 'warning' : 'success'}>{account.disabled ? 'متوقف' : 'نشط'}</Badge></td>
                  <td>{account.createdAt ? formatWhen(account.createdAt) : <span className="muted-note">{UNKNOWN}</span>}</td>
                  <td>
                    <button
                      className="button button-outline button-small"
                      disabled={busy}
                      onClick={() => void toggleStatus(account)}
                    >
                      {account.disabled ? 'تفعيل' : 'إيقاف'}
                    </button>
                    <button
                      className="button button-outline button-small"
                      disabled={busy}
                      aria-expanded={limitOpen === account.workspaceId}
                      onClick={() => setLimitOpen(current => (current === account.workspaceId ? null : account.workspaceId))}
                    >{tr('حد الشهر')}</button>
                  </td>
                </tr>
                {limitOpen === account.workspaceId && <tr className="admin-limit-row">
                  <td colSpan={10}>
                    <div className="admin-limit-editor">
                      <div className="admin-limit-editor-head">
                        <strong>حد المنشورات الشهري لـ «{account.workspaceName}»</strong>
                        <span className="muted-note">
                          {effectiveLimit === null
                            ? 'الحدود مفتوحة على كل الحسابات: التوليد والإضافة اليدوية ما بيتوقفوش على عدد. الحد المخصص بيتسجل هنا لكنه مش بيحبس حد، والحد الوحيد الباقي هو كوتة المحرك.'
                            : `الباقة نفسها ${planLimit === null ? 'بلا حد' : `${arabicDigits(planLimit)} منشور`}${account.postsLimit != null ? `، والمخصص ${arabicDigits(account.postsLimit)}` : ''}.`}
                        </span>
                      </div>
                      <div className="admin-limit-controls">
                        <label className="admin-limit-field">
                          <span>{tr('الحد المخصص')}</span>
                          <input
                            className="admin-limit-input"
                            type="number"
                            min={0}
                            max={100000}
                            step={1}
                            inputMode="numeric"
                            disabled={busy}
                            placeholder={planLimit === null ? 'بلا حد' : `${planLimit}`}
                            aria-label={`حد المنشورات الشهري لـ ${account.workspaceName}`}
                            value={limitDrafts[account.workspaceId] ?? (account.postsLimit != null ? String(account.postsLimit) : '')}
                            onChange={e => setLimitDrafts(current => ({ ...current, [account.workspaceId]: e.target.value }))}
                          />
                        </label>
                        <button
                          className="button button-primary button-small"
                          disabled={busy}
                          onClick={() => void saveLimit(account, limitDrafts[account.workspaceId] ?? (account.postsLimit != null ? String(account.postsLimit) : ''))}
                        >{tr('حفظ الحد')}</button>
                        <button
                          className="button button-outline button-small"
                          disabled={busy}
                          onClick={() => void resetMonth(account)}
                        >{tr('صفّر عدّاد الشهر')}</button>
                        <button
                          className="button button-outline button-small"
                          disabled={busy}
                          onClick={() => setLimitOpen(null)}
                        >{tr('إغلاق')}</button>
                      </div>
                      <p className="muted-note">{tr('الحد المخصص بيغلب رقم الباقة في شاشة العميل. التصفير بيخلّي قطع الشهر اللي قبله ما تتعدّش، والجديد يعدّ من دلوقتي — من غير ما يتمسح أي محتوى. سيب الخانة فاضية واضغط «حفظ الحد» عشان ترجع لحد الباقة.')}</p>
                    </div>
                  </td>
                </tr>}
                </Fragment>
              })}
            </tbody>
          </table>
        </div>}
    </section>

    <section className="panel table-panel">
      <SectionTitle
        title={tr('أكواد الدعوة')}
        subtitle={invitesLoading ? 'بيقرأ من السيرفر…' : `${arabicDigits(invites.length)} كود · ${arabicDigits(invites.filter(invite => invite.status === 'active').length)} شغال`}
        action={<div className="admin-invite-actions">
          <button className="button button-outline button-small" disabled={invitesLoading} onClick={() => void loadInvites()}>
            <RefreshCw size={14} />{tr('تحديث')}</button>
          <button className="button button-primary button-small" onClick={() => { setFormOpen(open => !open); setCreated([]) }}>
            <Plus size={15} />{tr('كود جديد')}</button>
        </div>}
      />

      {invitesError && <div className="inline-warn">{invitesError}</div>}
      {created.length > 0 && <div className="inline-success">
        <Ticket size={14} /> اتعمل {arabicDigits(created.length)} كود: <span className="invite-code">{created.join(' · ')}</span>
      </div>}

      {formOpen && <div className="admin-invite-form">
        <label className="field"><span>{tr('عدد الأكواد')}</span>
          <input type="number" min={1} max={50} value={count} onChange={e => setCount(e.target.value)} />
        </label>
        <label className="field"><span>{tr('أقصى استخدامات للكود')}</span>
          <input type="number" min={1} max={1000} value={maxUses} onChange={e => setMaxUses(e.target.value)} />
        </label>
        <label className="field"><span>{tr('تاريخ الانتهاء (اختياري)')}</span>
          <input type="date" value={expires} onChange={e => setExpires(e.target.value)} />
        </label>
        <label className="field"><span>{tr('ملاحظة (اختياري)')}</span>
          <input value={note} onChange={e => setNote(e.target.value)} placeholder={tr('مثال: حساب QA')} />
        </label>
        <div className="admin-invite-form-actions">
          <button className="button button-primary" disabled={creating} onClick={() => void createInvites()}>
            {creating ? 'بيعمل…' : 'أنشئ الأكواد'}
          </button>
          <button className="button button-outline" disabled={creating} onClick={() => setFormOpen(false)}>{tr('إلغاء')}</button>
        </div>
      </div>}

      {invitesError
        ? null
        : !invitesLoading && invites.length === 0
        ? <p className="muted-note" style={{ padding: '14px 0' }}>{tr('مفيش أكواد دعوة لسه. اضغط «كود جديد».')}</p>
        : <div className="responsive-table">
          <table>
            <thead>
              <tr><th>{tr('الكود')}</th><th>{tr('الحالة')}</th><th>{tr('الاستخدامات')}</th><th>{tr('الانتهاء')}</th><th>{tr('الملاحظة')}</th><th></th></tr>
            </thead>
            <tbody>
              {invites.map(invite => <tr key={invite.code}>
                <td><strong className="invite-code">{invite.code}</strong></td>
                <td><Badge tone={inviteTone(invite.status)}>{inviteStatusLabel[invite.status]}</Badge></td>
                <td>{arabicDigits(invite.uses)} / {arabicDigits(invite.maxUses)}</td>
                <td>{invite.expiresAt ? formatWhen(invite.expiresAt) : 'بدون'}</td>
                <td>{invite.note || '—'}</td>
                <td>
                  <button className="button button-outline button-small" onClick={() => void copyCode(invite.code)}>
                    <Copy size={13} /> {copied === invite.code ? 'اتنسخ' : 'انسخ'}
                  </button>
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>}
    </section>

    <section className="panel table-panel">
      <SectionTitle
        title={tr('طلبات الاشتراك وسجل الباقات')}
        subtitle={planRequestsLoading ? 'بيقرأ من السيرفر…' : `${arabicDigits(planRequests.length)} حركة في السجل · ${arabicDigits(planRequests.filter(r => r.state !== 'activated').length)} لسه مفتوح`}
        action={<div className="piece-actions">
          <button className={`button button-small ${planLogFilter === 'all' ? 'button-primary' : 'button-outline'}`} onClick={() => setPlanLogFilter('all')}>{tr('كل السجل')}</button>
          <button className={`button button-small ${planLogFilter === 'open' ? 'button-primary' : 'button-outline'}`} onClick={() => setPlanLogFilter('open')}>{tr('المفتوحة')}</button>
          <button className="button button-outline button-small" disabled={planRequestsLoading} onClick={() => void loadPlanRequests()}>
            <RefreshCw size={14} />{tr('تحديث')}</button>
        </div>}
      />
      {planRequestsError && <div className="inline-warn">{planRequestsError}</div>}
      {planRequestsNotice && <div className="inline-success">{planRequestsNotice}</div>}

      <div className="plan-instructions">
        <label className="field">
          <span>{tr('تعليمات الدفع الافتراضية (بتتبعت واتساب مع كل طلب)')}</span>
          <textarea rows={3} value={instructionsDraft} onChange={event => setInstructionsDraft(event.target.value)} placeholder={tr('اكتب هنا اسم البنك أو محفظة الدفع اللي التحويل عليها، واطلب صورة الإيصال على نفس الرقم. الأرقام اللي بتكتبها هنا هي اللي بتتبعت للعميل.')} />
        </label>
        <div className="piece-actions">
          <button className="button button-outline button-small" disabled={instructionsBusy} onClick={() => void saveInstructions()}>{tr('حفظ التعليمات')}</button>
          {instructionsNotice && <span className="muted-note">{instructionsNotice}</span>}
        </div>
      </div>

      {!planRequestsLoading && planRequests.length === 0 && !planRequestsError
        ? <p className="muted-note" style={{ padding: '14px 0' }}>{tr('مفيش طلبات اشتراك لسه.')}</p>
        : <div className="responsive-table">
          <table>
            <thead>
              <tr><th>{tr('العلامة')}</th><th>{tr('الباقة')}</th><th>{tr('الحالة')}</th><th>{tr('اتطلب')}</th><th>{tr('آخر تحديث')}</th><th></th></tr>
            </thead>
            <tbody>
              {(planLogFilter === 'open' ? planRequests.filter(r => r.state !== 'activated') : planRequests).map(request => <tr key={request.id}>
                <td>
                  <strong>{request.workspaceName || '—'}</strong>
                  <br /><small className="muted-note">{request.email || request.requestedBy || '—'}</small>
                  <PhoneActions phone={request.phone} onCopied={copyPhone} />
                </td>
                <td>{request.planLabel || request.plan}</td>
                <td><Badge tone={planRequestTone(request.state)}>{planRequestStateLabel[request.state] || UNKNOWN}</Badge></td>
                <td>{request.createdAt ? formatWhen(request.createdAt) : '—'}</td>
                <td>{request.updatedAt ? formatWhen(request.updatedAt) : '—'}</td>
                <td className="plan-row-actions">
                  {request.phone && <a
                    className="button button-outline button-small"
                    href={whatsappWithText(request.phone, planWhatsappMessage(request, defaultInstructions))}
                    target="_blank"
                    rel="noreferrer"
                  >{tr('واتساب')}</a>}
                  <button className="button button-outline button-small" onClick={() => {
                    void navigator.clipboard?.writeText(planWhatsappMessage(request, defaultInstructions)).then(() => {
                      setPlanMsgCopied(request.id)
                      setTimeout(() => setPlanMsgCopied(''), 1500)
                    }).catch(() => setPlanMsgCopied(''))
                  }}>{planMsgCopied === request.id ? 'اتنسخت' : 'انسخ الرسالة'}</button>
                  <button className="button button-outline button-small" onClick={() => {
                    const next = openPlanRequest === request.id ? '' : request.id
                    setOpenPlanRequest(next)
                    setPlanNoteDraft(next ? request.note || '' : '')
                  }}>{openPlanRequest === request.id ? 'إغلاق' : 'افتح'}</button>
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>}

      {(() => {
        const openedPlan = planRequests.find(row => row.id === openPlanRequest) || null
        if (!openedPlan) return null
        const busy = planReqBusy === openedPlan.id
        return <div className="queue-detail">
          <div className="bi-subhead">
            <h3>{openedPlan.workspaceName || '—'} · {openedPlan.planLabel || openedPlan.plan}</h3>
            <Badge tone={planRequestTone(openedPlan.state)}>{planRequestStateLabel[openedPlan.state]}</Badge>
          </div>
          <p className="muted-note">{openedPlan.email || openedPlan.requestedBy || '—'}{openedPlan.createdAt ? ` · اتطلب ${formatWhen(openedPlan.createdAt)}` : ''}</p>

          <div className="piece-actions">
            {(['new', 'contacted', 'activated'] as const).map(state => <button
              key={state}
              className={`button button-small ${openedPlan.state === state ? 'button-primary' : 'button-outline'}`}
              disabled={busy || openedPlan.state === state}
              onClick={() => void updatePlanRequest(openedPlan, { state })}
            >{planRequestStateLabel[state]}</button>)}
            <button
              className="button button-primary button-small"
              disabled={busy || openedPlan.state === 'activated'}
              onClick={() => void updatePlanRequest(openedPlan, { activate: true })}
            >{tr('فعّل الباقة')}</button>
          </div>

          <div className="plan-message-preview">
            <span className="muted-note">{tr('الرسالة اللي هتتبعت واتساب')}</span>
            <pre>{planWhatsappMessage(openedPlan, defaultInstructions)}</pre>
            <div className="piece-actions">
              {openedPlan.phone && <a className="button button-outline button-small" href={whatsappWithText(openedPlan.phone, planWhatsappMessage(openedPlan, defaultInstructions))} target="_blank" rel="noreferrer">{tr('افتح واتساب بالرسالة')}</a>}
              <button className="button button-outline button-small" onClick={() => {
                void navigator.clipboard?.writeText(planWhatsappMessage(openedPlan, defaultInstructions)).then(() => setPlanMsgCopied(openedPlan.id)).catch(() => setPlanMsgCopied(''))
              }}>{planMsgCopied === openedPlan.id ? 'اتنسخت' : 'انسخ الرسالة'}</button>
            </div>
          </div>

          <label className="field" style={{ marginTop: 12 }}>
            <span>{tr('تعليمات دفع خاصة بالطلب ده (اختياري — تغلب على الافتراضية)')}</span>
            <textarea rows={3} value={planNoteDraft} onChange={event => setPlanNoteDraft(event.target.value)} placeholder={tr('اكتب تعليمات الدفع للطلب ده: اسم البنك أو محفظة الدفع، وصورة الإيصال على نفس الرقم.')} />
          </label>
          <div className="piece-actions">
            <button className="button button-outline button-small" disabled={busy} onClick={() => void updatePlanRequest(openedPlan, { note: planNoteDraft })}>{tr('حفظ التعليمات')}</button>
          </div>
        </div>
      })()}
    </section>

    <section className="panel table-panel">
      <SectionTitle
        title={tr('طلبات مساعدة الهوية')}
        subtitle={identityLoading ? 'بيقرأ من السيرفر…' : `${arabicDigits(identityRequests.length)} طلب · ${arabicDigits(identityRequests.filter(r => r.state !== 'done').length)} لسه مفتوح`}
        action={<button className="button button-outline button-small" disabled={identityLoading} onClick={() => void loadIdentity()}>
          <RefreshCw size={14} />{tr('تحديث')}</button>}
      />
      {identityError && <div className="inline-warn">{identityError}</div>}
      {!identityLoading && identityRequests.length === 0 && !identityError
        ? <p className="muted-note" style={{ padding: '14px 0' }}>{tr('مفيش طلبات مساعدة لسه.')}</p>
        : <div className="responsive-table">
          <table>
            <thead><tr><th>{tr('العلامة')}</th><th>{tr('الحساب')}</th><th>{tr('السعر المختار')}</th><th>{tr('ملاحظة')}</th><th>{tr('الحالة')}</th><th>{tr('اتطلب')}</th><th>{tr('غيّر الحالة')}</th></tr></thead>
            <tbody>
              {identityRequests.map(row => <tr key={row.id}>
                <td><strong>{row.brandName || '—'}</strong></td>
                <td><small className="muted-note">{row.email || row.ownerName || '—'}</small></td>
                <td>{row.priceLabel || '—'}</td>
                <td>{row.note || '—'}</td>
                <td><Badge tone={row.state === 'done' ? 'success' : row.state === 'in_progress' ? 'warning' : 'info'}>{identityStateLabel(row.state)}</Badge></td>
                <td>{row.requestedAt ? formatWhen(row.requestedAt) : '—'}</td>
                <td>
                  <div className="piece-actions">
                    {(['new', 'in_progress', 'done'] as const).map(state => <button key={state}
                      className={`button button-small ${row.state === state ? 'button-primary' : 'button-outline'}`}
                      disabled={identityBusy === row.id || row.state === state}
                      onClick={() => void setIdentityState(row.id, state)}>{identityStateLabel(state)}</button>)}
                  </div>
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>}
    </section>

    <section className="panel table-panel">
      <SectionTitle
        title={`قيد مراجعة ${PRODUCT.name}`}
        subtitle={queueLoading ? 'بيقرأ من السيرفر…' : `${arabicDigits(queue.length)} طلب · ${arabicDigits(openCount)} لسه مفتوحين`}
        action={<button className="button button-outline button-small" disabled={queueLoading} onClick={() => void loadQueue()}>
          <RefreshCw size={14} />{tr('تحديث')}</button>}
      />
      {queueError && <div className="inline-warn">{queueError}</div>}
      {queueNotice && <div className="inline-success">{queueNotice}</div>}

      <div className="queue-filters">
        {([['all', 'الكل'], ['requested', 'بانتظار البدء'], ['in_progress', 'قيد التنفيذ'], ['delivered', 'تم التسليم']] as const).map(([id, label]) =>
          <button key={id} className={`button button-small ${queueFilter === id ? 'button-primary' : 'button-outline'}`} onClick={() => setQueueFilter(id)}>
            {label}{id === 'all' ? ` (${arabicDigits(queue.length)})` : ` (${arabicDigits(queue.filter(row => row.state === id).length)})`}
          </button>)}
      </div>

      {!queueLoading && visibleRequests.length === 0 && !queueError
        ? <p className="muted-note" style={{ padding: '14px 0' }}>{tr('مفيش طلبات في الفلتر ده.')}</p>
        : <div className="responsive-table">
          <table>
            <thead>
              <tr><th>{tr('العلامة')}</th><th>{tr('الطلب')}</th><th>{tr('النوع')}</th><th>{tr('الحالة')}</th><th>{tr('اتطلب')}</th><th></th></tr>
            </thead>
            <tbody>
              {visibleRequests.map(request => <tr key={requestKey(request)}>
                <td>
                  <strong>{request.workspaceName || '—'}</strong>
                  <br /><small className="muted-note">{request.email || request.ownerName || '—'}</small>
                  <PhoneActions phone={request.phone} onCopied={copyPhone} />
                </td>
                <td>
                  {request.title || 'بدون عنوان'}
                  {request.note && <><br /><small className="muted-note">«{request.note}»</small></>}
                </td>
                <td>{executionKindLabel[request.kind] || request.kind || '—'}</td>
                <td>
                  <Badge tone={executionTone(request.state)}>{executionStateLabel[request.state] || request.state}</Badge>
                  {request.deliverableName && <><br /><small className="muted-note">{request.deliverableName}</small></>}
                </td>
                <td>{request.requestedAt ? formatWhen(request.requestedAt) : '—'}</td>
                <td>
                  <button className="button button-outline button-small" onClick={() => setOpenRequest(openRequest === requestKey(request) ? '' : requestKey(request))}>
                    {openRequest === requestKey(request) ? 'إغلاق' : 'افتح'}
                  </button>
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>}

      {opened && <div className="queue-detail">
        <div className="bi-subhead">
          <h3>{opened.title || 'بدون عنوان'}</h3>
          <Badge tone={executionTone(opened.state)}>{executionStateLabel[opened.state]}</Badge>
        </div>
        <p className="muted-note">
          {opened.workspaceName} · {opened.email || opened.ownerName || '—'} · {executionKindLabel[opened.kind] || opened.kind || '—'}
          {opened.requestedAt ? ` · اتطلب ${formatWhen(opened.requestedAt)}` : ''}
        </p>
        <div className="piece-actions">
          {stateOrder.map(state => <button
            key={state}
            className={`button button-small ${opened.state === state ? 'button-primary' : 'button-outline'}`}
            disabled={queueBusy === requestKey(opened) || opened.state === state}
            onClick={() => void setRequestState(opened, state)}
          >{executionStateLabel[state]}</button>)}
          <label className="button button-outline button-small file-button">{tr('رفع المخرج')}<input
              type="file"
              hidden
              onChange={event => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void uploadDeliverable(opened, file)
              }}
            />
          </label>
        </div>
        {opened.note && <p className="queue-note">ملاحظة العميل: «{opened.note}»</p>}
        {opened.deliverableName && <p className="muted-note">المخرج الحالي: {opened.deliverableName}</p>}
      </div>}
    </section>
  </>)
}
