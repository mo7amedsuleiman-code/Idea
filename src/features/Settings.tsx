import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Building2, Settings as SettingsIcon } from 'lucide-react'
import { Badge } from '../components/ui/Badge'
import { SectionTitle } from '../components/ui/SectionTitle'
import { arabicDigits } from '../data/brand'
import { useBrandData } from './brand/store'
import { useSession } from '../lib/session'
import { ApiError, apiCall, messageFor } from '../lib/api'

// الإعدادات: بيانات حقيقية بس — اسم المساحة (بيتحفظ على السيرفر)، الحساب،
// رقم الواتساب، مستواك في التسويق، والنسخة والحذف. مفيش مفتاح وهمي هنا.
export function Settings() {
  const store = useBrandData()
  const session = useSession()
  const navigate = useNavigate()
  const workspace = session.activeWorkspace
  const workspaceId = workspace?.id ?? ''

  const [nameDraft, setNameDraft] = useState(workspace?.name ?? '')
  const [nameBusy, setNameBusy] = useState(false)
  const [nameNote, setNameNote] = useState('')
  const [phoneDraft, setPhoneDraft] = useState(session.user?.phone ?? '')
  const [phoneBusy, setPhoneBusy] = useState(false)
  const [phoneNote, setPhoneNote] = useState('')
  const [dataNotice, setDataNotice] = useState('')
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteWord, setDeleteWord] = useState('')
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const saveName = async () => {
    const name = nameDraft.trim()
    if (!name) { setNameNote('اكتب اسم المساحة.'); return }
    if (name === workspace?.name) { setNameNote('الاسم زي ما هو.'); return }
    setNameBusy(true); setNameNote('')
    try {
      await session.renameWorkspace(workspaceId, name)
      setNameNote('اسم المساحة اتحفظ.')
    } catch (err) {
      const api = err instanceof ApiError ? err : null
      setNameNote(api ? (api.status === 404 ? 'تغيير الاسم محتاج نسخة الـworker الجديدة.' : api.message) : messageFor('unknown'))
    } finally {
      setNameBusy(false)
    }
  }

  const savePhone = async () => {
    if (!session.token) { setPhoneNote('محتاج تسجيل دخول عشان تحفظ الرقم.'); return }
    setPhoneBusy(true); setPhoneNote('')
    try {
      const res = await apiCall<{ phone: string | null }>('/api/account/phone', { phone: phoneDraft.trim() }, { token: session.token })
      setPhoneNote(res.phone ? 'تم حفظ الرقم.' : 'تم مسح الرقم.')
    } catch (err) {
      const api = err instanceof ApiError ? err : null
      setPhoneNote(api ? (api.status === 404 ? 'حفظ الرقم محتاج نسخة الـworker الجديدة.' : api.message) : messageFor('unknown'))
    } finally {
      setPhoneBusy(false)
    }
  }

  // تصدير نسخة من بياناتك: المستند اللي في المتصفح هو نفس اللي على السيرفر.
  const exportData = () => {
    try {
      const raw = localStorage.getItem('siyaq.workspace')
      const payload = { exportedAt: new Date().toISOString(), account: session.user, workspace: raw ? JSON.parse(raw) : null }
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'siyaq-export.json'
      link.click()
      URL.revokeObjectURL(url)
      setDataNotice('نزلت نسخة من بياناتك.')
    } catch { setDataNotice('مقدرناش نجهّز النسخة. جرّب تاني.') }
  }

  const deleteAccount = async () => {
    if (!session.token) { setDeleteError('محتاج تسجيل دخول.'); return }
    setDeleteBusy(true); setDeleteError('')
    try {
      await apiCall('/api/account/delete', { confirm: 'DELETE' }, { token: session.token })
      try {
        localStorage.removeItem('siyaq.workspace')
        localStorage.removeItem('siyaq.workspace.owner')
        localStorage.removeItem('siyaq.workspace.sync.v1')
        localStorage.removeItem('siyaq.workspace.pre-account')
        sessionStorage.removeItem('siyaq.lastRequest')
      } catch { /* التخزين مقفول */ }
      await session.signOut()
      navigate('/', { replace: true })
    } catch (err) {
      const api = err instanceof ApiError ? err : null
      setDeleteError(api ? (api.status === 404 ? 'حذف الحساب محتاج نسخة الـworker الجديدة.' : api.message) : messageFor('unknown'))
    } finally {
      setDeleteBusy(false)
    }
  }

  return <div className="generic-page">
    <div className="welcome-row">
      <div>
        <div className="eyebrow"><SettingsIcon size={14} /> مساحة العمل</div>
        <h1>الإعدادات</h1>
        <p>بيانات حسابك ومساحتك. اللي بيتحفظ هنا بيتحفظ على السيرفر، مش في المتصفح بس.</p>
      </div>
    </div>

    <section className="panel">
      <SectionTitle title="مساحة العمل" subtitle="الاسم اللي بيظهر في الهيدر وفي كل شاشة." />
      <div className="settings-grid">
        <label className="field">
          <span>اسم المساحة</span>
          <input type="text" value={nameDraft} maxLength={80} onChange={e => setNameDraft(e.target.value)} placeholder="مساحة علامتي" />
          <small className="field-note">حتى ٨٠ حرفًا. يظهر لفريق المنصة في طلبات الاشتراك والتنفيذ.</small>
        </label>
        <label className="field">
          <span>الباقة</span>
          <div className="settings-static">
            <Badge tone={store.plan.managed && store.planAssigned ? 'success' : 'neutral'}>{store.planAssigned ? `${store.plan.label} · ${store.plan.managed ? 'منصة + تنفيذ' : 'منصة فقط'}` : 'مفيش باقة مفعّلة'}</Badge>
            <Link className="text-button" to="/billing">إدارة الاشتراك</Link>
          </div>
          <small className="field-note">{!store.planAssigned ? 'اختار باقة من صفحة الاشتراك، والفريق بيفعّلها على الحساب.' : `${store.plan.limit === null ? 'بلا حد أعلى للمنشورات' : `${arabicDigits(store.plan.limit)} منشور شهريًا`} · تغيير الباقة بيروح طلب للأدمن.`}</small>
        </label>
      </div>
      <div className="form-actions">
        <span className="muted-note">{nameNote}</span>
        <button className="button button-outline button-small" disabled={nameBusy} onClick={() => void saveName()}>{nameBusy ? 'بيحفظ…' : 'حفظ الاسم'}</button>
      </div>
    </section>

    <section className="panel">
      <SectionTitle title="الحساب" subtitle="بريدك للدخول، ورقم الواتساب اللي الفريق بيتواصل عليه." />
      <div className="settings-grid">
        <label className="field">
          <span>البريد الإلكتروني</span>
          <input type="email" dir="ltr" value={session.user?.email ?? ''} readOnly />
          <small className="field-note">البريد مش بيتغير من هنا.</small>
        </label>
        <label className="field">
          <span>رقم التليفون (واتساب)</span>
          <input type="tel" dir="ltr" value={phoneDraft} onChange={e => setPhoneDraft(e.target.value)} placeholder="+966501234567" />
          <small className="field-note">بكود الدولة. بيظهر لفريق المنصة عشان يتواصل معاك على واتساب في أمور الحساب والاشتراك.</small>
        </label>
      </div>
      <div className="form-actions">
        <span className="muted-note">{phoneNote}</span>
        <button className="button button-outline button-small" disabled={phoneBusy} onClick={() => void savePhone()}>{phoneBusy ? 'بيحفظ…' : 'حفظ الرقم'}</button>
      </div>
    </section>

    <section className="panel">
      <SectionTitle title="طريقة الشغل" subtitle="تفضيلات تُحفظ مع المساحة وتؤثر على واجهة الإنشاء." />
      <div className="field">
        <span>مستواك في التسويق</span>
        <div className="seg-pair" role="group" aria-label="مستواك في التسويق">
          <button type="button" className={`seg-option ${store.marketingExpert ? '' : 'is-active'}`} onClick={() => store.setMarketingExpert(false)}>غير متخصص في التسويق</button>
          <button type="button" className={`seg-option ${store.marketingExpert ? 'is-active' : ''}`} onClick={() => store.setMarketingExpert(true)}>متخصص في التسويق</button>
        </div>
        <small className="field-note">أسماء الإطارات التسويقية ظاهرة في شاشة الإنشاء لأي حد، والاختيار ده مش بيخفيها.</small>
      </div>
    </section>

    <section className="panel">
      <SectionTitle title="بياناتك" subtitle="نسخة كاملة من بياناتك، أو حذف الحساب نهائيًا." />
      <div className="form-actions">
        <span className="muted-note">{dataNotice}</span>
        <div className="piece-actions">
          <button className="button button-outline button-small" onClick={() => exportData()}>نزّل نسخة من بياناتك</button>
          <button className="button button-danger button-small" onClick={() => { setDeleteOpen(true); setDeleteWord(''); setDeleteError('') }}>احذف الحساب</button>
        </div>
      </div>
      <p className="muted-note" style={{ marginTop: 10 }}><Building2 size={13} /> المساحة «{workspace?.name || '—'}» ودورك فيها: {workspace?.role === 'owner' ? 'مالك' : workspace?.role || '—'}.</p>
    </section>

    {deleteOpen && <div className="modal-backdrop" onClick={() => setDeleteOpen(false)}><div className="modal-card" onClick={e => e.stopPropagation()}>
      <div className="modal-head"><h3>حذف الحساب</h3><button className="icon-button" onClick={() => setDeleteOpen(false)}>×</button></div>
      <p>الحذف نهائي: بيتشال حسابك، ومساحاتك اللي إنت صاحبها، ومستنداتها ونسخها المحفوظة، وطلبات التنفيذ والاشتراك، وجلساتك وأكواد الاسترجاع.</p>
      <p className="muted-note">اللي مابيتشالش: عدّاد استخدام أكواد الدعوة، وأي محتوى كان اتبعت لموديل جوجل قبل الحذف، والإيميلات اللي اتبعتت بالفعل.</p>
      <label className="field"><span>اكتب «حذف» عشان تتأكد</span><input type="text" value={deleteWord} onChange={e => setDeleteWord(e.target.value)} /></label>
      {deleteError && <div className="inline-warn">{deleteError}</div>}
      <div className="modal-actions">
        <button className="button button-outline" onClick={() => setDeleteOpen(false)}>إلغاء</button>
        <button className="button button-danger" disabled={deleteBusy || deleteWord.trim() !== 'حذف'} onClick={() => void deleteAccount()}>{deleteBusy ? 'بيحذف…' : 'احذف الحساب نهائيًا'}</button>
      </div>
    </div></div>}
  </div>
}
