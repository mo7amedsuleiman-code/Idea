import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, RotateCcw, ShieldCheck } from 'lucide-react'
import { Badge } from '../components/ui/Badge'
import { SectionTitle } from '../components/ui/SectionTitle'
import { arabicDigits } from '../data/brand'
import { formatWhen, isApproved } from '../data/content'
import { useBrandData } from './brand/store'
import { canApprove, canEditText, useCaps } from './team/caps'

// المراجعات والاعتمادات: نصوص فعلية حالتها «بانتظار مراجعتك»، والقرار بيتاخد
// هنا نفسه — اعتماد أو رجوع للمسودة. مفيش صف واحد مش موجود في المساحة.
export function Approvals() {
  const store = useBrandData()
  const caps = useCaps()
  const queue = store.pieces.filter(p => p.status === 'review')
  const approved = store.pieces
    .filter(p => isApproved(p.status))
    .sort((a, b) => (b.approvedAt || '').localeCompare(a.approvedAt || ''))
    .slice(0, 6)
  const [busy, setBusy] = useState('')

  return <div className="generic-page">
    <div className="welcome-row">
      <div>
        <div className="eyebrow"><ShieldCheck size={14} /> مساحة العمل</div>
        <h1>المراجعات والاعتمادات</h1>
        <p>كل نص مستني قرارك. اعتمدته، دخل المكتبة وأصبح جاهزًا لطلب تنفيذ.</p>
      </div>
      <Badge tone={queue.length ? 'warning' : 'success'}>{queue.length ? `${arabicDigits(queue.length)} بانتظار قرارك` : 'مفيش حاجة'}</Badge>
    </div>
    {!canApprove(caps) && <div className="inline-warn">صلاحياتك في المساحة دي: {[caps.generate && 'توليد', caps.review && 'مراجعة'].filter(Boolean).join(' و ') || 'قراءة بس'}. الاعتماد محتاج صلاحية «اعتماد» من مدير المساحة.</div>}

    <section className="panel table-panel">
      <SectionTitle
        title="بانتظار مراجعتك"
        subtitle={queue.length ? `${arabicDigits(queue.length)} نص محتاج قرارك` : 'مفيش نص بانتظار المراجعة.'}
      />
      {queue.length === 0
        ? <div className="tasks-empty" style={{ padding: '26px 8px', textAlign: 'center' }}>
          <CheckCircle2 size={18} />
          <p style={{ margin: '8px 0 0' }}>مفيش نص مستني مراجعة.</p>
          <p className="muted-note" style={{ margin: '6px 0 0' }}>أول ما ترسل نصًا للمراجعة من الاستوديو، هيظهر هنا.</p>
        </div>
        : <div className="review-list">
          {queue.map(piece => <article className="review-card" key={piece.id}>
            <div className="review-head">
              <div>
                <strong>{piece.title || 'بدون عنوان'}</strong>
                <p className="muted-note">{piece.typeLabel} · {piece.channelLabel} · {piece.marketName} · {piece.profileName}</p>
              </div>
              <Badge tone="warning">بانتظار مراجعتك</Badge>
            </div>
            <p className="review-body">{piece.body.length > 240 ? `${piece.body.slice(0, 240)}…` : piece.body}</p>
            {piece.cta && <p className="review-cta">{piece.cta}</p>}
            <div className="review-foot">
              <span className="muted-note">آخر تحديث {formatWhen(piece.updatedAt)}</span>
              <div className="piece-actions">
                <Link className="button button-outline button-small" to={`/content-studio/${piece.id}`}>افتح وراجع <ArrowLeft size={13} /></Link>
                <button className="button button-outline button-small" disabled={busy === piece.id || !canEditText(caps)} title={canEditText(caps) ? undefined : 'محتاج صلاحية مراجعة أو توليد'} onClick={() => { setBusy(piece.id); store.returnPiece(piece.id, 'رجّعها للمراجعة: محتاجة تعديل.'); setBusy('') }}>
                  <RotateCcw size={13} /> رجّع للمسودة
                </button>
                <button className="button button-primary button-small" disabled={busy === piece.id || !canApprove(caps)} title={canApprove(caps) ? undefined : 'محتاج صلاحية اعتماد'} onClick={() => { setBusy(piece.id); store.approvePiece(piece.id); setBusy('') }}>
                  <CheckCircle2 size={13} /> اعتمد
                </button>
              </div>
            </div>
          </article>)}
        </div>}
    </section>

    <section className="panel table-panel">
      <SectionTitle title="اعتُمدت مؤخرًا" subtitle={approved.length ? 'آخر النصوص اللي اعتمدتها' : 'مفيش نصوص معتمدة لسه.'} />
      {approved.length === 0
        ? <p className="muted-note" style={{ padding: '12px 0' }}>لما تعتمد نصًا، هيظهر هنا وفي المكتبة.</p>
        : <div className="responsive-table">
          <table>
            <thead><tr><th>النص</th><th>النوع</th><th>اعتُمد في</th><th></th></tr></thead>
            <tbody>
              {approved.map(piece => <tr key={piece.id}>
                <td><strong>{piece.title || 'بدون عنوان'}</strong><br /><small className="muted-note">{piece.marketName} · {piece.profileName}</small></td>
                <td>{piece.typeLabel}</td>
                <td>{piece.approvedAt ? formatWhen(piece.approvedAt) : '—'}</td>
                <td><Link className="button button-outline button-small" to={`/content-studio/${piece.id}`}>افتح <ArrowLeft size={13} /></Link></td>
              </tr>)}
            </tbody>
          </table>
        </div>}
    </section>
  </div>
}
