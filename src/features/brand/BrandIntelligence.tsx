import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowDownLeft, CheckCircle2, FileText, Globe2, History, Plus, Save, ShieldCheck, Sparkles, Users } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { arabicDigits, type DnaTabId } from '../../data/brand'
import { useBrandData } from './store'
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
  const navigate = useNavigate()

  const tabFields = store.fields.filter(f => f.tab === tab)
  const pendingInTab = (id: DnaTabId) => store.fields.filter(f => f.tab === id && f.status !== 'approved').length

  const head = <ScreenHead
    eyebrow="إدارة العلامة"
    title="ذكاء العلامة"
    subtitle={`كل ما تعرفه المنصة عن «${store.brandName}»: الهوية والجمهور والنبرة والقيود، في إصدار واحد معتمد.`}
    actions={<>
      <Link className="button button-outline" to="/discovery"><Sparkles size={16} /> استوديو الاكتشاف</Link>
      <button className="button button-outline" onClick={store.saveDraft}><Save size={16} /> حفظ كمسودة</button>
      <button className="button button-primary" disabled={!store.pendingFields.length} onClick={() => setApproving(true)}>
        <ShieldCheck size={16} /> اعتماد التغييرات
      </button>
    </>}
  />

  if (state === 'loading') return <div className="brand-page">{head}<Skeletons rows={4} /></div>
  if (state === 'error') return <div className="brand-page">{head}<ErrorState onRetry={retry} /></div>
  if (state === 'forbidden') return <div className="brand-page">{head}<ForbiddenState /></div>
  if (state === 'empty') return <div className="brand-page">{head}
    <EmptyState title="ملف العلامة فاضي" text="لسه مفيش DNA محفوظ لـ«أثر». ابدأ جلسة اكتشاف، والمنصة تستخرج الحقول وتوريك إياها قبل الاعتماد." action={<Link className="button button-primary" to="/discovery">ابدأ استوديو الاكتشاف <ArrowDownLeft size={16} /></Link>} icon={<FileText size={20} />} />
  </div>

  return <div className="brand-page">
    {head}
    <Toast message={store.notice} />
    <div className="bi-layout">
      <div className="bi-main">
        <div className="panel bi-tab-panel">
          <Tabs items={tabs.map(t => ({ ...t, badge: pendingInTab(t.id) ? arabicDigits(pendingInTab(t.id)) : undefined }))} value={tab} onChange={setTab} />
          <div className="bi-fields">
            {tabFields.map(field => <label className="field bi-field" key={field.id}>
              <span className="bi-field-label">{field.label}<StatusBadge status={field.status} /></span>
              <textarea rows={field.value.length > 90 ? 3 : 2} value={field.value} onChange={e => store.setField(field.id, e.target.value)} />
              <small className="bi-field-meta">
                {field.source ? <><FileText size={12} /> المصدر: {field.source}</> : <>مصدر غير محدد</>}
                {field.hint ? <em> · {field.hint}</em> : null}
              </small>
            </label>)}
          </div>

          {tab === 'audience' && <div className="bi-segments">
            <div className="bi-subhead"><h3>شرائح الجمهور</h3><span>٣ شرائح معتمدة في الـDNA</span></div>
            <div className="bi-segment-grid">
              {[
                { name: 'شاربو القهوة المختصة', age: '٢٥–٣٨', need: 'نكهة واضحة وشفافية مصدر', obj: 'السعر أعلى من المتجر', ch: 'إنستغرام · تيك توك' },
                { name: 'أصحاب المقاهي والشركاء', age: '٣٠–٥٠', need: 'توريد منتظم وتدريب', obj: 'تقلّب السعر بين المواسم', ch: 'لينكدإن · زيارات' },
                { name: 'الباحثون عن هدية', age: '٢٨–٤٥', need: 'تغليف وبطاقة رسالة', obj: 'لا يعرفون الفرق بين المحاصيل', ch: 'بحث جوجل · متجر' },
              ].map(seg => <div className="bi-segment" key={seg.name}>
                <div className="bi-segment-head"><strong>{seg.name}</strong><Badge tone="info">{seg.age}</Badge></div>
                <p><span>يحتاج:</span> {seg.need}</p>
                <p><span>يعترض:</span> {seg.obj}</p>
                <p className="bi-segment-channels"><Users size={13} /> {seg.ch}</p>
              </div>)}
            </div>
          </div>}

          {tab === 'voice' && <div className="bi-rules">
            <div className="bi-subhead"><h3>قواعد النبرة</h3><Link className="text-button" to="/writing-profiles">أنماط الكتابة <ArrowDownLeft size={14} /></Link></div>
            <div className="bi-rule-cols">
              <div className="bi-rule-col">
                <h4><CheckCircle2 size={15} /> نقول</h4>
                <ul><li>نبدأ بفعل، وننتهي بسؤال بسيط.</li><li>نصف النكهة بمقارنة مألوفة: تمر، لوز، عسل.</li><li>نكتب اسم المزرعة والموسم في كل مرة.</li></ul>
              </div>
              <div className="bi-rule-col dont">
                <h4><ShieldCheck size={15} /> لا نقول</h4>
                <ul><li>لا «الأفضل في العالم» ولا أرقام بلا مصدر.</li><li>لا نخاطب القارئ بـ«عزيزي العميل».</li><li>لا أسعار في المحتوى التحريري.</li></ul>
              </div>
            </div>
          </div>}

          {tab === 'facts' && <div className="bi-facts">
            <div className="bi-subhead"><h3>الحقائق والمصادر والقيود</h3><span>٩ بنود · ٧ موثّقة</span></div>
            <div className="responsive-table">
              <table>
                <thead><tr><th>البند</th><th>النوع</th><th>التفصيل</th><th>الحالة</th></tr></thead>
                <tbody>
                  {[
                    { kind: 'حقيقة', title: 'دفعات التحميص', detail: 'لا تزيد عن ١٢ كجم للدفعة، تحميص أسبوعي.', ok: true },
                    { kind: 'حقيقة', title: 'المصدر', detail: 'مزارع واحد لكل موسم، ويُكتب اسمه على الكيس.', ok: true },
                    { kind: 'مصدر', title: 'دليل الهوية V1.4', detail: 'PDF · اعتُمد في ١٨ ديسمبر ٢٠٢٦.', ok: true },
                    { kind: 'قيد', title: 'الأسعار', detail: 'لا تُذكر في المحتوى التحريري؛ تُحدّث شهريًا في المتجر.', ok: true },
                    { kind: 'قيد', title: 'المحتوى الموجّه لمصر', detail: 'لا مفردات خليجية في النص الرئيسي.', ok: false },
                  ].map(row => <tr key={row.title}><td>{row.title}</td><td>{row.kind}</td><td className="bi-cell-wrap">{row.detail}</td><td><Badge tone={row.ok ? 'success' : 'warning'}>{row.ok ? 'موثّق' : 'يحتاج تأكيد'}</Badge></td></tr>)}
                </tbody>
              </table>
            </div>
          </div>}
        </div>
      </div>

      <aside className="bi-aside">
        <section className="panel bi-completion">
          <div className="bi-completion-top">
            <div>
              <Badge tone="success">الإصدار النشط {store.activeVersion.label}</Badge>
              <h3>اكتمال الـDNA</h3>
              <p>{arabicDigits(store.fields.filter(f => f.status === 'approved').length)} من {arabicDigits(store.fields.length)} حقلًا معتمدًا</p>
            </div>
            <div className="bi-donut" style={{ background: `conic-gradient(var(--primary) 0 ${store.completion}%,var(--border) ${store.completion}% 100%)` }}>
              <div><strong>{arabicDigits(store.completion)}٪</strong></div>
            </div>
          </div>
          <div className="bi-completion-list">
            {tabs.map(t => {
              const total = store.fields.filter(f => f.tab === t.id).length
              const ok = store.fields.filter(f => f.tab === t.id && f.status === 'approved').length
              return <button key={t.id} className="bi-completion-row" onClick={() => setTab(t.id)}>
                <span>{sectionLabels[t.id]}</span>
                <span className="bi-completion-value">{arabicDigits(ok)}/{arabicDigits(total)}</span>
                <Badge tone={ok === total ? 'success' : ok > 0 ? 'warning' : 'neutral'}>{ok === total ? 'مكتمل' : ok > 0 ? 'ناقص' : 'فاضي'}</Badge>
              </button>
            })}
          </div>
          <div className="bi-completion-foot">
            <span>آخر اعتماد: ١٨ ديسمبر ٢٠٢٦</span>
            <Link className="text-button" to="/dna-versions"><History size={14} /> سجل الإصدارات</Link>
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
          <p>{arabicDigits(store.pendingFields.length)} حقلًا اتغيّر ومحتاج اعتماد قبل ما يدخل الـDNA.</p>
          <ul>{store.pendingFields.slice(0, 3).map(f => <li key={f.id}>{f.label}</li>)}</ul>
        </section>}
      </aside>
    </div>

    {approving && <Modal title="اعتماد إصدار جديد من الـDNA" onClose={() => setApproving(false)} footer={<>
      <button className="button button-outline" onClick={() => setApproving(false)}>إلغاء</button>
      <button className="button button-primary" onClick={() => { store.approve(reason); setApproving(false); setReason(''); navigate('/dna-versions') }}>اعتماد ونشر</button>
    </>}>
      <p>هيتعمل إصدار جديد {arabicDigits(store.versions.length + 1)} فيه {arabicDigits(store.pendingFields.length)} تغيير. الإصدار الحالي {store.activeVersion.label} هيفضل في السجل، والمحتوى القديم يفضل مربوط بيه.</p>
      <label className="field"><span>سبب التغيير</span><textarea rows={3} value={reason} onChange={e => setReason(e.target.value)} placeholder="مثال: تحديث نبرة التواصل بعد ملاحظات فريق المحتوى." /></label>
    </Modal>}
  </div>
}

function Pen() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
}
