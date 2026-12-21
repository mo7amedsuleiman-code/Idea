import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownLeft, Check, Eye, Plus, Search, Trash2, X } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { arabicDigits, type WritingProfile, DEFAULT_STYLE, type ProfileStyle } from '../../data/brand'
import { useBrandData } from './store'
import { EmptyState, ErrorState, ForbiddenState, Modal, Progress, ScreenHead, Skeletons, StatusBadge, Toast, useScreenState } from './parts'

const defaultSample = 'جرّب النمط على نص: اكتب سطرًا هنا وشوف الكلمات الممنوعة بتتعلّم عليه.'

export function WritingProfiles() {
  const store = useBrandData()
  const { state, retry } = useScreenState()
  const [selectedId, setSelectedId] = useState(store.profiles[0]?.id ?? '')
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState<WritingProfile | null>(null)
  const [sample, setSample] = useState(defaultSample)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')

  const selected = store.profiles.find(p => p.id === selectedId) ?? store.profiles[0]

  useEffect(() => {
    setDraft(selected ? { ...selected, examples: selected.examples.map(e => ({ ...e })), rules: selected.rules.map(r => ({ ...r })), banned: [...selected.banned] } : null)
  }, [selectedId, store.profiles.length])

  const visible = store.profiles.filter(p => p.name.includes(query) || p.dialect.includes(query))
  const violations = useMemo(() => {
    if (!draft) return []
    return draft.banned.filter(word => word && sample.includes(word))
  }, [draft, sample])

  const head = <ScreenHead
    eyebrow="إدارة العلامة"
    title="أنماط الكتابة"
    subtitle="قوالب صوت ونبرة جاهزة للتوليد، مبنية على الـDNA ومقاسة على لهجة السوق."
    actions={<>
      <Badge tone="info">{arabicDigits(store.profiles.filter(p => p.status === 'approved').length)} أنماط معتمدة</Badge>
      <Link className="button button-outline" to="/markets">الأسواق واللهجات <ArrowDownLeft size={16} /></Link>
      <button className="button button-primary" onClick={() => setCreating(true)}><Plus size={16} /> نمط جديد</button>
    </>}
  />

  if (state === 'loading') return <div className="brand-page">{head}<Skeletons rows={3} /></div>
  if (state === 'error') return <div className="brand-page">{head}<ErrorState onRetry={retry} /></div>
  if (state === 'forbidden') return <div className="brand-page">{head}<ForbiddenState /></div>
  if (state === 'empty') return <div className="brand-page">{head}
    <EmptyState title="مفيش أنماط كتابة" text="أول نمط بيتبني من الـDNA المعتمد: أمثلة من محتواك، قواعد النبرة، والكلمات الممنوعة." action={<button className="button button-primary" onClick={retry}>أنشئ نمطًا جديدًا <Plus size={16} /></button>} />
  </div>

  return <div className="brand-page">
    {head}
    <Toast message={store.notice} />
    <div className="bi-profile-layout">
      <aside className="panel bi-profile-list">
        <div className="search-field"><Search size={15} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="ابحث باسم النمط أو اللهجة…" /></div>
        {visible.map(p => <button key={p.id} className={`bi-profile-item ${p.id === selected?.id ? 'active' : ''}`} onClick={() => setSelectedId(p.id)}>
          <span className="bi-profile-copy">
            <strong>{p.name}</strong>
            <small>{p.dialect} · {p.marketId === 'all' ? 'كل الأسواق' : store.markets.find(m => m.id === p.marketId)?.name} · {p.updatedAt}</small>
          </span>
          <StatusBadge status={p.status} />
        </button>)}
        {!visible.length && <div className="bi-list-empty">مفيش نمط بالاسم ده. جرّب كلمة تانية أو اعمل نمط جديد.</div>}
      </aside>

      {draft && <section className="panel bi-profile-editor">
        <div className="bi-editor-head">
          <div className="bi-editor-title">
            <input className="bi-title-input" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} aria-label="اسم النمط" />
            <div className="bi-editor-meta"><StatusBadge status={draft.status} /><span>آخر تحديث {draft.updatedAt}</span><span>· {draft.owner}</span></div>
          </div>
          <div className="bi-editor-actions">
            <button className="button button-outline" onClick={() => { store.saveProfile(draft); setDraft({ ...draft, status: 'review' }) }}>حفظ النمط</button>
            <button className="button button-primary" disabled={draft.status === 'approved'} onClick={() => { store.saveProfile(draft); store.approveProfile(draft.id) }}><Check size={15} /> اعتماد</button>
          </div>
        </div>

        <div className="form-grid bi-editor-grid">
          <label className="field"><span>اللهجة</span>
            <select value={draft.dialect} onChange={e => setDraft({ ...draft, dialect: e.target.value })}>
              {['العربية الفصحى', 'الخليجية', 'المصرية', 'الشامية'].map(d => <option key={d}>{d}</option>)}
            </select>
          </label>
          <label className="field"><span>مرتبط بالسوق</span>
            <select value={draft.marketId} onChange={e => setDraft({ ...draft, marketId: e.target.value })}>
              <option value="all">كل الأسواق</option>
              {store.markets.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
        </div>

        <div className="bi-block">
          <div className="bi-subhead"><h3>طريقة الكتابة</h3><span>هذه هي الخيارات التي تبني النص فعليًا</span></div>
          <div className="form-grid bi-editor-grid">
            <label className="field"><span>الافتتاح</span>
              <select value={draft.style.opener} onChange={e => setDraft({ ...draft, style: { ...draft.style, opener: e.target.value as ProfileStyle['opener'] } })}>
                <option value="statement">بالتموضع</option>
                <option value="question">بسؤال</option>
                <option value="scene">بمشهد من حياة القارئ</option>
              </select>
            </label>
            <label className="field"><span>طول الفقرة</span>
              <select value={draft.style.sentence} onChange={e => setDraft({ ...draft, style: { ...draft.style, sentence: e.target.value as ProfileStyle['sentence'] } })}>
                <option value="short">فكرة واحدة لكل فقرة</option>
                <option value="medium">فكرتان في الفقرة</option>
                <option value="long">ثلاث جمل في الفقرة</option>
              </select>
            </label>
            <label className="field"><span>درجة الفصحى</span>
              <select value={draft.style.formality} onChange={e => setDraft({ ...draft, style: { ...draft.style, formality: e.target.value as ProfileStyle['formality'] } })}>
                <option value="literary">فصحى مصقولة</option>
                <option value="plain">فصحى مباشرة</option>
              </select>
            </label>
            <label className="field"><span>المخاطبة</span>
              <select value={draft.style.address} onChange={e => setDraft({ ...draft, style: { ...draft.style, address: e.target.value as ProfileStyle['address'] } })}>
                <option value="singular">المفرد</option>
                <option value="plural">الجمع</option>
              </select>
            </label>
            <label className="field"><span>الختام</span>
              <select value={draft.style.closer} onChange={e => setDraft({ ...draft, style: { ...draft.style, closer: e.target.value as ProfileStyle['closer'] } })}>
                <option value="question">بسؤال</option>
                <option value="invitation">بدعوة للطلب</option>
                <option value="statement">بعبارة تقريرية</option>
              </select>
            </label>
            <label className="field"><span>ترتيب الأقسام</span>
              <select value={draft.style.order} onChange={e => setDraft({ ...draft, style: { ...draft.style, order: e.target.value as ProfileStyle['order'] } })}>
                <option value="audience-first">الجمهور أولًا</option>
                <option value="claim-first">الادعاء قبل الدليل</option>
                <option value="proof-first">الدليل قبل الادعاء</option>
              </select>
            </label>
            <label className="field"><span>عدد الأدلة</span>
              <select value={draft.style.depth} onChange={e => setDraft({ ...draft, style: { ...draft.style, depth: e.target.value as ProfileStyle['depth'] } })}>
                <option value="tight">دليل واحد</option>
                <option value="full">دليلان</option>
              </select>
            </label>
          </div>
        </div>

        <div className="bi-block">
          <div className="bi-subhead"><h3>أمثلة من صوت العلامة</h3><button className="text-button" onClick={() => setDraft({ ...draft, examples: [...draft.examples, { id: `e-${Date.now()}`, text: '', note: '' }] })}><Plus size={14} /> مثال</button></div>
          {draft.examples.map(ex => <div className="bi-example" key={ex.id}>
            <textarea rows={2} value={ex.text} placeholder="نص مثال معتمد…" onChange={e => setDraft({ ...draft, examples: draft.examples.map(x => x.id === ex.id ? { ...x, text: e.target.value } : x) })} />
            <div className="bi-example-foot">
              <input value={ex.note} placeholder="المصدر (مثال: منشور ٣ ديسمبر)" onChange={e => setDraft({ ...draft, examples: draft.examples.map(x => x.id === ex.id ? { ...x, note: e.target.value } : x) })} />
              <button className="icon-button" aria-label="حذف المثال" onClick={() => setDraft({ ...draft, examples: draft.examples.filter(x => x.id !== ex.id) })}><Trash2 size={15} /></button>
            </div>
          </div>)}
        </div>

        <div className="bi-block">
          <div className="bi-subhead"><h3>قواعد النمط</h3><button className="text-button" onClick={() => setDraft({ ...draft, rules: [...draft.rules, { id: `r-${Date.now()}`, kind: 'do', text: '' }] })}><Plus size={14} /> قاعدة</button></div>
          {draft.rules.map(rule => <div className={`bi-rule ${rule.kind}`} key={rule.id}>
            <button className={`bi-rule-kind ${rule.kind}`} onClick={() => setDraft({ ...draft, rules: draft.rules.map(r => r.id === rule.id ? { ...r, kind: r.kind === 'do' ? 'dont' : 'do' } : r) })}>{rule.kind === 'do' ? 'نقول' : 'لا نقول'}</button>
            <input value={rule.text} placeholder="اكتب القاعدة…" onChange={e => setDraft({ ...draft, rules: draft.rules.map(r => r.id === rule.id ? { ...r, text: e.target.value } : r) })} />
            <button className="icon-button" aria-label="حذف القاعدة" onClick={() => setDraft({ ...draft, rules: draft.rules.filter(r => r.id !== rule.id) })}><Trash2 size={15} /></button>
          </div>)}
        </div>

        <div className="bi-block">
          <div className="bi-subhead"><h3>مفردات ممنوعة</h3><span>تتعلّم عليها المعاينة فورًا</span></div>
          <div className="bi-chips">
            {draft.banned.map(word => <span className="bi-chip" key={word}>{word}<button aria-label={`حذف ${word}`} onClick={() => setDraft({ ...draft, banned: draft.banned.filter(w => w !== word) })}><X size={12} /></button></span>)}
            <input className="bi-chip-input" placeholder="أضف كلمة واضغط Enter" onKeyDown={e => { if (e.key === 'Enter') { const value = (e.target as HTMLInputElement).value.trim(); if (value && !draft.banned.includes(value)) setDraft({ ...draft, banned: [...draft.banned, value] }); (e.target as HTMLInputElement).value = '' } }} />
          </div>
        </div>

        <div className="bi-block bi-preview-block">
          <div className="bi-subhead"><h3><Eye size={15} /> معاينة على نص تجريبي</h3>
            <Badge tone={violations.length ? 'warning' : 'success'}>{violations.length ? `${arabicDigits(violations.length)} مخالفة` : 'مطابق للنمط'}</Badge>
          </div>
          <div className="bi-preview-grid">
            <label className="field"><span>النص التجريبي</span><textarea rows={4} value={sample} onChange={e => setSample(e.target.value)} /></label>
            <div className="bi-preview">
              <span className="bi-preview-label">كيف يقرأه النمط</span>
              <p>{draft.banned.filter(Boolean).reduce((acc, word) => acc.split(word).join(`⟦${word}⟧`), sample).split(/(⟦[^⟧]+⟧)/).map((part, i) => part.startsWith('⟦') ? <mark key={i}>{part.slice(1, -1)}</mark> : <span key={i}>{part}</span>)}</p>
              <Progress value={violations.length ? Math.max(10, 100 - violations.length * 18) : 100} tone={violations.length ? 'amber' : 'green'} />
              <small>{violations.length ? 'شيل الكلمات المعلّمة قبل النشر.' : 'مافيش كلمة من القائمة الممنوعة في النص.'}</small>
            </div>
          </div>
        </div>
      </section>}
    </div>

    {creating && <Modal title="نمط كتابة جديد" onClose={() => setCreating(false)} footer={<>
      <button className="button button-outline" onClick={() => setCreating(false)}>إلغاء</button>
      <button className="button button-primary" disabled={!newName.trim()} onClick={() => {
        const id = `p-${Date.now()}`
        store.saveProfile({ id, name: newName, marketId: 'all', dialect: 'العربية الفصحى', status: 'draft', updatedAt: '٢١ ديسمبر ٢٠٢٦', owner: 'سارة العتيبي', examples: [], rules: [], banned: [], style: DEFAULT_STYLE })
        setSelectedId(id); setCreating(false); setNewName('')
      }}>إنشاء</button>
    </>}>
      <p>النمط الجديد يبدأ فاضي وبحالة مسودة، ويحتاج اعتماد قبل استخدامه في التوليد.</p>
      <label className="field"><span>اسم النمط</span><input value={newName} onChange={e => setNewName(e.target.value)} placeholder="مثال: أثر الشام — فصحى قريبة" /></label>
    </Modal>}
  </div>
}
