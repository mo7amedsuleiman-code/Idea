import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, FileText, RefreshCw, Send, Sparkles, TriangleAlert } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { audienceSegments } from '../../data/brand'
import { CHANNELS, CONTENT_TYPES, OBJECTIVES, formatWhen, statusLabel, statusTone } from '../../data/content'
import { useBrandData } from '../brand/store'

type Edit = { title: string; body: string; cta: string }

export function Studio() {
  const store = useBrandData()
  const navigate = useNavigate()
  const { pieceId } = useParams<{ pieceId: string }>()
  const approvedProfile = store.profiles.find(p => p.status === 'approved') ?? store.profiles[0]

  const [form, setForm] = useState({
    typeId: CONTENT_TYPES[0].id,
    objectiveId: OBJECTIVES[0].id,
    channelId: CHANNELS[0].id,
    profileId: approvedProfile?.id ?? '',
    marketId: store.markets[0]?.id ?? '',
    audienceId: audienceSegments[0]?.id ?? '',
    brief: '',
  })
  const [activeId, setActiveId] = useState<string | null>(pieceId ?? null)
  const [edit, setEdit] = useState<Edit | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [error, setError] = useState('')
  const bodyRef = useRef<HTMLTextAreaElement>(null)

  const piece = activeId ? store.pieceById(activeId) : undefined
  const type = CONTENT_TYPES.find(t => t.id === form.typeId)

  // The piece lives in the URL, so a reload, the back button and a shared link
  // all reopen the same piece instead of an empty form.
  useEffect(() => {
    setActiveId(pieceId ?? null)
  }, [pieceId])

  useEffect(() => {
    if (!piece) { setEdit(null); return }
    setEdit({ title: piece.title, body: piece.body, cta: piece.cta })
  }, [piece?.id, piece?.updatedAt])

  // The body grows with the text so the whole piece is visible while editing.
  // Measured again after the frame and after fonts settle, because Arabic text
  // reflows taller once the webfont is in and a single early measure clips it.
  const grow = () => {
    const el = bodyRef.current
    if (!el) return
    el.style.height = 'auto'
    const chrome = el.offsetHeight - el.clientHeight // borders: scrollHeight excludes them
    el.style.height = `${el.scrollHeight + chrome}px`
  }

  useEffect(() => {
    grow()
    const frame = requestAnimationFrame(grow)
    document.fonts?.ready.then(grow).catch(() => undefined)
    return () => cancelAnimationFrame(frame)
  }, [edit?.body, piece?.id])

  const set = (patch: Partial<typeof form>) => setForm(current => ({ ...current, ...patch }))

  const generate = () => {
    if (!form.brief.trim()) { setError('اكتب أولًا ما المطلوب من القطعة.'); return }
    setError('')
    const result = store.createPiece(form)
    setWarnings(result.warnings)
    if (result.piece) {
      setActiveId(result.piece.id)
      navigate(`/content-studio/${result.piece.id}`, { replace: true })
    }
  }

  const regenerate = () => {
    if (!piece) return
    const result = store.regeneratePiece(piece.id)
    setWarnings(result.warnings)
  }

  const dirty = !!piece && !!edit && (edit.title !== piece.title || edit.body !== piece.body || edit.cta !== piece.cta)

  return <div className="content-page">
    <div className="welcome-row">
      <div>
        <div className="eyebrow"><Sparkles size={14} /> إنشاء محتوى</div>
        <h1>من بيانات العلامة إلى نص جاهز للمراجعة</h1>
        <p>اختر النوع والهدف والسوق ونمط الكتابة، وسيُبنى النص من حقول هوية علامتك — لا من قوالب عامة.</p>
      </div>
    </div>

    <div className="studio-grid">
      <section className="panel">
        <SectionTitle title="الطلب" subtitle="كل حقل هنا يغيّر النص الناتج فعليًا." />
        <div className="form-grid">
          <label className="field"><span>العلامة التجارية</span>
            <select value={store.brandName} disabled><option>{store.brandName}</option></select>
          </label>
          <label className="field"><span>نوع المحتوى</span>
            <select value={form.typeId} onChange={e => set({ typeId: e.target.value })}>
              {CONTENT_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
          <label className="field"><span>الهدف</span>
            <select value={form.objectiveId} onChange={e => set({ objectiveId: e.target.value })}>
              {OBJECTIVES.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </label>
          <label className="field"><span>القناة</span>
            <select value={form.channelId} onChange={e => set({ channelId: e.target.value })}>
              {CHANNELS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
          <label className="field"><span>السوق</span>
            <select value={form.marketId} onChange={e => set({ marketId: e.target.value })}>
              {store.markets.map(m => <option key={m.id} value={m.id}>{m.name} · {m.dialect}</option>)}
            </select>
          </label>
          <label className="field"><span>الشريحة</span>
            <select value={form.audienceId} onChange={e => set({ audienceId: e.target.value })}>
              {audienceSegments.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label className="field full-field"><span>نمط الكتابة</span>
            <select value={form.profileId} onChange={e => set({ profileId: e.target.value })}>
              {store.profiles.map(p => <option key={p.id} value={p.id}>{p.name} · {p.status === 'approved' ? 'معتمد' : 'غير معتمد'}</option>)}
            </select>
          </label>
          <label className="field full-field"><span>وصف المطلوب</span>
            <textarea rows={4} value={form.brief} onChange={e => set({ brief: e.target.value })} placeholder="ما الذي يجب أن تقوله القطعة؟ اكتب الفكرة أو المناسبة." />
            <small className="field-note">النص يُبنى من ملف العلامة ونمط الكتابة ومعجم السوق فقط. ما تكتبه هنا يُحفظ مع القطعة للمراجع، لكنه لا يغيّر النص في هذه النسخة بعد.</small>
          </label>
        </div>
        <div className="form-actions">
          <span className="muted-note">{type?.hint}</span>
          <button className="button button-primary" onClick={generate}><Sparkles size={16} /> توليد المسودة</button>
        </div>
        {error && <div className="inline-warn">{error}</div>}
        <p className="muted-note studio-note">
          المصدر: حقول الهوية وإصدارها النشط ({store.activeVersion?.label})، ونمط الكتابة المختار، ومعجم السوق.
        </p>
      </section>

      <section className="panel piece-panel">
        {!piece ? <div className="empty-piece">
          <FileText size={22} />
          <strong>{pieceId ? 'القطعة غير موجودة' : 'لا مسودة بعد'}</strong>
          <span>{pieceId ? 'ربما حُذفت، أو أن الرابط لا يخص هذه المساحة.' : 'املأ الطلب ثم اضغط «توليد المسودة». سيظهر النص هنا مع مصادره.'}</span>
        </div> : <>
          <div className="piece-head">
            <div>
              <Badge tone={statusTone[piece.status]}>{statusLabel[piece.status]}</Badge>
              <h3>{piece.title}</h3>
              <p>{piece.typeLabel} · {piece.objectiveLabel} · {piece.channelLabel} · {piece.marketName} · {piece.profileName}</p>
            </div>
            <span className="piece-version">إصدار {piece.version}</span>
          </div>

          {edit && <>
            <label className="field"><span>العنوان</span>
              <input type="text" value={edit.title} disabled={piece.status === 'approved'} onChange={e => setEdit({ ...edit, title: e.target.value })} />
            </label>
            <label className="field"><span>النص</span>
              <textarea ref={bodyRef} className="piece-body" rows={6} value={edit.body} disabled={piece.status === 'approved'} onChange={e => setEdit({ ...edit, body: e.target.value })} />
            </label>
            <label className="field"><span>النداء</span>
              <input type="text" value={edit.cta} disabled={piece.status === 'approved'} onChange={e => setEdit({ ...edit, cta: e.target.value })} />
            </label>
          </>}

          {(warnings.length > 0 || piece.warnings.length > 0) && <ul className="warn-list">
            {(warnings.length ? warnings : piece.warnings).map(w => <li key={w}><TriangleAlert size={12} /> {w}</li>)}
          </ul>}

          <div className="piece-actions">
            {piece.status !== 'approved' && <button className="button button-outline" disabled={!dirty} onClick={() => { store.updatePiece(piece.id, edit!); setWarnings([]) }}>حفظ التعديلات</button>}
            {piece.status !== 'approved' && <button className="button button-outline" onClick={regenerate}><RefreshCw size={15} /> إعادة التوليد</button>}
            {piece.status === 'draft' && <button className="button button-outline" disabled={dirty} onClick={() => store.submitPiece(piece.id)}><Send size={15} /> إرسال للمراجعة</button>}
            {piece.status !== 'approved' && <button className="button button-primary" disabled={dirty} onClick={() => { store.updatePiece(piece.id, edit!); store.approvePiece(piece.id) }}><CheckCircle2 size={15} /> اعتماد</button>}
            {piece.status === 'approved' && <span className="piece-approved">اعتُمد في {formatWhen(piece.approvedAt)} بواسطة {piece.approvedBy} · <Link to="/content-library">في المكتبة <ArrowLeft size={12} /></Link></span>}
          </div>
          {dirty && <p className="muted-note">لديك تعديلات غير محفوظة. احفظها قبل الإرسال أو الاعتماد.</p>}

          <div className="piece-foot">
            <span>أُنشئت {formatWhen(piece.createdAt)} · آخر تحديث {formatWhen(piece.updatedAt)}</span>
            <span>هوية {piece.dnaVersionLabel}</span>
          </div>

          <details className="trace-box">
            <summary>مصادر النص وملاحظات المراجع ({piece.trace.length})</summary>
            <ul className="trace">
              {piece.trace.map(t => <li key={t.source + t.detail}><b>{t.source}</b><span>{t.detail}</span></li>)}
            </ul>
            <div className="history">
              {piece.history.slice(0, 4).map((h, i) => <div key={i}><span>{formatWhen(h.at)}</span>{h.action}{h.note ? ` — ${h.note}` : ''}</div>)}
            </div>
          </details>
        </>}
      </section>
    </div>
  </div>
}
