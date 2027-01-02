import { t as tr, t, tf, num , tn } from '../i18n'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, ClipboardList, Send } from 'lucide-react'
import { Badge } from '../components/ui/Badge'
import { SectionTitle } from '../components/ui/SectionTitle'
import { arabicDigits } from '../data/brand'
import { executionLabel, executionStateOf, executionStateText, formatWhen, isApproved } from '../data/content'
import { useBrandData } from './brand/store'

// المهام المطلوبة: نفس اللي في الرئيسية، بس بتفصيل. كل صف هو شيء حقيقي في
// مساحة العمل — منشور مستني مراجعة، طلب تنفيذ لسه مفتوح، أو تعديلات هوية
// مستنية اعتماد. مفيش أرقام ولا صفوف تجريبية هنا.
type Filter = 'all' | 'review' | 'execution' | 'identity'

export function Tasks() {
  const store = useBrandData()
  const pieces = store.pieces
  const [filter, setFilter] = useState<Filter>('all')

  const executionTasks = pieces.filter(p => isApproved(p.status) && p.execution && executionStateOf(p.execution) !== 'delivered')
  const reviewTasks = pieces.filter(p => p.status === 'review')
  const identityPending = store.pendingFields.length
  const total = executionTasks.length + reviewTasks.length + (identityPending ? 1 : 0)
  const show = (kind: Filter) => filter === 'all' || filter === kind

  const chips: { id: Filter; label: string; count: number }[] = [
    { id: 'all', label: t('الكل'), count: total },
    { id: 'review', label: t('بانتظار مراجعتك'), count: reviewTasks.length },
    { id: 'execution', label: t('طلبات التنفيذ'), count: executionTasks.length },
    { id: 'identity', label: t('تعديلات الهوية'), count: identityPending ? 1 : 0 },
  ]

  return <div className="generic-page">
    <div className="welcome-row">
      <div>
        <div className="eyebrow"><ClipboardList size={14} />{tr('مساحة العمل')}</div>
        <h1>{tr('المهام المطلوبة')}</h1>
        <p>{tr('كل شيء مستني إجراء منك الآن: نص للمراجعة، طلب تنفيذ لسه مفتوح، أو تعديلات هوية للاعتماد.')}</p>
      </div>
      <Badge tone={total ? 'warning' : 'success'}>{total ? tf('{n} بانتظار إجراء', { n: num(total) }) : t('لا شيء')}</Badge>
    </div>

    <div className="task-filters" role="group" aria-label={tr('تصفية المهام')}>
      {chips.map(chip => <button
        key={chip.id}
        className={`task-filter ${filter === chip.id ? 'is-active' : ''}`}
        aria-pressed={filter === chip.id}
        onClick={() => setFilter(chip.id)}
      >{chip.label}<em>{arabicDigits(chip.count)}</em></button>)}
    </div>

    {show('execution') && <section className="panel table-panel">
      <SectionTitle
        title={tr('طلبات التنفيذ المفتوحة')}
        subtitle={executionTasks.length ? tn(executionTasks.length, 'طلب واحد لسه مفتوح', '{n} طلبات لسه مفتوحة') : t('مفيش طلبات تنفيذ مفتوحة.')}
      />
      {executionTasks.length === 0
        ? <p className="muted-note" style={{ padding: '12px 0' }}>{tr('كل طلبات التنفيذ اتسلّمت.')}</p>
        : <div className="responsive-table">
          <table>
            <thead><tr><th>{tr('المنشور')}</th><th>{tr('النوع')}</th><th>{tr('الحالة')}</th><th>{tr('اتطلب')}</th><th></th></tr></thead>
            <tbody>
              {executionTasks.map(piece => <tr key={piece.id}>
                <td><strong>{piece.title || 'بدون عنوان'}</strong><br /><small className="muted-note">{piece.profileName} · {piece.marketName}</small></td>
                <td>{executionLabel(piece.execution!.type)}</td>
                <td><Badge tone={executionStateOf(piece.execution) === 'in_progress' ? 'info' : 'warning'}>{executionStateText(piece.execution)}</Badge></td>
                <td>{piece.execution?.at ? formatWhen(piece.execution.at) : '—'}</td>
                <td><Link className="button button-outline button-small" to={`/content-studio/${piece.id}`}>{tr('افتح')}<ArrowLeft size={13} /></Link></td>
              </tr>)}
            </tbody>
          </table>
        </div>}
    </section>}

    {show('review') && <section className="panel table-panel">
      <SectionTitle
        title={tr('بانتظار المراجعة')}
        subtitle={reviewTasks.length ? tn(reviewTasks.length, 'نص واحد محتاج قرارك', '{n} نصوص محتاجة قرارك') : t('مفيش نصوص بانتظار المراجعة.')}
      />
      {reviewTasks.length === 0
        ? <p className="muted-note" style={{ padding: '12px 0' }}>{tr('مفيش نص بانتظار المراجعة.')}</p>
        : <div className="responsive-table">
          <table>
            <thead><tr><th>{tr('المنشور')}</th><th>{tr('النوع')}</th><th>{tr('آخر تحديث')}</th><th></th></tr></thead>
            <tbody>
              {reviewTasks.map(piece => <tr key={piece.id}>
                <td><strong>{piece.title || 'بدون عنوان'}</strong><br /><small className="muted-note">{piece.profileName} · {piece.marketName}</small></td>
                <td>{tr(piece.typeLabel ?? '')}</td>
                <td>{formatWhen(piece.updatedAt)}</td>
                <td><Link className="button button-outline button-small" to={`/content-studio/${piece.id}`}>{tr('راجع')}<ArrowLeft size={13} /></Link></td>
              </tr>)}
            </tbody>
          </table>
        </div>}
    </section>}

    {show('identity') && <section className="panel table-panel">
      <SectionTitle title={tr('اعتماد تعديلات الهوية')} subtitle={identityPending ? tn(identityPending, 'تعديل واحد مستني اعتماد', '{n} تعديلات مستنية اعتماد') : t('مفيش تعديلات هوية معلّقة.')} />
      {identityPending === 0
        ? <p className="muted-note" style={{ padding: '12px 0' }}>{tr('ملف الهوية معتمد زي ما هو.')}</p>
        : <div className="task-list">
          <Link className="task-row" to="/brand-intelligence">
            <span className="task-priority medium" />
            <div><strong>{tr('اعتماد تعديلات الهوية')}</strong><small>{tn(identityPending, 'تعديل واحد · {v}', '{n} تعديلات · {v}', { v: store.versionName(store.activeVersion?.id) === '—' ? t('بدون نسخة') : tr(store.versionName(store.activeVersion?.id)) })}</small></div>
            <Badge tone="info">{tr('اعتماد')}</Badge>
          </Link>
        </div>}
    </section>}

    {total === 0 && <section className="panel">
      <div className="tasks-empty" style={{ padding: '24px 8px', textAlign: 'center' }}>
        <CheckCircle2 size={18} />
        <p style={{ margin: '8px 0 0' }}>{tr('كل المهام مكتملة. مفيش حاجة مستنية إجراء منك.')}</p>
        <p className="muted-note" style={{ margin: '6px 0 0' }}>{tr('أول ما يبقى فيه نص للمراجعة أو طلب تنفيذ، هيظهر هنا.')}</p>
      </div>
    </section>}

    {executionTasks.length > 0 && <p className="muted-note" style={{ paddingInline: 4 }}><Send size={13} />{tr('طلبات التنفيذ بتتسلّم من الاستوديو: تفتح المنشور وترفع المخرج.')}</p>}
  </div>
}
