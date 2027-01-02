import { t as tr, t, tf, num } from '../../i18n'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowDownLeft, CheckCircle2, FileText, Globe2, History, IdCard, LifeBuoy, Plus, Save, ShieldCheck, Trash2, Users } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { arabicDigits, DEFAULT_FIELD_MAX, fieldMax, type DnaField, type DnaTabId } from '../../data/brand'
import { useBrandData } from './store'
import { useSession } from '../../lib/session'
import { EmptyState, ErrorState, ForbiddenState, Modal, Progress, ScreenHead, Skeletons, StatusBadge, Tabs, Toast, useScreenState } from './parts'
import { PRODUCT } from '../../data/product'

// الطبقات هي الأقسام: نفس التابات الخمسة، بس مسمّاة باسم الطبقة اللي المحرك
// بيقرأ منها، وتحتها سطر بيقول إمتى الطبقة دي بتتبعت مع الطلب.
const tabs: { id: DnaTabId; label: string }[] = [
  { id: 'identity', label: 'الأساسية · الهوية والرؤية' },
  { id: 'positioning', label: 'الأساسية · التموضع والوعد' },
  { id: 'voice', label: 'النبرة والرسائل' },
  { id: 'audience', label: 'الجمهور' },
  { id: 'facts', label: 'القيود والحقائق' },
];

const layerNotes: Record<DnaTabId, string> = {
  identity: 'بتتبعت مع كل طلب — دي أساس الهوية.',
  positioning: 'بتتبعت مع كل طلب.',
  voice: 'بتتبعت مع كل طلب، ونمط الكتابة بيضيف عليها.',
  audience: 'بتتبعت مع السوشيال والإعلانات والردود، وبتتخطى نصوص الواجهة.',
  facts: 'بتتبعت مع كل طلب كطبقة قيود، عشان ما يتقالش حاجة تخالفها.',
};

const sectionLabels: Record<DnaTabId, string> = {
  identity: 'الأساسية · الهوية',
  audience: 'الجمهور',
  positioning: 'الأساسية · التموضع',
  voice: 'النبرة والرسائل',
  facts: 'القيود والحقائق',
}

export function BrandIntelligence() {
  const store = useBrandData()
  const { state, retry } = useScreenState()
  const [tab, setTab] = useState<DnaTabId>('identity')
  const [approving, setApproving] = useState(false)
  const [reason, setReason] = useState('')
  const navigate = useNavigate()

  // أسطر الشرائح والحقائق ليها قسمها اللي بيعرضها بزرار إضافة وتعديل وحذف،
  // فما تتكررش في قايمة الحقول.
  const tabFields = store.fields.filter(f => f.tab === tab && !isEntryField(f.id))
  // القسم بيفضل «فاضي» بس لو مفيش حقول ولا أسطر: تاب الجمهور اللي فيه شرائح
  // مش فاضي، والسطر اللي بيقول ابدأ جلسة اكتشاف مكانه ما يظهرش فوقها.
  const tabEmpty = tabFields.length === 0 && !store.fields.some(f => f.tab === tab && isEntryField(f.id))
  const pendingInTab = (id: DnaTabId) => store.fields.filter(f => f.tab === id && f.status !== 'approved').length

  const head = <ScreenHead
    eyebrow={t('إدارة العلامة')}
    title={tr('هوية علامتك التجارية')}
    subtitle={tr('المرجع المعتمد لهوية علامتك، جمهورها، نبرتها، وقيودها في نسخة واحدة.')}
    actions={<>
      <button className="button button-outline" onClick={() => store.saveNow()}><Save size={16} />{tr('حفظ')}</button>
    </>}
  />

  // الزرارين قُرّة واحدة: بناء الهوية هو الطريق الأساسي. زرار المساعدة واقف
  // في مكانه بنفس شكله، لكنه مش بيعمل حاجة: مفيش مودال، مفيش طلب بيتكتب،
  // ومفيش أي أثر. aria-disabled + pointer-events:none، ومش لينك ولا زرار
  // بيفتح حاجة.
  const identityActions = <div className="bi-identity-pair">
    <div className="bi-identity-buttons">
      <Link className="button button-primary" to="/discovery"><IdCard size={16} />{tr('ابني هوية (DNA) العلامة')}</Link>
      <button type="button" className="button button-outline bi-help-inert" aria-disabled="true" tabIndex={-1}><LifeBuoy size={16} /> {tf('اطلب مساعدة {name}', { name: PRODUCT.name })}</button>
    </div>
    <p>{tr('البناء ذاتي ومجاني، والمساعدة اختيارية.')}</p>
  </div>

  if (state === 'loading') return <div className="brand-page">{head}<Skeletons rows={4} /></div>
  if (state === 'error') return <div className="brand-page">{head}<ErrorState onRetry={retry} /></div>
  if (state === 'forbidden') return <div className="brand-page">{head}<ForbiddenState /></div>
  if (state === 'empty' || store.fields.length === 0) return <div className="brand-page">{head}
    {identityActions}
    <EmptyState title={tr('ملف العلامة فاضي')} text="لسه مفيش هوية محفوظة. ابدأ جلسة اكتشاف، والمنصة تستخرج الحقول وتوريك إياها قبل الاعتماد." icon={<FileText size={20} />} />
  </div>

  return <div className="brand-page">
    {head}
    {identityActions}
    <Toast message={store.notice} />
    <div className="bi-layout">
      <div className="bi-main">
        <div className="panel bi-tab-panel">
          <Tabs items={tabs.map(t => ({ ...t, label: tr(t.label), badge: pendingInTab(t.id) ? arabicDigits(pendingInTab(t.id)) : undefined }))} value={tab} onChange={setTab} />
          <p className="bi-layer-note">{tr(layerNotes[tab])} {t('السوق في شاشة «الأسواق واللهجات»، والقناة بتتحدد في كل طلب.')}</p>
          {store.extracts.filter(extract => !extract.accepted).length > 0 && <p className="bi-note">فيه {arabicDigits(store.extracts.filter(extract => !extract.accepted).length)} حقل مستخرج من مستنداتك لسه محتاج مراجعة قبل ما يدخل الهوية. <Link className="text-button" to="/discovery">{tr('افتح استوديو الاكتشاف')}<ArrowDownLeft size={14} /></Link></p>}
          <div className="bi-fields">
            {tabFields.map(field => <FieldBlock key={field.id} field={field} />)}
            {tabEmpty && <p className="muted-note">{tr('مفيش حقول في القسم ده لسه. ابدأ جلسة اكتشاف، والمنصة تستخرج الحقول وتوريك إياها قبل ما تعتمدها:')}<Link className="text-button" to="/discovery">{tr('افتح استوديو الاكتشاف')}<ArrowDownLeft size={14} /></Link></p>}
          </div>

          {tab === 'audience' && <EntrySection tab="audience" />}

          {tab === 'voice' && <div className="bi-rules">
            <div className="bi-subhead"><h3>{tr('قواعد النبرة')}</h3><Link className="text-button" to="/writing-profiles">{tr('أنماط الكتابة')}<ArrowDownLeft size={14} /></Link></div>
            <p className="muted-note">{tr('قواعد النبرة بقت جوه نمط الكتابة نفسه: افتح «أنماط الكتابة» واكتب «نقول» و«لا نقول» في النمط اللي بتستخدمه.')}</p>
          </div>}

          {tab === 'facts' && <EntrySection tab="facts" />}
        </div>
      </div>

      <aside className="bi-aside">
        <section className="panel bi-completion">
          <div className="bi-completion-top">
            <div>
              <Badge tone="success">{tf('النسخة الحالية: {v}', { v: tr(store.versionOrdinalOf(store.activeVersion?.id)) })}</Badge>
              <h3>{tr('اكتمال الهوية')}</h3>
              <p>{tf('{done} من {total} حقلًا مكتملًا', { done: num(store.fields.filter(f => f.value.trim().length > 0).length), total: num(store.fields.length) })}</p>
            </div>
            <div className="bi-donut" style={{ background: `conic-gradient(var(--primary) 0 ${store.completion}%,var(--border) ${store.completion}% 100%)` }}>
              <div><strong>{tf('{n}٪', { n: num(store.completion) })}</strong></div>
            </div>
          </div>
          <div className="bi-completion-list">
            {tabs.map(tabItem => {
              const total = store.fields.filter(f => f.tab === tabItem.id).length
              const ok = store.fields.filter(f => f.tab === tabItem.id && f.value.trim().length > 0).length
              return <button key={tabItem.id} className="bi-completion-row" onClick={() => setTab(tabItem.id)}>
                <span>{tr(sectionLabels[tabItem.id])}</span>
                <span className="bi-completion-value">{arabicDigits(ok)}/{arabicDigits(total)}</span>
                <Badge tone={ok === total ? 'success' : ok > 0 ? 'warning' : 'neutral'}>{ok === total ? t('مكتمل') : ok > 0 ? t('ناقص') : t('فاضي')}</Badge>
              </button>
            })}
          </div>
          <div className="bi-completion-foot">
            <span>{tr('آخر تحديث: بيتحفظ تلقائيًا')}</span>
            <Link className="text-button" to="/dna-versions"><History size={14} />{tr('نسخ الهوية')}</Link>
          </div>
        </section>

        <section className="panel bi-side-card">
          <h3>{tr('روابط سريعة')}</h3>
          <Link to="/writing-profiles"><Pen />{tr('أنماط الكتابة')}<span>{tr('٣ أنماط')}</span></Link>
          <Link to="/markets"><Globe2 size={15} />{tr('الأسواق واللهجات')}<span>{tr('٤ أسواق')}</span></Link>
          <Link to="/discovery">{tr('استوديو الاكتشاف')}<span>{tr('٧ أسئلة')}</span></Link>
        </section>

        <section className="panel bi-side-card">
          <h3>{tr('الحفظ')}</h3>
          <p>{tr('أي تعديل في الهوية بيتحفظ فورًا وبيدخل التوليد على طول — مفيش خطوة اعتماد.')}</p>
        </section>
      </aside>
    </div>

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


// ---------------- الشرائح والحقائق: أسطر بزرار إضافة ظاهر ----------------

const ENTRY_PREFIX = { audience: 'f-aud-seg-', facts: 'f-fact-row-' } as const

/** سطر اتضاف من الشاشة (شريحة أو حقيقة) — ليه قسمه، مش حقل من حقول الملف. */
const isEntryField = (id: string) =>
  id.startsWith(ENTRY_PREFIX.audience) || id.startsWith(ENTRY_PREFIX.facts)

/** أثر الاعتماد والتعديل: مين وامتى. بيتعرض تحت الحقل وبيبقى معاه بعد التعديل. */
function trailLine(field: DnaField) {
  const parts: string[] = []
  if (field.approvedAt) parts.push(`اعتُمد ${field.approvedAt}${field.approvedBy ? ` · ${field.approvedBy}` : ''}`)
  if (field.editedAt) {
    const count = field.editCount && field.editCount > 1 ? ` · ${arabicDigits(field.editCount)} تعديلات` : ''
    parts.push(`آخر تعديل ${field.editedAt}${field.editedBy ? ` · ${field.editedBy}` : ''}${count}`)
  }
  return parts
}

// الحقل المعتمد بيتعرض للقراءة وبس، وجنبه «تعديل» بيفتحه تاني. الحفظ بيرجع
// يعتمده ويحط الأثر، فمفيش حقل مقفول ومفيش تعديل بيضيع.
function FieldBlock({ field }: { field: DnaField }) {
  const store = useBrandData()
  const max = fieldMax(field.id)
  const approved = field.status === 'approved'
  const [editing, setEditing] = useState(!approved)
  const [draft, setDraft] = useState(field.value)
  const shown = editing ? draft : field.value
  const trail = trailLine(field)
  const start = () => { setDraft(field.value); setEditing(true) }
  return <div className={`field bi-field${approved && !editing ? ' bi-field-read' : ''}`}>
    <span className="bi-field-label">{tr(field.label)}<StatusBadge status={field.status} /></span>
    {approved && !editing
      ? <>
          {field.value.trim()
            ? <p className="bi-field-value">{field.value}</p>
            : <p className="bi-field-value bi-field-empty">{tr('لسه فاضي. اضغط «اكتب» واملأه، وهيتحفظ معتمد على طول.')}</p>}
          <div className="bi-field-actions">
            <button className="button button-outline button-small" onClick={start}>{field.value.trim() ? t('تعديل') : t('اكتب')}</button>
          </div>
        </>
      : <>
          <GrowingTextarea value={draft} onChange={setDraft} label={field.label} max={max} />
          <div className="bi-field-actions">
            <button className="button button-primary button-small" onClick={() => { store.editField(field.id, draft); setEditing(false) }}>{tr('حفظ التعديل')}</button>
            {approved && <button className="button button-outline button-small" onClick={() => { setDraft(field.value); setEditing(false) }}>{tr('إلغاء')}</button>}
          </div>
        </>}
    <small className="bi-field-meta">
      {field.source ? <><FileText size={12} /> {tf('المصدر: {s}', { s: field.source })}</> : <>{tr('مصدر غير محدد')}</>}
      {field.hint ? <em> · {tr(field.hint)}</em> : null}
      {max === undefined
        ? <span className="bi-field-count bi-field-open">{tf('{n} حرفًا · قائمة بلا حد', { n: num(shown.length) })}</span>
        : <span className={`bi-field-count${shown.length > max ? ' is-over' : shown.length >= max ? ' is-full' : ''}`}>
            {tf('{n} / {max} حرفًا', { n: num(shown.length), max: num(max ?? 0) })}
            {shown.length > max ? ' — أطول من الحد، اختصره' : shown.length >= max ? ' — وصلت للحد' : ''}
          </span>}
    </small>
    {trail.length > 0 && <small className="bi-field-trail"><History size={12} /> {trail.join(' · ')}</small>}
  </div>
}

// قسم الشرائح والحقائق: قايمة الأسطر، وزرار إضافة ظاهر دايمًا (وفي الفاضي كمان)،
// وتعديل في مكانه وحذف بتأكيد. الأسطر دي هي اللي بتتبعت مع الطلب.
function EntrySection({ tab }: { tab: 'audience' | 'facts' }) {
  const store = useBrandData()
  const prefix = ENTRY_PREFIX[tab]
  const rows = store.fields.filter(field => field.id.startsWith(prefix))
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editText, setEditText] = useState('')
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const copy = tab === 'audience'
    ? {
        title: 'شرائح الجمهور',
        unit: 'شريحة',
        none: 'مفيش شرائح بعد',
        nameLabel: 'اسم الشريحة',
        textLabel: 'وصف الشريحة',
        namePlaceholder: 'مثال: أمهات أول مرة',
        textPlaceholder: 'الاحتياج، والاعتراض اللي بيمنع الشراء، والقناة اللي بتوصلها',
        add: 'أضف شريحة',
        save: 'حفظ الشريحة',
        empty: 'مفيش شرائح لسه. الشريحة بتوصف مجموعة من جمهورك ليها نفس الاحتياج — اسمها ووصفها بيروحوا مع الطلب للمحرك.',
      }
    : {
        title: 'الحقائق والمصادر والقيود',
        unit: 'سطر',
        none: 'مفيش حقائق أو قيود بعد',
        nameLabel: 'عنوان الحقيقة أو القيد',
        textLabel: 'التفاصيل',
        namePlaceholder: 'مثال: التوصيل مجاني فوق ٥٠٠ جنيه',
        textPlaceholder: 'التفاصيل اللي المحرك لازم يلتزم بيها',
        add: 'أضف حقيقة أو قيد',
        save: 'حفظ السطر',
        empty: 'مفيش حقائق أو قيود مسجّلة لسه. كل سطر بتكتبه هنا بيروح مع الطلب، والمحرك بيلتزم بيه.',
      }
  const target = confirmId ? rows.find(row => row.id === confirmId) : null
  const saveNew = () => {
    store.addEntry(tab, name, text)
    setName(''); setText(''); setAdding(false)
  }
  return <div className={tab === 'audience' ? 'bi-segments' : 'bi-facts'}>
    <div className="bi-subhead">
      <h3>{copy.title}</h3>
      <span>{rows.length ? `${arabicDigits(rows.length)} ${copy.unit} في الملف` : copy.none}</span>
    </div>
    {tab === 'audience' && <div className="bi-suggest">
      <button className="button button-outline" onClick={() => { void store.suggestSegments() }} disabled={store.suggesting}> {store.suggesting ? 'بجيب اقتراحات…' : 'اقترح شرائح'}
      </button>
      {/* الحصة مشتركة والمكالمة الفاشلة بتتحسب: الشخص لازم يعرف إن الضغطة مكالمة. */}
      <small className="bi-suggest-note">{tr('ضغطة واحدة = مكالمة واحدة للمحرك، وما بتتكررش لوحدها. الاقتراحات بتوصلك للمراجعة هنا، وما بتتحطش في الهوية غير لما تقبلها.')}</small>
    </div>}
    {tab === 'audience' && store.segmentIdeas.length > 0 && <div className="bi-ideas">
      <div className="bi-subhead">
        <h3>{tr('اقتراحات من الهوية')}</h3>
        <span>{arabicDigits(store.segmentIdeas.length)} اقتراح — مش في الهوية لسه</span>
      </div>
      {store.segmentIdeas.map(idea => <div className="bi-entry bi-idea" key={idea.id}>
        <label className="field"><span>{copy.nameLabel}</span>
          <input value={idea.name} maxLength={60} onChange={event => store.editIdea(idea.id, { name: event.target.value })} />
        </label>
        <label className="field"><span>{copy.textLabel}</span>
          <textarea rows={3} maxLength={DEFAULT_FIELD_MAX} value={idea.detail} onChange={event => store.editIdea(idea.id, { detail: event.target.value })} />
        </label>
        <div className="bi-field-actions">
          <button className="button button-primary button-small" disabled={!idea.name.trim() || !idea.detail.trim()} onClick={() => store.acceptIdea(idea.id)}><Plus size={14} />{tr('أضف للهوية')}</button>
          <button className="button button-outline button-small bi-entry-remove" onClick={() => store.dropIdea(idea.id)}><Trash2 size={14} />{tr('حذف')}</button>
        </div>
      </div>)}
    </div>}
    {!rows.length && <p className="muted-note">{copy.empty}</p>}
    {rows.length > 0 && <div className="bi-entry-list">
      {rows.map(row => {
        const editing = editingId === row.id
        const trail = trailLine(row)
        return <div className="bi-entry" key={row.id}>
          {editing
            ? <>
                <label className="field"><span>{copy.nameLabel}</span>
                  <input value={editName} onChange={e => setEditName(e.target.value)} />
                </label>
                <label className="field"><span>{copy.textLabel}</span>
                  <textarea rows={3} value={editText} onChange={e => setEditText(e.target.value)} />
                </label>
                <div className="bi-field-actions">
                  <button className="button button-primary button-small" disabled={!editName.trim()} onClick={() => { store.editField(row.id, editText, editName); setEditingId(null) }}>{tr('حفظ التعديل')}</button>
                  <button className="button button-outline button-small" onClick={() => setEditingId(null)}>{tr('إلغاء')}</button>
                </div>
              </>
            : <>
                <div className="bi-entry-head"><strong>{tr(row.label)}</strong><StatusBadge status={row.status} /></div>
                <p className="bi-entry-text">{row.value.trim() || 'لسه فاضي.'}</p>
                {trail.length > 0 && <small className="bi-field-trail"><History size={12} /> {trail.join(' · ')}</small>}
                <div className="bi-field-actions">
                  <button className="button button-outline button-small" onClick={() => { setEditingId(row.id); setEditName(row.label); setEditText(row.value) }}>{t('تعديل')}</button>
                  <button className="button button-outline button-small bi-entry-remove" onClick={() => setConfirmId(row.id)}><Trash2 size={14} />{tr('حذف')}</button>
                </div>
              </>}
        </div>
      })}
    </div>}
    {adding
      ? <div className="bi-entry-form">
          <label className="field"><span>{copy.nameLabel}</span>
            <input value={name} onChange={e => setName(e.target.value)} placeholder={copy.namePlaceholder} />
          </label>
          <label className="field"><span>{copy.textLabel}</span>
            <textarea rows={3} value={text} onChange={e => setText(e.target.value)} placeholder={copy.textPlaceholder} />
          </label>
          <div className="bi-field-actions">
            <button className="button button-primary button-small" disabled={!name.trim() || !text.trim()} onClick={saveNew}>{copy.save}</button>
            <button className="button button-outline button-small" onClick={() => { setAdding(false); setName(''); setText('') }}>{tr('إلغاء')}</button>
          </div>
        </div>
      : <button className="button button-outline bi-entry-add" onClick={() => setAdding(true)}><Plus size={15} /> {copy.add}</button>}
    {target && <Modal title={`حذف «${target.label}»`} onClose={() => setConfirmId(null)} footer={<>
      <button className="button button-outline" onClick={() => setConfirmId(null)}>{tr('إلغاء')}</button>
      <button className="button button-primary" onClick={() => { store.removeEntry(target.id); setConfirmId(null) }}>{tr('احذف')}</button>
    </>}>
      <p>هيتشال «{target.label}» من الهوية، وما هيتبعتش مع أي طلب جديد. النسخ القديمة في السجل بتفضل زي ما هي.</p>
    </Modal>}
  </div>
}
