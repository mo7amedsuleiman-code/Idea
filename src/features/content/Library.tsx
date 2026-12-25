import { DismissableDetails } from '../calendar/menus'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, FileText, RotateCcw, Search, Sparkles } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { formatWhen, isApproved, statusLabel, statusTone, type PieceStatus, executionStateText } from '../../data/content'
import { arabicDigits } from '../../data/brand'
import { useBrandData } from '../brand/store'

const filters: { id: 'all' | PieceStatus; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'idea', label: statusLabel.idea },
  { id: 'draft', label: statusLabel.draft },
  { id: 'review', label: statusLabel.review },
  { id: 'in_progress', label: statusLabel.in_progress },
  { id: 'published', label: statusLabel.published },
]

export function Library() {
  const store = useBrandData()
  const [filter, setFilter] = useState<'all' | PieceStatus>('all')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [note, setNote] = useState('')

  const visible = store.pieces
    .filter(p => filter === 'all' || p.status === filter)
    .filter(p => !query.trim() || p.title.includes(query) || p.body.includes(query) || p.typeLabel.includes(query))

  const selected = selectedId ? store.pieceById(selectedId) : undefined
  const counts = {
    all: store.pieces.length,
    idea: store.pieces.filter(p => p.status === 'idea').length,
    draft: store.pieces.filter(p => p.status === 'draft').length,
    review: store.pieces.filter(p => p.status === 'review').length,
    in_progress: store.pieces.filter(p => p.status === 'in_progress').length,
    published: store.pieces.filter(p => p.status === 'published').length,
  }

  return <div className="content-page">
    <div className="welcome-row">
      <div>
        <div className="eyebrow"><FileText size={14} /> مكتبة المحتوى</div>
        <h1>مكتبة المحتوى</h1>
        <p>{counts.all ? `${counts.all} منشور · ${counts.in_progress + counts.published} جاهز · ${counts.review} قيد المراجعة` : 'جميع المنشورات والمسودات المرتبطة بهوية علامتك في مكان واحد.'}</p>
      </div>
      <Link className="button button-primary" to="/content-studio"><Sparkles size={16} /> إنشاء محتوى</Link>
    </div>

    <div className="chip-row">
      {filters.map(f => <button key={f.id} className={`chip ${filter === f.id ? 'active' : ''}`} onClick={() => setFilter(f.id)}>
        {f.label} <span>{counts[f.id]}</span>
      </button>)}
    </div>

    {store.pieces.length === 0 ? <section className="panel empty-piece">
      <FileText size={22} />
      <strong>المكتبة فاضية</strong>
      <span>أول نص يخرج من الاستوديو ويُعتمد سيظهر هنا.</span>
      <Link className="button button-primary" to="/content-studio">ابدأ من الاستوديو</Link>
    </section> : <div className="library-grid">
      <section className="panel table-panel">
        <SectionTitle title="مكتبة المحتوى" subtitle="جميع المنشورات والمسودات المرتبطة بهوية علامتك في مكان واحد." />
        <div className="table-toolbar">
          <div className="search-field"><Search size={16} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="ابحث في العنوان أو النص..." /></div>
        </div>
        <div className="responsive-table">
          <table className="library-table">
            <thead><tr><th>العنوان</th><th>النوع</th><th>الحالة</th><th>آخر تحديث</th></tr></thead>
            <tbody>
              {visible.map(p => <tr key={p.id} className={selectedId === p.id ? 'row-active' : ''} onClick={() => { setSelectedId(p.id); setNote('') }}>
                <td><div className="table-name"><span className="table-file-icon"><FileText size={16} /></span><strong>{p.title || '—'}</strong></div></td>
                <td>{p.typeLabel}</td>
                <td><Badge tone={statusTone[p.status]}>{statusLabel[p.status]}</Badge></td>
                <td>{formatWhen(p.updatedAt)}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
        {visible.length === 0 && <p className="muted-note" style={{ padding: '14px 0' }}>لا يوجد منشور يطابق هذا الفلتر.</p>}
      </section>

      <section className="panel piece-panel">
        {!selected ? <div className="empty-piece">
          <FileText size={22} />
          <strong>اختر منشورًا للمعاينة</strong>
          <span>سيظهر النص هنا مع مصادره وإجراءاته.</span>
        </div> : <>
          <div className="piece-head">
            <div>
              <Badge tone={statusTone[selected.status]}>{statusLabel[selected.status]}</Badge>
              {selected.title && <h3>{selected.title}</h3>}
              <p>{selected.typeLabel} · {selected.objectiveLabel} · {selected.channelLabel} · {selected.marketName}</p>
            </div>
            <span className="piece-version">نسخة {arabicDigits(selected.version)}</span>
          </div>

          <div className="piece-meta">
            <span>{selected.profileName}</span>
            <span>{selected.audienceName}</span>
            <span>هوية {selected.dnaVersionLabel}</span>
          </div>

          {selected.execution && <div className="piece-exec">
            <span>طلب التنفيذ: {executionStateText(selected.execution)}</span>
            {selected.execution.deliverable
              ? <a className="button button-outline button-small" href={selected.execution.deliverable.url} download={selected.execution.deliverable.name}>تنزيل المخرج ({selected.execution.deliverable.name})</a>
              : <span className="muted-note">لم يُرفع مخرج بعد.</span>}
          </div>}

          <div className="piece-read">{selected.body}</div>
          <div className="piece-cta-line">{selected.cta}</div>

          {selected.warnings.length > 0 && <ul className="warn-list">
            {selected.warnings.map(w => <li key={w}>{w}</li>)}
          </ul>}

          {selected.status === 'review' && <>
            <label className="field"><span>ملاحظة الإرجاع (اختياري)</span>
              <input type="text" value={note} onChange={e => setNote(e.target.value)} placeholder="ما الذي يحتاج تعديلًا؟" />
            </label>
            <div className="piece-actions">
              <button className="button button-outline" onClick={() => store.returnPiece(selected.id, note)}><RotateCcw size={15} /> إعادة إلى المسودة</button>
              <button className="button button-primary" onClick={() => store.approvePiece(selected.id)}><CheckCircle2 size={15} /> اعتماد</button>
            </div>
          </>}

          {isApproved(selected.status) && <p className="piece-approved">اعتُمد في {formatWhen(selected.approvedAt)} بواسطة {selected.approvedBy}.</p>}
          {selected.status === 'draft' && <div className="piece-actions">
            <Link className="button button-outline" to={`/content-studio/${selected.id}`}>فتح في الاستوديو</Link>
          </div>}

          <div className="piece-foot">
            <span>أُنشئت {formatWhen(selected.createdAt)} · آخر تحديث {formatWhen(selected.updatedAt)}</span>
          </div>
          <DismissableDetails className="trace-box" summary={<>مصادر الصياغة والمراجعة ({selected.trace.length})</>}>
            <p className="muted-note">الطلب: {selected.brief}</p>
            <ul className="trace">
              {selected.trace.map(t => <li key={t.source + t.detail}><b>{t.source}</b><span>{t.detail}</span></li>)}
            </ul>
          </DismissableDetails>
        </>}
      </section>
    </div>}
  </div>
}
