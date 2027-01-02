import { t as tr, t, tf, num , tn } from '../i18n'
import { PRODUCT } from '../data/product'
import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, Mail, ShieldCheck, UserMinus, UserPlus, Users } from 'lucide-react'
import { Badge } from '../components/ui/Badge'
import { SectionTitle } from '../components/ui/SectionTitle'
import { arabicDigits } from '../data/brand'
import { formatWhen } from '../data/content'
import { useSession } from '../lib/session'
import { ApiError, apiCall, messageFor } from '../lib/api'
import { useCaps, CAP_LABEL, type Caps } from './team/caps'

// الفريق: المدير بيدعو بإيميل وبيعلّم لكل واحد مفاتيحه. العضو بيشوف صلاحياته
// وبس. الصلاحيات بتتفرض على السيرفر وقت رفع المساحة، مش هنا.
interface TeamMember {
  userId: string
  email: string
  name: string
  phone: string | null
  role: string
  caps: { generate: boolean; review: boolean; approve: boolean; full: boolean }
  manager: boolean
  joinedAt: string | null
}

interface TeamInvite {
  id: string
  workspaceId: string
  workspaceName: string
  email: string
  code: string
  caps: { generate: boolean; review: boolean; approve: boolean; full: boolean }
  createdAt: string | null
  invitedBy: string | null
}

const CAP_ROWS: { key: keyof typeof CAP_LABEL; note: string }[] = [
  { key: 'generate', note: 'ينشئ منشور ويعدّل نصه ويرسله للمراجعة.' },
  { key: 'review', note: 'يعدّل النص ويرجّعه مسودة. مابيعتمدش.' },
  { key: 'approve', note: 'يعتمد النص ويدخله المكتبة، ويطلب تنفيذ.' },
  { key: 'full', note: 'كل ما فوق، مع تعديل هوية العلامة وحذف المنشورات.' },
]

export function Team() {
  const session = useSession()
  const caps = useCaps()
  const workspace = session.activeWorkspace
  const [members, setMembers] = useState<TeamMember[] | null>(null)
  const [invites, setInvites] = useState<TeamInvite[]>([])
  const [myInvites, setMyInvites] = useState<TeamInvite[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState('')
  const [email, setEmail] = useState('')
  const [draft, setDraft] = useState({ generate: true, review: false, approve: false, full: false })
  const [copied, setCopied] = useState('')

  const load = useCallback(async () => {
    if (!session.token || !workspace) return
    try {
      const res = await apiCall<{ members: TeamMember[] | null; invites: TeamInvite[] | null }>('/api/team', { workspaceId: workspace.id }, { token: session.token })
      setMembers(Array.isArray(res.members) ? res.members : [])
      setInvites(Array.isArray(res.invites) ? res.invites : [])
      setError('')
    } catch (err) {
      const api = err instanceof ApiError ? err : null
      setError(api ? (api.status === 404 ? 'شاشة الفريق محتاجة نسخة الـworker الجديدة.' : api.message) : messageFor('unknown'))
    }
    try {
      const mine = await apiCall<{ invites: TeamInvite[] }>('/api/team/invites', undefined, { token: session.token, method: 'GET' })
      setMyInvites(Array.isArray(mine.invites) ? mine.invites : [])
    } catch { setMyInvites([]) }
  }, [session.token, workspace])

  useEffect(() => { void load() }, [load])

  const invite = async () => {
    if (!session.token || !workspace) return
    setBusy('invite'); setError(''); setNotice('')
    try {
      await apiCall('/api/team/invite', { workspaceId: workspace.id, email: email.trim(), caps: draft }, { token: session.token })
      setNotice('الدعوة اتسجلت — ابعت الكود ده له.')
      setEmail('')
      await load()
    } catch (err) {
      const api = err instanceof ApiError ? err : null
      setError(api ? api.message : messageFor('unknown'))
    } finally { setBusy('') }
  }

  const patch = async (member: TeamMember, key: 'generate' | 'review' | 'approve' | 'full', value: boolean) => {
    if (!session.token || !workspace) return
    const next = { ...member.caps, [key]: value }
    setBusy(member.userId); setError(''); setNotice('')
    try {
      await apiCall('/api/team/update', { workspaceId: workspace.id, userId: member.userId, caps: next }, { token: session.token })
      setMembers(current => (current || []).map(m => m.userId === member.userId ? { ...m, caps: next } : m))
      setNotice(`صلاحيات ${member.name || member.email} اتحدّثت.`)
    } catch (err) {
      const api = err instanceof ApiError ? err : null
      setError(api ? api.message : messageFor('unknown'))
    } finally { setBusy('') }
  }

  const remove = async (member: TeamMember) => {
    if (!session.token || !workspace) return
    setBusy(member.userId); setError(''); setNotice('')
    try {
      await apiCall('/api/team/remove', { workspaceId: workspace.id, userId: member.userId }, { token: session.token })
      setMembers(current => (current || []).filter(m => m.userId !== member.userId))
      setNotice(`${member.name || member.email} اتشال من المساحة.`)
    } catch (err) {
      const api = err instanceof ApiError ? err : null
      setError(api ? api.message : messageFor('unknown'))
    } finally { setBusy('') }
  }

  const revoke = async (row: TeamInvite) => {
    if (!session.token || !workspace) return
    setBusy(row.id)
    try {
      await apiCall('/api/team/revoke', { workspaceId: workspace.id, inviteId: row.id }, { token: session.token })
      setInvites(current => current.filter(i => i.id !== row.id))
    } catch (err) {
      const api = err instanceof ApiError ? err : null
      setError(api ? api.message : messageFor('unknown'))
    } finally { setBusy('') }
  }

  const accept = async (row: TeamInvite) => {
    if (!session.token) return
    setBusy(row.id); setError(''); setNotice('')
    try {
      const res = await apiCall<{ workspace: { id: string; name: string } | null }>('/api/team/accept', { code: row.code }, { token: session.token })
      setMyInvites(current => current.filter(i => i.id !== row.id))
      if (res.workspace) {
        setNotice(`انضممت لمساحة «${res.workspace.name}».`)
        // الجلسة بتتحدّث من السيرفر عشان المساحة الجديدة تظهر في القايمة.
        window.location.assign(`${import.meta.env.BASE_URL}dashboard`)
      }
    } catch (err) {
      const api = err instanceof ApiError ? err : null
      setError(api ? api.message : messageFor('unknown'))
    } finally { setBusy('') }
  }

  const copy = (text: string, id: string) => {
    void navigator.clipboard?.writeText(text).then(() => { setCopied(id); setTimeout(() => setCopied(''), 1500) }).catch(() => setCopied(''))
  }

  const myCaps: Caps = caps

  return <div className="generic-page">
    <div className="welcome-row">
      <div>
        <div className="eyebrow"><Users size={14} />{tr('مساحة العمل')}</div>
        <h1>{tr('الفريق')}</h1>
        <p>{tr('المدير بيدعو بإيميل، وبيعلّم لكل واحد اللي يقدر يعمله. الصلاحيات بتتفرض على السيرفر، مش بإخفاء أزرار بس.')}</p>
      </div>
      <Badge tone={myCaps.manager ? 'success' : 'info'}>{myCaps.manager ? t('أنت المدير') : t('عضو')}</Badge>
    </div>

    {myInvites.length > 0 && <section className="panel">
      <SectionTitle title={tr('دعواتك')} subtitle={tr('دعوات لمساحات تانية اتبعتت لإيميلك ولسه مفتوحة.')} />
      <div className="invite-list">
        {myInvites.map(row => <div className="invite-row" key={row.id}>
          <div>
            <strong>{row.workspaceName || row.workspaceId}</strong>
            <p className="muted-note">{row.invitedBy ? `من ${row.invitedBy}` : ''}{row.createdAt ? ` · ${formatWhen(row.createdAt)}` : ''}</p>
            <div className="cap-chips">{CAP_ROWS.filter(c => row.caps[c.key as keyof typeof row.caps]).map(c => <span key={c.key}>{CAP_LABEL[c.key]}</span>)}</div>
          </div>
          <button className="button button-primary button-small" disabled={busy === row.id} onClick={() => void accept(row)}><Check size={14} />{tr('اقبل الدعوة')}</button>
        </div>)}
      </div>
    </section>}

    {error && <div className="inline-warn">{error}</div>}
    {notice && <div className="inline-success">{notice}</div>}

    {!myCaps.manager ? <section className="panel">
      <SectionTitle title={tr('صلاحياتك في هذه المساحة')} subtitle={tr('بتتغير من مدير المساحة، والسيرفر بيرفض أي حاجة برّاها.')} />
      <ul className="cap-list">
        {CAP_ROWS.map(row => <li key={row.key} className={myCaps[row.key as keyof Caps] ? 'on' : 'off'}>
          <span className="cap-mark">{myCaps[row.key as keyof Caps] ? <Check size={13} /> : '—'}</span>
          <div><strong>{CAP_LABEL[row.key]}</strong><small>{row.note}</small></div>
        </li>)}
      </ul>
      <p className="muted-note" style={{ marginTop: 12 }}><ShieldCheck size={13} />{tr('مش من صلاحياتك: إدارة الفريق، تغيير الباقة، وتعديل هوية العلامة إلا لو المدير فعّلها لك.')}</p>
    </section> : <>
      <section className="panel">
        <SectionTitle title={tr('الأعضاء')} subtitle={members === null ? t('بيقرأ…') : tn(members.length, 'عضو واحد', '{n} أعضاء')} />
        {members !== null && <div className="responsive-table">
          <table>
            <thead><tr><th>{tr('العضو')}</th><th>{tr('توليد')}</th><th>{tr('مراجعة')}</th><th>{tr('اعتماد')}</th><th>{tr('كل الصلاحيات')}</th><th></th></tr></thead>
            <tbody>
              {members.map(member => <tr key={member.userId}>
                <td>
                  <strong>{member.name || member.email}</strong>
                  <br /><small className="muted-note">{member.email}{member.joinedAt ? ` · انضم ${formatWhen(member.joinedAt)}` : ''}</small>
                </td>
                {(['generate', 'review', 'approve', 'full'] as const).map(key => <td key={key}>
                  <label className={`cap-toggle ${member.manager || member.caps.full ? 'is-locked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={member.manager || member.caps[key]}
                      disabled={member.manager || busy === member.userId}
                      onChange={e => void patch(member, key, e.target.checked)}
                    />
                    <span>{CAP_LABEL[key]}</span>
                  </label>
                </td>)}
                <td>
                  {member.manager
                    ? <Badge tone="success">{tr('المالك')}</Badge>
                    : <button className="button button-outline button-small" disabled={busy === member.userId} onClick={() => void remove(member)}><UserMinus size={13} />{tr('إزالة')}</button>}
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>}
      </section>

      <section className="panel">
        <SectionTitle title={tr('دعوة عضو')} subtitle={tr('الإيميل بياخد كود دعوة. لو عنده حساب بيقبلها من «الفريق»، ولو ماعندوش بيسجّل بنفس الإيميل.')} />
        <div className="invite-form">
          <label className="field">
            <span>{tr('إيميل العضو')}</span>
            <input type="email" dir="ltr" value={email} onChange={e => setEmail(e.target.value)} placeholder="designer@example.com" />
          </label>
          <div className="cap-picker">
            {CAP_ROWS.map(row => <label key={row.key} className="cap-choice">
              <input type="checkbox" checked={draft[row.key as keyof typeof draft]} onChange={e => setDraft(current => ({ ...current, [row.key]: e.target.checked }))} />
              <span>{tr(CAP_LABEL[row.key])}</span>
            </label>)}
          </div>
          <button className="button button-primary" disabled={busy === 'invite' || !email.trim()} onClick={() => void invite()}><UserPlus size={15} /> {busy === 'invite' ? t('بيبعت…') : t('ابعت دعوة')}</button>
        </div>
      </section>

      <section className="panel">
        <SectionTitle title={tr('دعوات مفتوحة')} subtitle={invites.length ? tn(invites.length, 'دعوة واحدة مستنية القبول', '{n} دعوات مستنية القبول') : t('مفيش دعوات مفتوحة.')} />
        {invites.length === 0
          ? <p className="muted-note" style={{ padding: '12px 0' }}>{tr('لما تبعت دعوة، هتظهر هنا بكودها لحد ما تتقبل.')}</p>
          : <div className="invite-list">
            {invites.map(row => <div className="invite-row" key={row.id}>
              <div>
                <strong>{row.email}</strong>
                <p className="muted-note">{row.createdAt ? `اتبعتت ${formatWhen(row.createdAt)}` : ''}</p>
                <div className="cap-chips">{CAP_ROWS.filter(c => row.caps[c.key as keyof typeof row.caps]).map(c => <span key={c.key}>{CAP_LABEL[c.key]}</span>)}</div>
                <code className="invite-code" dir="ltr">{row.code}</code>
              </div>
              <div className="piece-actions">
                <button className="button button-outline button-small" onClick={() => copy(row.code, row.id)}>{copied === row.id ? 'اتنسخ' : <><Copy size={13} />{tr('انسخ الكود')}</>}</button>
                <a className="button button-outline button-small" href={`mailto:${row.email}?subject=${encodeURIComponent(`دعوة للفريق · ${PRODUCT.name}`)}&body=${encodeURIComponent(`دعوتك لمساحة «${workspace?.name || ''}» في ${PRODUCT.name}.\nكود الدعوة: ${row.code}`)}`}><Mail size={13} />{tr('إيميل')}</a>
                <button className="button button-outline button-small" disabled={busy === row.id} onClick={() => void revoke(row)}>{tr('إلغاء')}</button>
              </div>
            </div>)}
          </div>}
      </section>
    </>}
  </div>
}
