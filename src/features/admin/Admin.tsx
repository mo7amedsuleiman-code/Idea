import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Copy, Plus, RefreshCw, ShieldCheck, Ticket, Users } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { ApiError, apiCall, messageFor } from '../../lib/api'
import { useSession } from '../../lib/session'
import { formatWhen } from '../../data/content'
import { arabicDigits } from '../../data/brand'
import { APP_PLANS, planById } from '../plan'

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
  accountKind: string
  createdAt: string
  updatedAt: string
  userId: string | null
  email: string | null
  ownerName: string | null
  disabled: boolean
  userCreatedAt: string | null
}

const kindLabel = (kind: string) => (kind === 'managed' ? 'مُدار' : 'مستقل')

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
      await apiCall('/api/admin/plan', { workspaceId: account.workspaceId, plan }, { token })
      setAccounts(current => current.map(a => (a.workspaceId === account.workspaceId ? { ...a, plan } : a)))
      setNotice(`باقة «${account.workspaceName}» بقت ${planById(plan).label}.`)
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
      <div className="admin-brand"><strong>سياق</strong><small>إدارة المنصة</small></div>
      <div className="admin-bar-actions">
        {signedIn && <button className="button button-outline button-small" onClick={() => void leave()}>تسجيل الخروج</button>}
      </div>
    </header>
    <main className="admin-main">{body}</main>
    <div className="admin-foot">الحسابات والباقات · المحتوى مش جزء من الصفحة دي</div>
  </div>

  if (forbidden) {
    return shell(<section className="panel">
      <div className="empty-piece">
        <ShieldCheck size={22} />
        <strong>الصفحة دي لصاحب المنصة بس</strong>
        <span>الحساب اللي داخل مش مصرّح له يشوف الحسابات.</span>
      </div>
    </section>)
  }

  const active = accounts.filter(a => !a.disabled).length

  return shell(<>
    <div className="welcome-row">
      <div>
        <div className="eyebrow"><ShieldCheck size={14} /> إدارة المنصة</div>
        <h1>الحسابات والباقات</h1>
        <p>كل حساب، ومساحته، وباقته، وحالته. المحتوى نفسه مش هنا: الوصول ليه بييجي من طلب تعديل صاحبه.</p>
      </div>
      <button className="button button-outline" disabled={loading} onClick={() => void load()}>
        <RefreshCw size={15} /> {loading ? 'بيحدّث…' : 'تحديث'}
      </button>
    </div>

    <section className="panel table-panel">
      <SectionTitle
        title="الحسابات"
        subtitle={loading ? 'بيقرأ من السيرفر…' : `${accounts.length} حساب · ${active} نشط`}
        action={<span className="muted-note"><Users size={14} /> {accounts.length}</span>}
      />
      {error && <div className="inline-warn">{error}</div>}
      {notice && <div className="inline-success">{notice}</div>}

      {!loading && accounts.length === 0 && !error
        ? <p className="muted-note" style={{ padding: '14px 0' }}>مفيش حسابات لسه.</p>
        : <div className="responsive-table">
          <table>
            <thead>
              <tr><th>الحساب</th><th>المساحة</th><th>الباقة</th><th>النوع</th><th>الحالة</th><th>أُنشئ</th><th></th></tr>
            </thead>
            <tbody>
              {accounts.map(account => {
                const known = APP_PLANS.some(p => p.id === account.plan)
                const busy = busyId === account.workspaceId
                return <tr key={account.workspaceId}>
                  <td>
                    <div className="table-name">
                      <span className="table-file-icon"><Users size={16} /></span>
                      <strong>{account.email || account.ownerName || '—'}</strong>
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
                      {!known && account.plan && <option value={account.plan}>{account.plan}</option>}
                      {APP_PLANS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                    </select>
                  </td>
                  <td>{kindLabel(account.accountKind)}</td>
                  <td><Badge tone={account.disabled ? 'warning' : 'success'}>{account.disabled ? 'متوقف' : 'نشط'}</Badge></td>
                  <td>{account.createdAt ? formatWhen(account.createdAt) : '—'}</td>
                  <td>
                    <button
                      className="button button-outline button-small"
                      disabled={busy}
                      onClick={() => void toggleStatus(account)}
                    >
                      {account.disabled ? 'تفعيل' : 'إيقاف'}
                    </button>
                  </td>
                </tr>
              })}
            </tbody>
          </table>
        </div>}
    </section>

    <section className="panel table-panel">
      <SectionTitle
        title="أكواد الدعوة"
        subtitle={invitesLoading ? 'بيقرأ من السيرفر…' : `${arabicDigits(invites.length)} كود · ${arabicDigits(invites.filter(invite => invite.status === 'active').length)} شغال`}
        action={<div className="admin-invite-actions">
          <button className="button button-outline button-small" disabled={invitesLoading} onClick={() => void loadInvites()}>
            <RefreshCw size={14} /> تحديث
          </button>
          <button className="button button-primary button-small" onClick={() => { setFormOpen(open => !open); setCreated([]) }}>
            <Plus size={15} /> كود جديد
          </button>
        </div>}
      />

      {invitesError && <div className="inline-warn">{invitesError}</div>}
      {created.length > 0 && <div className="inline-success">
        <Ticket size={14} /> اتعمل {arabicDigits(created.length)} كود: <span className="invite-code">{created.join(' · ')}</span>
      </div>}

      {formOpen && <div className="admin-invite-form">
        <label className="field"><span>عدد الأكواد</span>
          <input type="number" min={1} max={50} value={count} onChange={e => setCount(e.target.value)} />
        </label>
        <label className="field"><span>أقصى استخدامات للكود</span>
          <input type="number" min={1} max={1000} value={maxUses} onChange={e => setMaxUses(e.target.value)} />
        </label>
        <label className="field"><span>تاريخ الانتهاء (اختياري)</span>
          <input type="date" value={expires} onChange={e => setExpires(e.target.value)} />
        </label>
        <label className="field"><span>ملاحظة (اختياري)</span>
          <input value={note} onChange={e => setNote(e.target.value)} placeholder="مثال: حساب QA" />
        </label>
        <div className="admin-invite-form-actions">
          <button className="button button-primary" disabled={creating} onClick={() => void createInvites()}>
            {creating ? 'بيعمل…' : 'أنشئ الأكواد'}
          </button>
          <button className="button button-outline" disabled={creating} onClick={() => setFormOpen(false)}>إلغاء</button>
        </div>
      </div>}

      {invitesError
        ? null
        : !invitesLoading && invites.length === 0
        ? <p className="muted-note" style={{ padding: '14px 0' }}>مفيش أكواد دعوة لسه. اضغط «كود جديد».</p>
        : <div className="responsive-table">
          <table>
            <thead>
              <tr><th>الكود</th><th>الحالة</th><th>الاستخدامات</th><th>الانتهاء</th><th>الملاحظة</th><th></th></tr>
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
  </>)
}
