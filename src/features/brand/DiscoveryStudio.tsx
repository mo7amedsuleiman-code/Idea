import { t as tr, t, tf, num } from '../../i18n'
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowDownLeft, ArrowLeft, Check, CheckCircle2, CircleDashed, Download, FileUp, FileText, MessageSquareText, ScanText, ShieldCheck, TriangleAlert, Upload, X } from 'lucide-react'
import { DOC_TYPES } from './extract'
import { Badge } from '../../components/ui/Badge'
import { arabicDigits, extractMax, marketDialectCode, PROFILE_DIALECTS, dialectName } from '../../data/brand'
import { useBrandData } from './store'
import { EmptyState, ErrorState, ForbiddenState, LoadingInline, Modal, Progress, ScreenHead, Skeletons, Toast, useScreenState } from './parts'
import { useSpeech, speechLangFor, SPEECH_LANG_LABEL } from './speech'
import { Mic, Square } from 'lucide-react'

// تمبلت مستند العلامة: ملف ثابت في أصول الموقع نفسه (public/)، فالنزول بيشتغل
// من غير أي هوس خارجي. الرابط بيتبني من base الموقع عشان يشتغل تحت /Idea/.
const TEMPLATE_DOC = `${import.meta.env.BASE_URL}siyaq-brand-document-template.docx`
const TEMPLATE_PREVIEW = `${import.meta.env.BASE_URL}siyaq-brand-document-template.png`


const steps = [
  { id: 1, label: 'الأسئلة', icon: MessageSquareText },
  { id: 2, label: 'المستندات', icon: Upload },
  { id: 3, label: 'الاستخراج', icon: ScanText },
  { id: 4, label: 'الاعتماد', icon: ShieldCheck },
]

export function DiscoveryStudio() {
  const store = useBrandData()
  const { state, retry } = useScreenState()
  const [step, setStep] = useState(1)
  const [draft, setDraft] = useState<Record<string, string>>({})
  // لغة الميكروفون: لهجة العلامة من هويتها، وبعدها لهجة سوق المساحة، وبعدها
  // أول نمط كتابة — والاختيار اليدوي بيغلب الكل. المصدر بيتكتب جنب الليبل.
  const identityDialect = (store.profile.languages || []).find(language => language.language === 'ar' && language.dialect)?.dialect || null
  const marketDialect = store.markets.find(item => item.id === store.workspaceMarketId) ? marketDialectCode(store.markets.find(item => item.id === store.workspaceMarketId)!) : null
  const profileDialect = (store.profiles[0] as unknown as { dialect?: string })?.dialect || null
  const [dialectPick, setDialectPick] = useState<string>('')
  const inherited = identityDialect || marketDialect || profileDialect || null
  // لو اختار نفس اللهجة الموروثة، المصدر بيفضل زي ما هو مش «اختيارك».
  const picked = dialectPick && dialectPick !== inherited ? dialectPick : ''
  const dialectSource: 'manual' | 'identity' | 'market' | 'profile' | 'none' = picked ? 'manual'
    : identityDialect ? 'identity'
      : marketDialect ? 'market'
        : profileDialect ? 'profile' : 'none'
  const brandDialect = picked || inherited
  const speechLang = speechLangFor(brandDialect)
  const dialectSourceLabel = t(dialectSource === 'manual' ? 'اختيارك' : dialectSource === 'identity' ? 'من هوية العلامة' : dialectSource === 'market' ? 'من سوق المساحة' : dialectSource === 'profile' ? 'من نمط الكتابة' : 'مش محددة')
  const [micFor, setMicFor] = useState<string | null>(null)
  const micForRef = useRef<string | null>(null)
  const questionSpeech = useSpeech(speechLang, text => {
    const id = micForRef.current
    if (!id) return
    setDraft(current => ({ ...current, [id]: `${(current[id] || '').trim()} ${text}`.trim() }))
  })
  const talkSpeech = useSpeech(speechLang, text => {
    // «اتكلم عن علامتك»: الكلام بيروح لمسوّدة أول سؤال لسه من غير إجابة.
    const target = store.questions.find(question => question.state !== 'answered')
    if (!target) return
    setDraft(current => ({ ...current, [target.id]: `${(current[target.id] || '').trim()} ${text}`.trim() }))
  })
  const [confirming, setConfirming] = useState(false)
  // الحقل اللي بيتعدّل دلوقتي، ومسوّدته. حقل واحد في المرة عشان الشاشة تفضل هادية.
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()

  const answered = store.questions.filter(q => q.state === 'answered').length
  const accepted = store.extracts.filter(x => x.accepted).length

  const head = <ScreenHead
    eyebrow={t('إدارة العلامة')}
    title={tr('استوديو اكتشاف العلامة')}
    subtitle={tr('أجب عن الأسئلة أو ارفع ملفاتك، لنستخرج هوية علامتك ونعتمدها معاً.')}
    actions={<>
      <Badge tone="info">{tf('{done} من {total} سؤال مكتمل', { done: num(answered), total: num(store.questions.length) })}</Badge>
      <Link className="button button-outline" to="/brand-intelligence">{tr('هوية علامتك التجارية')}<ArrowDownLeft size={16} /></Link>
    </>}
  />

  if (state === 'loading') return <div className="brand-page">{head}<Skeletons rows={4} /></div>
  if (state === 'error') return <div className="brand-page">{head}<ErrorState onRetry={retry} /></div>
  if (state === 'forbidden') return <div className="brand-page">{head}<ForbiddenState /></div>
  if (state === 'empty') return <div className="brand-page">{head}
    <EmptyState title={tr('مفيش جلسة اكتشاف مفتوحة')} text="ابدأ جلسة جديدة: المنصة تسأل أسئلة متفرعة، تقرأ مستنداتك، وتستخرج حقول الهوية وتوريك ثقة كل حقل قبل الاعتماد." action={<button className="button button-primary" onClick={retry}>{tr('ابدأ جلسة جديدة')}</button>} icon={<MessageSquareText size={20} />} />
  </div>

  return <div className="brand-page">
    {head}
    <Toast message={store.notice} />
    <ol className="bi-stepper">
      {steps.map(s => {
        const Icon = s.icon
        const done = s.id < step
        return <li key={s.id} className={`bi-step ${step === s.id ? 'active' : ''} ${done ? 'done' : ''}`}>
          <button onClick={() => setStep(s.id)}>
            <span className="bi-step-num">{done ? <Check size={15} /> : arabicDigits(s.id)}</span>
            <span className="bi-step-copy"><small>{tf('الخطوة {n}', { n: num(s.id) })}</small><strong>{tr(s.label)}</strong></span>
            <Icon size={17} className="bi-step-icon" />
          </button>
        </li>
      })}
    </ol>

    <div className="bi-layout">
      <div className="bi-main">
        {step === 1 && <section className="panel">
          <div className="bi-subhead"><h3>{tr('الاستبيان الذكي')}</h3><span>{tf('الأسئلة بتتفرّع حسب إجابتك · {done}/{total}', { done: num(answered), total: num(store.questions.length) })}</span></div>
          <div className="bi-talk">
            <div>
              <strong>{tr('اتكلم عن علامتك')}</strong>
              <small>{tf('الكلام بينزل في خانة أول سؤال لسه من غير إجابة، وتقدر تعدّله قبل الحفظ. اللهجة: {d} ({src}).', { d: dialectName(brandDialect || '') || t('مش محددة'), src: dialectSourceLabel })}</small>
            </div>
            <button type="button" className={`bi-mic ${talkSpeech.state === 'listening' ? 'is-live' : ''}`}
              onClick={() => { if (talkSpeech.state === 'listening') { talkSpeech.stop(); return } talkSpeech.reset(); talkSpeech.start() }}>
              {talkSpeech.state === 'listening' ? <><Square size={13} />{tr('وقّف')}</> : <><Mic size={13} />{tr('اتكلم')}</>}
            </button>
            {talkSpeech.error && <p className="bi-mic-state is-error">{talkSpeech.error}</p>}
            {talkSpeech.interim && <p className="bi-mic-state is-listening">«{talkSpeech.interim}»</p>}
          </div>
          <Progress value={(answered / store.questions.length) * 100} />
          <div className="bi-questions">
            {store.questions.map((q, index) => <div className={`bi-question ${q.state}`} key={q.id}>
              <div className="bi-question-head">
                <span className="bi-q-index">{arabicDigits(index + 1)}</span>
                <div>
                  <strong>{tr(q.prompt)}</strong>
                  {q.hint && <small>{tr(q.hint)}</small>}
                  {q.followUpOf && <em className="bi-followup">{tr('سؤال متفرّع')}</em>}
                </div>
                {q.state === 'answered' ? <Badge tone="success">{tr('مكتمل')}</Badge> : <Badge tone="warning">{tr('بانتظار الإجابة')}</Badge>}
              </div>
              {q.state === 'answered' ? <p className="bi-answer">{q.answer}</p> : <div className="bi-q-answer">
                {q.options && <div className="bi-options">{q.options.map(o => <button key={o} className="bi-option" onClick={() => store.answerQuestion(q.id, o)}>{tr(o)}</button>)}</div>}
                <textarea rows={2} value={draft[q.id] ?? ''} onChange={e => setDraft(d => ({ ...d, [q.id]: e.target.value }))} placeholder={tr('اكتب الإجابة بكلماتك… أو اتكلم بالميكروفون')} />
                <div className="bi-answer-actions">
                  <button type="button" className={`bi-mic ${micFor === q.id && questionSpeech.state === 'listening' ? 'is-live' : ''}`} aria-label={`إجابة صوتية للسؤال ${index + 1}`}
                    onClick={() => {
                      if (micFor === q.id && questionSpeech.state === 'listening') { questionSpeech.stop(); return }
                      micForRef.current = q.id
                      setMicFor(q.id)
                      questionSpeech.reset()
                      questionSpeech.start()
                    }}>
                    {micFor === q.id && questionSpeech.state === 'listening' ? <><Square size={13} />{tr('وقّف')}</> : <><Mic size={13} />{tr('اتكلم')}</>}
                  </button>
                  <span className="bi-mic-lang">{tf('التعرف: {d}', { d: dialectName(brandDialect || '') || t('مش محدد') })} <em>({dialectSourceLabel})</em></span>
                  <select className="bi-mic-dialect" aria-label={tr('لهجة التعرف')} value={brandDialect || ''} onChange={event => setDialectPick(event.target.value)}>
                    {PROFILE_DIALECTS.ar.filter(entry => entry.id !== 'other' && entry.id !== 'general').map(entry => <option key={entry.id} value={entry.id}>{tr(entry.label)}</option>)}
                  </select>
                  <button className="button button-primary button-small" disabled={!(draft[q.id] ?? '').trim()} onClick={() => { store.answerQuestion(q.id, draft[q.id]); setDraft(d => ({ ...d, [q.id]: '' })) }}>{tr('حفظ الإجابة')}</button>
                </div>
                {micFor === q.id && (questionSpeech.interim || questionSpeech.error || questionSpeech.state !== 'idle') && <p className={`bi-mic-state is-${questionSpeech.state}`}>
                  {questionSpeech.error || (questionSpeech.state === 'listening' ? 'بيسمع… اتكلم عادي' : questionSpeech.state === 'stopped' ? 'وقف. اللي اتسمع اتحط في الخانة فوق' : '')}
                  {questionSpeech.interim && <em> «{questionSpeech.interim}»</em>}
                </p>}
              </div>}
            </div>)}
          </div>
        </section>}

        {step === 2 && <section className="panel">
          <div className="bi-subhead"><h3>{tr('ارفع ملفات علامتك')}</h3><span>{arabicDigits(store.docs.length)} مستندًا</span></div>
          <p className="bi-note">{tr('الملف بيتقرأ، وبنسحب منه حقول الهوية: الاسم والقطاع والوصف والنبرة، والرؤية والرسالة والرسائل الأساسية، والتموضع والوعد وما يميّزها، والجمهور، والكلمات المفضلة والممنوعة، والحقائق. كل حقل بيوصلك ومعاه الجملة اللي جه منها في الملف.')}</p>
          <input ref={fileRef} type="file" accept={DOC_TYPES} hidden onChange={e => { const file = e.target.files?.[0]; if (file) void store.addDoc(file); e.target.value = '' }} />
          <div className="bi-template">
            <a className="bi-template-shot" href={TEMPLATE_PREVIEW} target="_blank" rel="noreferrer" aria-label={tr('افتح معاينة مستند العلامة بحجم كامل')}>
              <img src={TEMPLATE_PREVIEW} alt={tr('الصفحة الأولى من مستند العلامة')} loading="lazy" />
            </a>
            <div className="bi-template-copy">
              <a className="button button-outline" href={TEMPLATE_DOC} download="مستند العلامة — تمبلت.docx"><Download size={15} />{tr('مستند العلامة — تمبلت')}</a>
              <p>{tr('نزّله، املا اللي تعرفه، وارفعُه هنا. اللي مش متأكد منه سيبه فاضي — والأمثلة اللي جوّاه أمثلة بس، امحيها واكتب بتاعك.')}</p>
            </div>
          </div>
          <button
            className="bi-dropzone"
            onClick={() => fileRef.current?.click()}
            onDragOver={e => { e.preventDefault() }}
            onDrop={e => { e.preventDefault(); const file = e.dataTransfer?.files?.[0]; if (file) void store.addDoc(file) }}
          >
            <FileUp size={26} />
            <strong>{tr('اسحب ملف هنا أو اضغط للاختيار')}</strong>
            <span>{tr('دليل العلامة، عرض تقديمي، قائمة أسعار، أو أي ملف فيه اسم علامتك ونبرتها ومصطلحاتك')}</span>
            <span className="bi-drop-line">{tr('PDF · DOCX · PPTX · TXT · MD — بيتقرأ أول ٤٠ ألف حرف، والمستند المصوّر من غير نص ما ينفعش')}</span>
          </button>
          <div className="bi-doc-list">
            {store.docs.map(doc => <div className={`bi-doc ${doc.status}`} key={doc.id}>
              <span className="bi-doc-icon"><FileText size={17} /></span>
              <div className="bi-doc-copy">
                <strong>{doc.name}</strong>
                <small>{doc.type} · {doc.size}</small>
                {doc.status === 'failed' && doc.note && <small className="bi-doc-error">{doc.note}</small>}
                {doc.status === 'failed' && doc.triedAt && <small className="bi-doc-tried">آخر محاولة {doc.triedAt}</small>}
              </div>
              {doc.status === 'processing'
                ? <LoadingInline label="جارٍ التحليل" />
                : doc.status === 'failed'
                  ? <span className="bi-doc-fail">
                      <Badge tone="danger">{tr('ما اتقراش')}</Badge>
                      {/* «جرّب تاني» بيشتغل بس والملف لسه في الصفحة. بعد إعادة التحميل
                          الملف مش موجود، فالزرار كان بيبان وضغطه ما بيعملش حاجة. */}
                      {store.canRetry(doc.id)
                        ? <button className="bi-doc-retry" onClick={() => void store.retryDoc(doc.id)}>{tr('جرّب تاني')}</button>
                        : <button className="bi-doc-retry" onClick={() => fileRef.current?.click()}>{tr('ارفع الملف تاني')}</button>}
                    </span>
                  : <Badge tone="success">{arabicDigits(doc.fields)} حقول مستخرجة</Badge>}
              <button className="bi-doc-remove" aria-label={`احذف ${doc.name}`} title={tr('احذف الملف')} onClick={() => store.removeDoc(doc.id)}><X size={15} /></button>
            </div>)}
          </div>
          <div className="bi-step-actions"><button className="button button-outline" onClick={() => setStep(1)}>{tr('السابق')}</button><button className="button button-primary" onClick={() => setStep(3)}>{tr('التالي: الاستخراج')}<ArrowLeft size={16} /></button></div>
        </section>}

        {step === 3 && <section className="panel">
          <div className="bi-subhead"><h3>{tr('الحقول اللي طلعت من ملفاتك')}</h3><span>{arabicDigits(accepted)} من {arabicDigits(store.extracts.length)} حقلًا مقبول</span></div>
          <p className="bi-note">{tr('كل حقل جنبه الملف اللي جه منه ونسبة ثقة: النسبة معناها قد إيه الملف بيدعم الحقل. أقل من ٧٥٪ راجعه بنفسك قبل الاعتماد. لو القيمة ناقصة أو غلط، «تعديل» بيصحّحها في مكانها من غير ما ترجع للمستند.')}</p>
          {store.docs.some(doc => doc.examples) && <p className="bi-note"><strong>{tr('المستند اللي رفعته فيه أمثلة التمبلت زي ما هي')}</strong>{tr('، فبعض الحقول اللي تحت أمثلة مش بيانات علامتك. عدّلها أو احذفها قبل الاعتماد.')}</p>}
          <div className="bi-extracts">
            {store.extracts.map(field => {
              const editing = editingId === field.id
              const max = extractMax(field.key, field.label)
              const over = max !== undefined && field.value.trim().length > max
              return <div className={`bi-extract ${field.accepted ? 'accepted' : ''} ${field.edited ? 'edited' : ''}${over ? ' over-limit' : ''}`} key={field.id}>
                <div className="bi-extract-main">
                  <div className="bi-extract-head">
                    <strong>{tr(field.label)}</strong>
                    {field.edited
                      ? <Badge tone="info">{tr('معدّل')}</Badge>
                      : <Badge tone={field.confidence >= 85 ? 'success' : field.confidence >= 75 ? 'info' : 'warning'}>{arabicDigits(field.confidence)}٪ ثقة</Badge>}
                  </div>
                  {editing
                    ? <div className="bi-extract-edit">
                        <textarea rows={3} value={editDraft} maxLength={max} onChange={e => setEditDraft(e.target.value)} aria-label={`تعديل ${field.label}`} />
                        {max === undefined
                          ? <small className="bi-field-count bi-field-open">{arabicDigits(editDraft.length)} حرفًا · قائمة بلا حد</small>
                          : <small className={`bi-field-count${editDraft.length > max ? ' is-over' : editDraft.length >= max ? ' is-full' : ''}`}>{arabicDigits(editDraft.length)} / {arabicDigits(max)} حرفًا{editDraft.length > max ? ' — أطول من الحد، اختصره' : editDraft.length >= max ? ' — وصلت للحد' : ''}</small>}
                        <div className="bi-extract-edit-actions">
                          <button className="button button-primary button-small" disabled={!editDraft.trim() || (max !== undefined && editDraft.length > max)} onClick={() => { store.editExtract(field.id, editDraft); setEditingId(null) }}>{tr('حفظ التعديل')}</button>
                          <button className="button button-outline button-small" onClick={() => setEditingId(null)}>{tr('إلغاء')}</button>
                        </div>
                      </div>
                    : <p>{field.value}</p>}
                  {over && <small className="bi-extract-over"><TriangleAlert size={12} /> أطول من سقف الحقل: {arabicDigits(field.value.trim().length)} من {arabicDigits(max)} حرفًا. اختصره من «تعديل» قبل ما تقبله — النص اللي فوق السقف ما بيتبعتش كامل.</small>}
                  {field.edited && field.original && <small className="bi-extract-original">الأصل من المستند: {field.original}</small>}
                  {field.quote && <blockquote className="bi-quote">«{field.quote}»</blockquote>}
                  <small><FileText size={12} /> {field.source}</small>
                </div>
                <div className="bi-extract-side">
                  <button className={`bi-accept ${field.accepted ? 'on' : ''}`} disabled={over} title={over ? `اختصره لـ${max} حرفًا الأول` : undefined} onClick={() => store.toggleExtract(field.id)}>
                    {field.accepted ? <><CheckCircle2 size={15} />{tr('مقبول')}</> : <><CircleDashed size={15} />{tr('راجع')}</>}
                  </button>
                  {!editing && <button className="bi-edit" onClick={() => { setEditingId(field.id); setEditDraft(field.value) }}>{tr('تعديل')}</button>}
                </div>
              </div>
            })}
          </div>
          <div className="bi-step-actions">
            <button className="button button-outline" onClick={() => setStep(2)}>{tr('السابق')}</button>
            <div className="bi-step-actions-end"><button className="button button-outline" onClick={store.acceptAllExtracts}>{tr('قبول الكل')}</button><button className="button button-primary" onClick={() => setStep(4)}>{tr('التالي: الاعتماد')}<ArrowLeft size={16} /></button></div>
          </div>
        </section>}

        {step === 4 && <section className="panel">
          <div className="bi-subhead"><h3>{tr('مراجعة واعتماد الهوية')}</h3><Badge tone="success">{arabicDigits(accepted)} حقلًا جاهزًا</Badge></div>
          <p className="bi-note">{tr('الاعتماد بيحفظ نسخة جديدة من الهوية. الحقول المقبولة بس هي اللي هتدخل، والباقي يفضل مسودة في الاستوديو.')}</p>
          <div className="bi-review-list">
            {store.extracts.filter(x => x.accepted).map(x => <div className="bi-review-row" key={x.id}>
              <CheckCircle2 size={15} />
              <div><strong>{tr(x.label)}{x.edited && <em className="bi-review-edited">{tr('معدّل')}</em>}</strong><p>{x.value}</p></div>
            </div>)}
          </div>
          {accepted === 0 && <div className="bi-inline-warning">{tr('مفيش حقول مقبولة. ارجع للاستخراج واقبل حقلًا واحدًا على الأقل.')}</div>}
          <div className="bi-step-actions">
            <button className="button button-outline" onClick={() => setStep(3)}>{tr('السابق')}</button>
            <button className="button button-primary" disabled={accepted === 0} onClick={() => setConfirming(true)}><ShieldCheck size={16} />{tr('اعتماد وإضافة إلى الهوية')}</button>
          </div>
        </section>}
      </div>

      <aside className="bi-aside">
        <section className="panel bi-side-card">
          <h3>{tr('الجلسة')}</h3>
          <div className="bi-session">
            <div><span>{tr('الأسئلة')}</span><strong>{arabicDigits(answered)}/{arabicDigits(store.questions.length)}</strong></div>
            <Progress value={(answered / store.questions.length) * 100} />
            <div><span>{tr('المستندات')}</span><strong>{arabicDigits(store.docs.length)}</strong></div>
            <div><span>{tr('الحقول المقبولة')}</span><strong>{arabicDigits(accepted)}</strong></div>
          </div>
          <div className="bi-completion-foot"><span>{tr('الجلسة مفتوحة')}</span><span>{tr('أنت')}</span></div>
        </section>
        <section className="panel bi-side-card">
          <h3>{tr('الخطوات')}</h3>
          <ol className="bi-mini-steps">{steps.map(s => <li key={s.id} className={step === s.id ? 'active' : s.id < step ? 'done' : ''}><button onClick={() => setStep(s.id)}>{s.id < step ? <Check size={13} /> : num(s.id)} {tr(s.label)}</button></li>)}</ol>
        </section>
      </aside>
    </div>

    {confirming && <Modal title={tr('اعتماد الهوية من الاستوديو')} onClose={() => setConfirming(false)} footer={<>
      <button className="button button-outline" onClick={() => setConfirming(false)}>{tr('إلغاء')}</button>
      <button className="button button-primary" onClick={() => { const version = store.approveDiscovery('اعتماد من استوديو الاكتشاف'); setConfirming(false); if (version) navigate('/dna-versions') }}>{tr('اعتماد ونشر')}</button>
    </>}>
      <p>هنحفظ نسخة جديدة من الهوية بـ{arabicDigits(accepted)} حقلًا مقبولًا من {arabicDigits(store.docs.length)} مستندًا. نسختك الحالية ({store.versionOrdinalOf(store.activeVersion?.id)}) هتفضل محفوظة في السجل.</p>
    </Modal>}
  </div>
}
