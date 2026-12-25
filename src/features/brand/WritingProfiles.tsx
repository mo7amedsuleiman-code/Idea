import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownLeft, Check, Eye, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { arabicDigits, DIALECT_OPTIONS, profileTitle, PROFILE_LANGUAGES, PROFILE_REGISTERS, PROFILE_TONES, SEGMENT_AGE, SEGMENT_CITY, SEGMENT_GENDER, SEGMENT_INCOME, SPEECH_FORMALITY, DEFAULT_STYLE, speechOf, type EnRegister, type ProfileLanguage, type ProfileSegment, type SpeechFormality, type WritingProfile } from '../../data/brand'
import { useBrandData } from './store'
import { EmptyState, ErrorState, ForbiddenState, Modal, Progress, ScreenHead, Skeletons, StatusBadge, Toast, useScreenState } from './parts'

// The editor always has a form: with no pattern yet, it holds a blank one that
// saving turns into the person's first pattern.
const blankPattern = (): WritingProfile => {
  const language: ProfileLanguage = 'ar'
  const dialect = DIALECT_OPTIONS(language)[0].id
  return {
    id: `p-${Date.now()}`,
    name: `${PROFILE_LANGUAGES[0].label} / ${DIALECT_OPTIONS(language)[0].label}`,
    marketId: 'all', language, dialect, dialectOther: '', formality: 'medium', tone: '', audienceId: '',
    status: 'draft', updatedAt: '٢١ ديسمبر ٢٠٢٦', owner: 'أنت',
    examples: [], rules: [], banned: [], style: DEFAULT_STYLE,
  }
}

const defaultSample = 'اختبار النمط: أدخل نصاً تجريبياً للتأكد من مطابقته لقواعدك والكلمات المحظورة.'

export function WritingProfiles() {
  const store = useBrandData()
  const { state, retry } = useScreenState()
  const [selectedId, setSelectedId] = useState(store.profiles[0]?.id ?? '')
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState<WritingProfile | null>(null)
  // True right after an approved pattern was edited: it needs approval again.
  const [reapproved, setReapproved] = useState(false)
  const [sample, setSample] = useState(defaultSample)
  const [creating, setCreating] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  // نمط جديد لسه ما اتحفظش: الاختيار في القايمة مايمسحوش.
  const [draftIsNew, setDraftIsNew] = useState(false)

  const selected = store.profiles.find(p => p.id === selectedId) ?? store.profiles[0]
  // A pattern that is not saved yet has no name to show: the name is what the
  // person's own choices make it, and they have not saved them.
  const unsaved = (id: string) => !store.profiles.some(p => p.id === id)

  useEffect(() => {
    setReapproved(false)
    // نمط جديد مش محفوظ: مايتستبدلش بنمط قديم لمجرد إن المستخدم داس «نمط جديد».
    if (draftIsNew) return
    setDraft(selected
      ? { ...speechOf(selected), examples: selected.examples.map(e => ({ ...e })), rules: selected.rules.map(r => ({ ...r })), banned: [...selected.banned] }
      : blankPattern())
  }, [selectedId, store.profiles.length, draftIsNew])

  // لغات العلامة من البروفايل: الأنماط بتختار منها بس.
  const brandLanguages = store.profile.languages ?? []
  const languageOptions = brandLanguages.length
    ? PROFILE_LANGUAGES.filter(l => brandLanguages.some(b => b.language === l.id))
    : PROFILE_LANGUAGES
  // اللهجات كلها متاحة للغة المختارة: لهجات العلامة بتتقدّم الأول، والباقي بعدها.
  const dialectOptions = (language: ProfileLanguage) => {
    const all = DIALECT_OPTIONS(language)
    const picked = brandLanguages.filter(b => b.language === language).map(b => b.dialect)
    return [...all.filter(d => picked.includes(d.id)), ...all.filter(d => !picked.includes(d.id))]
  }
  const setSegment = (patch: Partial<ProfileSegment>) => {
    if (!draft) return
    setDraft({ ...draft, segment: { kind: 'customers', ...draft.segment, ...patch } })
  }

  const visible = store.profiles.map(speechOf).filter(p => profileTitle(p).includes(query) || p.tone.includes(query))
  const violations = useMemo(() => {
    if (!draft) return []
    return draft.banned.filter(word => word && sample.includes(word))
  }, [draft, sample])

  const head = <ScreenHead
    eyebrow="إدارة العلامة"
    title="أنماط الكتابة"
    subtitle="خصّص لغة علامتك، لهجتها، ونبرتها بدقة لتعكس صوتك الحقيقي."
    actions={<>
      <Badge tone="info">{arabicDigits(store.profiles.filter(p => p.status === 'approved').length)} أنماط معتمدة</Badge>
      <Link className="button button-outline" to="/markets">الأسواق واللهجات <ArrowDownLeft size={16} /></Link>
      <button className="button button-primary" onClick={() => { setSelectedId(''); setDraft(blankPattern()); setDraftIsNew(true) }}><Plus size={16} /> نمط جديد</button>
    </>}
  />

  const deleteModal = () => {
    const target = deleteId ? store.profiles.find(p => p.id === deleteId) : undefined
    return deleteId && target ? <Modal title="حذف نمط الكتابة" onClose={() => setDeleteId(null)} footer={<>
      <button className="button button-outline" onClick={() => setDeleteId(null)}>إلغاء</button>
      <button className="button button-primary" onClick={() => {
        store.deleteProfile(deleteId)
        setDeleteId(null)
        const next = store.profiles.find(p => p.id !== deleteId)
        setSelectedId(next?.id ?? '')
        setDraft(next ? speechOf(next) : blankPattern())
        setDraftIsNew(false)
      }}>تأكيد الحذف</button>
    </>}>
      <p>هيتحذف النمط «{profileTitle(target)}» نهائيًا، ومش هيظهر تاني في توليد المحتوى. المحتوى اللي اتكتب بيه قبل كده بيفضل زي ما هو.</p>
    </Modal> : null
  }

  const newPatternModal = () => (
      creating && <Modal title="نمط كتابة جديد" onClose={() => setCreating(false)} footer={<>
        <button className="button button-outline" onClick={() => setCreating(false)}>إلغاء</button>
        <button className="button button-primary" onClick={() => {
          const id = `p-${Date.now()}`
          const language: ProfileLanguage = 'ar'
          const dialect = DIALECT_OPTIONS(language)[0].id
          store.saveProfile({ id, name: `${PROFILE_LANGUAGES[0].label} / ${DIALECT_OPTIONS(language)[0].label}`, marketId: 'all', language, dialect, dialectOther: '', formality: 'medium', tone: '', audienceId: '', status: 'draft', updatedAt: '٢١ ديسمبر ٢٠٢٦', owner: 'أنت', examples: [], rules: [], banned: [], style: DEFAULT_STYLE })
          setSelectedId(id); setCreating(false)
        }}>إنشاء</button>
      </>}>
        <p>النمط الجديد يبدأ فاضي وبحالة مسودة، ويحتاج اعتماد قبل استخدامه في التوليد. اسمه بيتبني من اختياراتك: اللغة واللهجة.</p>
      </Modal>
  )

  if (state === 'loading') return <div className="brand-page">{head}<Skeletons rows={3} /></div>
  if (state === 'error') return <div className="brand-page">{head}<ErrorState onRetry={retry} /></div>
  if (state === 'forbidden') return <div className="brand-page">{head}<ForbiddenState /></div>
  if (state === 'empty') return <div className="brand-page">{head}
    <EmptyState title="مفيش أنماط كتابة" text="النمط هو لغتك ولهجتك: اختار عربي ومصري، أو إنجليزي وأمريكي، وابدأ من إصدار الهوية المعتمد." action={<button className="button button-primary" onClick={() => setCreating(true)}>أنشئ نمطًا جديدًا <Plus size={16} /></button>} />
    {newPatternModal()}
  </div>

  return <div className="brand-page">
    {head}
    <Toast message={store.notice} />
    <div className="bi-profile-layout">
      <aside className="panel bi-profile-list">
        <div className="search-field"><Search size={15} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="ابحث باللغة أو اللهجة…" /></div>
        {visible.map(p => <div key={p.id} className={`bi-profile-item ${p.id === selected?.id ? 'active' : ''}`}>
          <button className="bi-profile-open" onClick={() => setSelectedId(p.id)}>
            <span className="bi-profile-copy">
              <strong>{profileTitle(p)}</strong>
              <small>{p.tone ? `النبرة: ${p.tone}` : 'بدون نبرة محددة'}</small>
            </span>
            <StatusBadge status={p.status} />
          </button>
          {/* التعديل متاح لكل نمط، المعتمد زي غيره: الاعتماد مش قفل. */}
          <button className="icon-button bi-profile-edit" aria-label={`تعديل ${profileTitle(p)}`} title="تعديل النمط" onClick={() => setSelectedId(p.id)}>
            <Pencil size={14} />
          </button>
          <button className="icon-button bi-profile-edit" aria-label={`حذف ${profileTitle(p)}`} title="حذف النمط" onClick={() => setDeleteId(p.id)}>
            <Trash2 size={14} />
          </button>
        </div>)}
        {!visible.length && <div className="bi-list-empty">
          {store.profiles.length
            ? 'مفيش نمط بالاسم ده. جرّب كلمة تانية.'
            : <>
                <span>مفيش أنماط لسه. النمط بيتعمل من اختياراتك: اللغة واللهجة.</span>
                <button className="button button-primary button-small" onClick={() => { setDraft(blankPattern()); setDraftIsNew(true) }}><Plus size={14} /> أنشئ نمطًا جديدًا</button>
              </>}
        </div>}
      </aside>

      {draft && <section className="panel bi-profile-editor">
        <div className="bi-editor-head">
          <div className="bi-editor-title">
            <h2 className="bi-title-text">{unsaved(draft.id) ? 'أنشئ نمط الكتابة' : profileTitle(draft)}</h2>
            {!unsaved(draft.id) && <div className="bi-editor-meta"><StatusBadge status={draft.status} /><span>آخر تحديث {draft.updatedAt}</span><span>· {draft.owner}</span></div>}
            {reapproved && <p className="bi-editor-note" role="status">اتعدّل — محتاج اعتماد تاني قبل ما يُستخدم في التوليد.</p>}
          </div>
          <div className="bi-editor-actions">
            <button className="button button-outline" onClick={() => {
              // A pattern that was approved and is now edited is no longer the
              // pattern that was approved: it goes back for approval, and the
              // screen says so instead of leaving it approved and changed.
              const wasApproved = store.profiles.find(p => p.id === draft.id)?.status === 'approved'
              // The stored name follows the choices: it is the language and the
              // dialect as the list shows them, so a pattern made as «عربي /
              // سعودي» is never saved under the dialect it started with.
              const next = { ...draft, name: profileTitle(draft), status: wasApproved ? ('review' as const) : draft.status }
              store.saveProfile(next)
              setDraft(next)
              setDraftIsNew(false)
              setReapproved(wasApproved)
            }}>حفظ النمط</button>
            <button className="button button-primary" disabled={draft.status === 'approved' || unsaved(draft.id)} onClick={() => { store.saveProfile(draft); store.approveProfile(draft.id); setReapproved(false) }}><Check size={15} /> اعتماد</button>
            {!unsaved(draft.id) && <button className="button button-outline" onClick={() => setDeleteId(draft.id)}><Trash2 size={15} /> حذف</button>}
          </div>
        </div>

        <div className="bi-block">
          <div className="bi-subhead"><h3>أسلوب المخاطبة</h3><span>اللغة أولًا، واللهجة تحتها، وبعدها المستوى (فصحى للعربي، وFormal/Semi-formal/Slang للإنجليزي)، والنبرة والشريحة</span></div>
          <div className="form-grid bi-editor-grid">
            <label className="field"><span>اللغة</span>
              <select value={draft.language} onChange={e => {
                const language = e.target.value as ProfileLanguage
                const options = dialectOptions(language)
                setDraft({ ...draft, language, dialect: options[0].id, dialectOther: '' })
              }}>
                {languageOptions.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}
              </select>
              <small className="field-note">{brandLanguages.length ? 'من لغات علامتك اللي أضفتها في البروفايل.' : 'علامتك لسه مضافة فيها لغات — القايمة كلها متاحة.'}</small>
            </label>
            <label className="field"><span>اللهجة</span>
              <select value={draft.dialect} onChange={e => setDraft({ ...draft, dialect: e.target.value })}>
                {dialectOptions(draft.language).map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
              </select>
            </label>
            {draft.dialect === 'other' && <label className="field"><span>اسم اللهجة</span>
              <input value={draft.dialectOther ?? ''} onChange={e => setDraft({ ...draft, dialectOther: e.target.value })} placeholder="اكتب اسم اللهجة" />
            </label>}
            {draft.language === 'en' && <p className="field-note full-field">الإنجليزي بيتكتب من المحرك ببرومبت ومراجعة إنجليزية، بلهجة American/British/Canadian ومستوى Formal/Semi-formal/Slang. لو المحرك لسه على النسخة القديمة، النص بيرجع عربي — لازم يتحدّث الأول.</p>}
            {draft.dialect === 'other' && <p className="field-note full-field">اسم اللهجة اللي بتكتبه بيوصل للمحرك في وصف العلامة، لكن النص بيتكتب بلهجة السوق المرتبط بالنمط. المحرك عنده بنك وتعليمات للمصري والسعودي والإماراتي والأردني بس، فاللهجة دي لسه من غير بنك.</p>}
            {draft.language === 'en'
              ? <label className="field"><span>مستوى الإنجليزي</span>
                  <select value={draft.enRegister ?? 'semiformal'} onChange={e => setDraft({ ...draft, enRegister: e.target.value as EnRegister })}>
                    {PROFILE_REGISTERS.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
                  </select>
                  <small className="field-note">تلات مستويات للإنجليزي: Formal، Semi-formal، Slang.</small>
                </label>
              : <label className="field"><span>درجة الفصحى</span>
                  <select value={draft.formality} onChange={e => setDraft({ ...draft, formality: e.target.value as SpeechFormality })}>
                    {SPEECH_FORMALITY.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
                  </select>
                  <small className="field-note">اللهجة بلد الكلام، والفصحى درجة صياغته.</small>
                </label>}
            <label className="field"><span>النبرة</span>
              <select value={draft.tone} onChange={e => setDraft({ ...draft, tone: e.target.value })}>
                <option value="">بدون نبرة محددة</option>
                {PROFILE_TONES.map(t => <option key={t.id} value={t.label}>{t.label}</option>)}
              </select>
              <small className="field-note">قايمة ثابتة: المحرك بيكتب بالنبرة المختارة، ومش بيخترع واحدة.</small>
            </label>
            <div className="field full-field">
              <span>الشريحة</span>
              {store.profile.kind === 'institutional'
                ? <p className="muted-note">علامتك مؤسسية، فالشريحة موظفين. غيّر نوع العلامة من البروفايل لو بتكلم عملاء.</p>
                : <><div className="segment-grid">
                    <select aria-label="فئة عمرية" value={draft.segment?.ageId ?? ''} onChange={e => setSegment({ ageId: e.target.value })}>
                      <option value="">فئة عمرية</option>
                      {SEGMENT_AGE.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
                    </select>
                    <select aria-label="النوع" value={draft.segment?.genderId ?? ''} onChange={e => setSegment({ genderId: e.target.value })}>
                      <option value="">النوع</option>
                      {SEGMENT_GENDER.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
                    </select>
                    <select aria-label="المستوى" value={draft.segment?.incomeId ?? ''} onChange={e => setSegment({ incomeId: e.target.value })}>
                      <option value="">المستوى</option>
                      {SEGMENT_INCOME.map(i => <option key={i.id} value={i.id}>{i.label}</option>)}
                    </select>
                    <select aria-label="المدينة" value={draft.segment?.cityId ?? ''} onChange={e => setSegment({ cityId: e.target.value })}>
                      <option value="">المدينة</option>
                      {SEGMENT_CITY.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                  </div><small className="field-note">قوايم جاهزة مش نص حر: فئة عمرية، النوع، المستوى، المدينة.</small></>}
            </div>
            <label className="field"><span>مرتبط بالسوق</span>
              <select value={draft.marketId} onChange={e => setDraft({ ...draft, marketId: e.target.value })}>
                <option value="all">كل الأسواق</option>
                {store.markets.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
          </div>
        </div>

        <div className="bi-block">
          <div className="bi-subhead"><h3>أمثلة من صوت العلامة</h3><span>نصوص معتمدة توضّح الشكل المطلوب، وكل مثال معاه مصدره</span><button className="text-button" onClick={() => setDraft({ ...draft, examples: [...draft.examples, { id: `e-${Date.now()}`, text: '', note: '' }] })}><Plus size={14} /> مثال</button></div>
          {draft.examples.map(ex => <div className="bi-example" key={ex.id}>
            <textarea rows={2} value={ex.text} placeholder="نص مثال معتمد…" onChange={e => setDraft({ ...draft, examples: draft.examples.map(x => x.id === ex.id ? { ...x, text: e.target.value } : x) })} />
            <div className="bi-example-foot">
              <input value={ex.note} placeholder="المصدر (مثال: منشور ٣ ديسمبر)" onChange={e => setDraft({ ...draft, examples: draft.examples.map(x => x.id === ex.id ? { ...x, note: e.target.value } : x) })} />
              <button className="icon-button" aria-label="حذف المثال" onClick={() => setDraft({ ...draft, examples: draft.examples.filter(x => x.id !== ex.id) })}><Trash2 size={15} /></button>
            </div>
          </div>)}
        </div>

        <div className="bi-block">
          <div className="bi-subhead"><h3>إرشادات الصياغة</h3><span>قواعد «نقول» و«لا نقول» اللي بتتطبق في الصياغة والفحص</span><button className="text-button" onClick={() => setDraft({ ...draft, rules: [...draft.rules, { id: `r-${Date.now()}`, kind: 'do', text: '' }] })}><Plus size={14} /> قاعدة</button></div>
          {draft.rules.map(rule => <div className={`bi-rule ${rule.kind}`} key={rule.id}>
            <button className={`bi-rule-kind ${rule.kind}`} onClick={() => setDraft({ ...draft, rules: draft.rules.map(r => r.id === rule.id ? { ...r, kind: r.kind === 'do' ? 'dont' : 'do' } : r) })}>{rule.kind === 'do' ? 'نقول' : 'لا نقول'}</button>
            <input value={rule.text} placeholder="اكتب القاعدة…" onChange={e => setDraft({ ...draft, rules: draft.rules.map(r => r.id === rule.id ? { ...r, text: e.target.value } : r) })} />
            <button className="icon-button" aria-label="حذف القاعدة" onClick={() => setDraft({ ...draft, rules: draft.rules.filter(r => r.id !== rule.id) })}><Trash2 size={15} /></button>
          </div>)}
        </div>

        <div className="bi-block">
          <div className="bi-subhead"><h3>كلمات محظورة</h3><span>كلمات يُمنع استخدامها في محتوى العلامة، ويتم رصدها تلقائياً.</span></div>
          <div className="bi-chips">
            {draft.banned.map(word => <span className="bi-chip" key={word}>{word}<button aria-label={`حذف ${word}`} onClick={() => setDraft({ ...draft, banned: draft.banned.filter(w => w !== word) })}><X size={12} /></button></span>)}
            <input className="bi-chip-input" placeholder="أضف كلمة واضغط إدخال" onKeyDown={e => { if (e.key === 'Enter') { const value = (e.target as HTMLInputElement).value.trim(); if (value && !draft.banned.includes(value)) setDraft({ ...draft, banned: [...draft.banned, value] }); (e.target as HTMLInputElement).value = '' } }} />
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
              <small>{violations.length ? 'احذف الكلمات المعلّمة قبل النشر.' : 'مافيش كلمة من القائمة الممنوعة في النص.'}</small>
            </div>
          </div>
        </div>
      </section>}
    </div>

    {newPatternModal()}
    {deleteModal()}
  </div>
}
