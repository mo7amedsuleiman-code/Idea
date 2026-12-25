import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowDownLeft, CheckCircle2, FileText, Globe2, History, IdCard, LifeBuoy, Plus, Save, ShieldCheck, Sparkles, Users } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { arabicDigits, fieldMax, type DnaTabId } from '../../data/brand'
import { useBrandData } from './store'
import { useSession } from '../../lib/session'
import { requestIdentityHelp } from '../../lib/api'
import { EmptyState, ErrorState, ForbiddenState, Modal, Progress, ScreenHead, Skeletons, StatusBadge, Tabs, Toast, useScreenState } from './parts'

const tabs: { id: DnaTabId; label: string }[] = [
  { id: 'identity', label: 'الهوية والرؤية والرسالة' },
  { id: 'audience', label: 'الجمهور المستهدف' },
  { id: 'positioning', label: 'القيمة المقترحة والتموضع' },
  { id: 'voice', label: 'الشخصية ونبرة العلامة' },
  { id: 'facts', label: 'الحقائق والمصادر والقيود' },
]

const sectionLabels: Record<DnaTabId, string> = {
  identity: 'الهوية والتموضع',
  audience: 'الجمهور المستهدف',
  positioning: 'القيمة المقترحة',
  voice: 'نبرة التواصل',
  facts: 'الحقائق والقيود',
}

export function BrandIntelligence() {
  const store = useBrandData()
  const { state, retry } = useScreenState()
  const [tab, setTab] = useState<DnaTabId>('identity')
  const [approving, setApproving] = useState(false)
  const [reason, setReason] = useState('')
  // طلب مساعدة سياق: اختياري بالكامل، ومفيش سعر ولا مدة في الكود.
  const [helpOpen, setHelpOpen] = useState(false)
  const [helpNote, setHelpNote] = useState('')
  // السعر بيتختار في المودال: ١٠٠ جنيه جوّه مصر، ٥٠ دولار برّاها. مفيش تحويل
  // عملة ولا ضريبة ولا دفع — الطلب بس، والفلوس بتترتب في المكالمة.
  const [helpPrice, setHelpPrice] = useState<'EGP' | 'USD' | ''>('')
  const [helpSentPrice, setHelpSentPrice] = useState('')
  const [helpBusy, setHelpBusy] = useState(false)
  const [helpError, setHelpError] = useState('')
  const [helpSent, setHelpSent] = useState(false)
  const session = useSession()
  const navigate = useNavigate()

  const sendHelp = async () => {
    if (helpBusy) return
    const workspaceId = session.activeWorkspace?.id
    if (!session.token || !workspaceId) { setHelpError('الطلب محتاج تسجيل دخول. سجّل دخول وجرّب تاني.'); return }
    if (!helpPrice) { setHelpError('اختار السعر الأول.'); return }
    setHelpBusy(true); setHelpError('')
    try {
      const res = await requestIdentityHelp(session.token, workspaceId, helpNote, helpPrice)
      setHelpSentPrice(res.price || (helpPrice === 'EGP' ? '١٠٠ جنيه مصري' : '٥٠ دولار'))
      setHelpSent(true); setHelpOpen(false); setHelpNote(''); setHelpPrice('')
    } catch {
      setHelpError('الطلب ما وصلش. جرّب تاني بعد شوية.')
    } finally { setHelpBusy(false) }
  }

  const tabFields = store.fields.filter(f => f.tab === tab)
  const pendingInTab = (id: DnaTabId) => store.fields.filter(f => f.tab === id && f.status !== 'approved').length

  const head = <ScreenHead
    eyebrow="إدارة العلامة"
    title="هوية علامتك التجارية"
    subtitle="المرجع المعتمد لهوية علامتك، جمهورها، نبرتها، وقيودها في نسخة واحدة."
    actions={<>
      <button className="button button-outline" onClick={store.saveDraft}><Save size={16} /> حفظ كمسودة</button>
      <button className="button button-primary" disabled={!store.pendingFields.length} onClick={() => setApproving(true)}>
        <ShieldCheck size={16} /> اعتماد التغييرات
      </button>
    </>}
  />

  // الزرارين قُرّة واحدة: بناء الهوية هو الطريق الأساسي، والمساعدة المدفوعة
  // اختيار جانبه — السطر تحتهم بيقول ده صريح.
  const identityActions = <div className="bi-identity-pair">
    <div className="bi-identity-buttons">
      <Link className="button button-primary" to="/discovery"><IdCard size={16} /> ابني هوية (DNA) العلامة</Link>
      <button className="button button-outline" onClick={() => setHelpOpen(true)}><LifeBuoy size={16} /> اطلب مساعدة سياق</button>
    </div>
    <p>البناء ذاتي ومجاني، والمساعدة اختيارية.</p>
    {helpSent && <p className="bi-identity-sent">وصل طلبك — حد من فريق سياق هيتواصل معاك. السعر المختار: {helpSentPrice}.</p>}
  </div>

  const helpModal = helpOpen && <Modal title="اطلب مساعدة سياق" onClose={() => setHelpOpen(false)} footer={<>
    <button className="button button-outline" onClick={() => setHelpOpen(false)}>إلغاء</button>
    <button className="button button-primary" disabled={helpBusy || !helpPrice} onClick={() => void sendHelp()}>{helpBusy ? 'بيبعت…' : 'ابعت الطلب'}</button>
  </>}>
    <p>هنبني هوية علامتك معاك: نقرا ملفاتك، ونسألك اللي ناقص، ونطلع نسخة معتمدة جاهزة للاستخدام. اختار السعر المناسب لك، والفلوس بتترتب في المكالمة.</p>
    <div className="bi-price-options" role="radiogroup" aria-label="السعر">
      {([['EGP', '١٠٠ جنيه مصري', 'داخل مصر'], ['USD', '٥٠ دولار', 'خارج مصر']] as const).map(([id, price, where]) =>
        <button key={id} role="radio" aria-checked={helpPrice === id} className={`bi-price-option ${helpPrice === id ? 'on' : ''}`} onClick={() => setHelpPrice(id)}>
          <strong>{price}</strong><small>{where}</small>
        </button>)}
    </div>
    <label className="field"><span>حاجة تحب تقولها قبل ما نكلمك؟ (اختياري)</span>
      <textarea rows={3} value={helpNote} onChange={e => setHelpNote(e.target.value)} placeholder="مثال: عندنا دليل هوية قديم ومحتاجين نحدّثه" />
    </label>
    {helpError && <div className="inline-warn">{helpError}</div>}
  </Modal>

  if (state === 'loading') return <div className="brand-page">{head}<Skeletons rows={4} /></div>
  if (state === 'error') return <div className="brand-page">{head}<ErrorState onRetry={retry} /></div>
  if (state === 'forbidden') return <div className="brand-page">{head}<ForbiddenState /></div>
  if (state === 'empty' || store.fields.length === 0) return <div className="brand-page">{head}
    {identityActions}
    {helpModal}
    <EmptyState title="ملف العلامة فاضي" text="لسه مفيش هوية محفوظة. ابدأ جلسة اكتشاف، والمنصة تستخرج الحقول وتوريك إياها قبل الاعتماد." icon={<FileText size={20} />} />
  </div>

  return <div className="brand-page">
    {head}
    {identityActions}
    {helpModal}
    <Toast message={store.notice} />
    <div className="bi-layout">
      <div className="bi-main">
        <div className="panel bi-tab-panel">
          <Tabs items={tabs.map(t => ({ ...t, badge: pendingInTab(t.id) ? arabicDigits(pendingInTab(t.id)) : undefined }))} value={tab} onChange={setTab} />
          <div className="bi-fields">
            {tabFields.map(field => {
              const max = fieldMax(field.id)
              return <label className="field bi-field" key={field.id}>
                <span className="bi-field-label">{field.label}<StatusBadge status={field.status} /></span>
                <GrowingTextarea value={field.value} onChange={value => store.setField(field.id, value)} label={field.label} max={max} />
                <small className="bi-field-meta">
                  {field.source ? <><FileText size={12} /> المصدر: {field.source}</> : <>مصدر غير محدد</>}
                  {field.hint ? <em> · {field.hint}</em> : null}
                  {max === undefined
                    ? <span className="bi-field-count bi-field-open">{arabicDigits(field.value.length)} حرفًا · قائمة بلا حد</span>
                    : <span className={`bi-field-count${field.value.length > max ? ' is-over' : field.value.length >= max ? ' is-full' : ''}`}>
                        {arabicDigits(field.value.length)} / {arabicDigits(max)} حرفًا
                        {field.value.length > max
                          ? ' — أطول من الحد، اختصره'
                          : field.value.length >= max ? ' — وصلت للحد' : ''}
                      </span>}
                </small>
              </label>
            })}
          </div>

          {tab === 'audience' && <div className="bi-segments">
            <div className="bi-subhead"><h3>شرائح الجمهور</h3><span>{store.fields.filter(f => f.tab === 'audience').length ? `${arabicDigits(store.fields.filter(f => f.tab === 'audience').length)} شريحة في الملف` : 'مفيش شرائح بعد'}</span></div>
            {store.fields.some(f => f.tab === 'audience')
              ? <p className="muted-note">الشرائح مكتوبة فوق في حقول «الجمهور المستهدف». تُستخدم كما هي في كل توليد.</p>
              : <p className="muted-note">لسه مفيش شرائح جمهور في ملف العلامة. ابدأ جلسة اكتشاف، والمنصة تستخرجها معاك.</p>}
          </div>}

          {tab === 'voice' && <div className="bi-rules">
            <div className="bi-subhead"><h3>قواعد النبرة</h3><Link className="text-button" to="/writing-profiles">أنماط الكتابة <ArrowDownLeft size={14} /></Link></div>
            <p className="muted-note">قواعد النبرة بقت جوه نمط الكتابة نفسه: افتح «أنماط الكتابة» واكتب «نقول» و«لا نقول» في النمط اللي بتستخدمه.</p>
          </div>}

          {tab === 'facts' && <div className="bi-facts">
            <div className="bi-subhead"><h3>الحقائق والمصادر والقيود</h3><span>{arabicDigits(store.extracts.length)} مستخرج من المستندات</span></div>
            {store.extracts.length
              ? <p className="muted-note">المستخرجات بانتظار قبولك في «استوديو الاكتشاف».</p>
              : <p className="muted-note">مفيش حقائق أو مصادر أو قيود مسجّلة. ارفع مستندًا في «استوديو الاكتشاف» والمنصة تستخرج منه.</p>}
          </div>}
        </div>
      </div>

      <aside className="bi-aside">
        <section className="panel bi-completion">
          <div className="bi-completion-top">
            <div>
              <Badge tone="success">النسخة الحالية: {store.versionOrdinalOf(store.activeVersion?.id)}</Badge>
              <h3>اكتمال الهوية</h3>
              <p>{arabicDigits(store.fields.filter(f => f.status === 'approved' && f.value.trim().length > 0).length)} من {arabicDigits(store.fields.length)} حقلًا معتمدًا</p>
            </div>
            <div className="bi-donut" style={{ background: `conic-gradient(var(--primary) 0 ${store.completion}%,var(--border) ${store.completion}% 100%)` }}>
              <div><strong>{arabicDigits(store.completion)}٪</strong></div>
            </div>
          </div>
          <div className="bi-completion-list">
            {tabs.map(t => {
              const total = store.fields.filter(f => f.tab === t.id).length
              const ok = store.fields.filter(f => f.tab === t.id && f.status === 'approved' && f.value.trim().length > 0).length
              return <button key={t.id} className="bi-completion-row" onClick={() => setTab(t.id)}>
                <span>{sectionLabels[t.id]}</span>
                <span className="bi-completion-value">{arabicDigits(ok)}/{arabicDigits(total)}</span>
                <Badge tone={ok === total ? 'success' : ok > 0 ? 'warning' : 'neutral'}>{ok === total ? 'مكتمل' : ok > 0 ? 'ناقص' : 'فاضي'}</Badge>
              </button>
            })}
          </div>
          <div className="bi-completion-foot">
            <span>آخر اعتماد: ١٨ ديسمبر ٢٠٢٦</span>
            <Link className="text-button" to="/dna-versions"><History size={14} /> نسخ الهوية</Link>
          </div>
        </section>

        <section className="panel bi-side-card">
          <h3>روابط سريعة</h3>
          <Link to="/writing-profiles"><Pen /> أنماط الكتابة<span>٣ أنماط</span></Link>
          <Link to="/markets"><Globe2 size={15} /> الأسواق واللهجات<span>٤ أسواق</span></Link>
          <Link to="/discovery"><Sparkles size={15} /> استوديو الاكتشاف<span>٧ أسئلة</span></Link>
        </section>

        {store.pendingFields.length > 0 && <section className="panel bi-side-card bi-pending">
          <h3>تغييرات غير معتمدة</h3>
          <p>{arabicDigits(store.pendingFields.length)} حقلًا اتغيّر ومحتاج اعتماد قبل ما يدخل الهوية.</p>
          <ul>{store.pendingFields.slice(0, 3).map(f => <li key={f.id}>{f.label}</li>)}</ul>
        </section>}
      </aside>
    </div>

    {approving && <Modal title="اعتماد نسخة جديدة من الهوية" onClose={() => setApproving(false)} footer={<>
      <button className="button button-outline" onClick={() => setApproving(false)}>إلغاء</button>
      <button className="button button-primary" onClick={() => { store.approve(reason); setApproving(false); setReason(''); navigate('/dna-versions') }}>اعتماد ونشر</button>
    </>}>
      <p>هنحفظ نسخة جديدة فيها {arabicDigits(store.pendingFields.length)} تغيير. نسختك الحالية ({store.versionOrdinalOf(store.activeVersion?.id)}) هتفضل في السجل، والمنشورات القديمة تفضل مربوطة بيها.</p>
      <label className="field"><span>سبب التغيير</span><textarea rows={3} value={reason} onChange={e => setReason(e.target.value)} placeholder="مثال: تحديث نبرة التواصل بعد ملاحظات فريق المحتوى." /></label>
    </Modal>}
  </div>
}

function Pen() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
}

// خانة الحقل بتكبر مع نصها بدل ما تعمل سكرول جوه نفسها: القيمة كاملة باينة،
// ومفيش شريط تمرير جوه البلوك لا بالطول ولا بالعرض.
function GrowingTextarea({ value, onChange, label, max }: { value: string; onChange: (value: string) => void; label: string; max?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const fit = () => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    // scrollHeight بيقيس المحتوى جوّه الحواف، والارتفاع بيشمل الحواف: الفرق
    // (سطرين بورد) بيتزاد عشان ما يفضلش شريط تمرير بربع سطر.
    el.style.height = `${el.scrollHeight + (el.offsetHeight - el.clientHeight)}px`
  }
  useEffect(fit, [value])
  useEffect(() => {
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  // الحقل بيقف عند السقف بنفسه: القيمة اللي بتتكتب هي اللي بتتبعت، فمفيش قص
  // بعد كده. العدّاد تحته بيقول الباقي قبل ما يوصل.
  return <textarea ref={ref} rows={2} value={value} aria-label={label} maxLength={max} onChange={e => onChange(e.target.value)} />
}
