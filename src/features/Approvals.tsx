import { t as tr, t, tf, num , tn } from '../i18n'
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
        <div className="eyebrow"><ShieldCheck size={14} />{tr('مساحة العمل')}</div>
        <h1>{tr('المراجعات والاعتمادات')}</h1>
        <p>{tr('كل نص مستني قرارك. اعتمدته، دخل المكتبة وأصبح جاهزًا لطلب تنفيذ.')}</p>
      </div>
      <Badge tone={queue.length ? 'warning' : 'success'}>{queue.length ? tf('{n} بانتظار قرارك', { n: num(queue.length) }) : t('مفيش حاجة')}</Badge>
    </div>
    {!canApprove(caps) && <div className="inline-warn">صلاحياتك في المساحة دي: {[caps.generate && 'توليد', caps.review && 'مراجعة'].filter(Boolean).join(' و ') || 'قراءة بس'}. الاعتماد محتاج صلاحية «اعتماد» من مدير المساحة.</div>}

    <section className="panel table-panel">
      <SectionTitle
        title={tr('بانتظار مراجعتك')}
        subtitle={queue.length ? tn(queue.length, 'نص واحد محتاج قرارك', '{n} نصوص محتاجة قرارك') : t('مفيش نص بانتظار المراجعة.')}
      />
      {queue.length === 0
        ? <div className="tasks-empty" style={{ padding: '26px 8px', textAlign: 'center' }}>
          <CheckCircle2 size={18} />
          <p style={{ margin: '8px 0 0' }}>{tr('مفيش نص مستني مراجعة.')}</p>
          <p className="muted-note" style={{ margin: '6px 0 0' }}>{tr('أول ما ترسل نصًا للمراجعة من الاستوديو، هيظهر هنا.')}</p>
        </div>
        : <div className="review-list">
          {queue.map(piece => <article className="review-card" key={piece.id}>
            <div className="review-head">
              <div>
                <strong>{piece.title || 'بدون عنوان'}</strong>
                <p className="muted-note">{tr(piece.typeLabel ?? '')} · {tr(piece.channelLabel ?? '')} · {tr(piece.marketName ?? '')} · {tr(piece.profileName ?? '')}</p>
              </div>
              <Badge tone="warning">{tr('بانتظار مراجعتك')}</Badge>
            </div>
            <p className="review-body">{piece.body.length > 240 ? `${piece.body.slice(0, 240)}…` : piece.body}</p>
            {piece.cta && <p className="review-cta">{piece.cta}</p>}
            <div className="review-foot">
              <span className="muted-note">آخر تحديث {formatWhen(piece.updatedAt)}</span>
              <div className="piece-actions">
                <Link className="button button-outline button-small" to={`/content-studio/${piece.id}`}>{tr('افتح وراجع')}<ArrowLeft size={13} /></Link>
                <button className="button button-outline button-small" disabled={busy === piece.id || !canEditText(caps)} title={canEditText(caps) ? undefined : 'محتاج صلاحية مراجعة أو توليد'} onClick={() => { setBusy(piece.id); store.returnPiece(piece.id, 'رجّعها للمراجعة: محتاجة تعديل.'); setBusy('') }}>
                  <RotateCcw size={13} />{tr('رجّع للمسودة')}</button>
                <button className="button button-primary button-small" disabled={busy === piece.id || !canApprove(caps)} title={canApprove(caps) ? undefined : 'محتاج صلاحية اعتماد'} onClick={() => { setBusy(piece.id); store.approvePiece(piece.id); setBusy('') }}>
                  <CheckCircle2 size={13} />{tr('اعتمد')}</button>
              </div>
            </div>
          </article>)}
        </div>}
    </section>

    <section className="panel table-panel">
      <SectionTitle title={tr('اعتُمدت مؤخرًا')} subtitle={approved.length ? t('آخر النصوص اللي اعتمدتها') : t('مفيش نصوص معتمدة لسه.')} />
      {approved.length === 0
        ? <p className="muted-note" style={{ padding: '12px 0' }}>{tr('لما تعتمد نصًا، هيظهر هنا وفي المكتبة.')}</p>
        : <div className="responsive-table">
          <table>
            <thead><tr><th>{tr('النص')}</th><th>{tr('النوع')}</th><th>{tr('اعتُمد في')}</th><th></th></tr></thead>
            <tbody>
              {approved.map(piece => <tr key={piece.id}>
                <td><strong>{piece.title || t('بدون عنوان')}</strong><br /><small className="muted-note">{tr(piece.marketName ?? '')} · {tr(piece.profileName ?? '')}</small></td>
                <td>{tr(piece.typeLabel ?? '')}</td>
                <td>{piece.approvedAt ? formatWhen(piece.approvedAt) : '—'}</td>
                <td><Link className="button button-outline button-small" to={`/content-studio/${piece.id}`}>{tr('افتح')}<ArrowLeft size={13} /></Link></td>
              </tr>)}
            </tbody>
          </table>
        </div>}
    </section>
  </div>
}
