import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownLeft, GitCompare, History, RotateCcw, ShieldCheck } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { arabicDigits } from '../../data/brand'
import { useBrandData } from './store'
import { EmptyState, ErrorState, ForbiddenState, Modal, ScreenHead, Skeletons, Toast, useScreenState } from './parts'

export function DnaVersions() {
  const store = useBrandData()
  const { state, retry } = useScreenState()
  const [fromId, setFromId] = useState(store.versions[1]?.id ?? store.versions[0]?.id ?? '')
  const [toId, setToId] = useState(store.activeVersion?.id ?? '')
  const [reverting, setReverting] = useState<string | null>(null)

  const from = store.versions.find(v => v.id === fromId) ?? store.versions[0]
  const to = store.versions.find(v => v.id === toId) ?? store.activeVersion
  const target = store.versions.find(v => v.id === reverting)

  const head = <ScreenHead
    eyebrow="إدارة العلامة"
    title="إصدارات الـDNA وسجل التعديلات"
    subtitle="يُوثَّق كل تعديل على هوية العلامة تلقائياً، ويبقى كل محتوى مرتبطاً بالإصدار الذي صيغ بناءً عليه."
    actions={<>
      <Badge tone="success">الإصدار النشط {store.activeVersion?.label ?? '—'}</Badge>
      <Link className="button button-outline" to="/brand-intelligence">ذكاء العلامة <ArrowDownLeft size={16} /></Link>
    </>}
  />

  if (state === 'loading') return <div className="brand-page">{head}<Skeletons rows={3} /></div>
  if (state === 'error') return <div className="brand-page">{head}<ErrorState onRetry={retry} /></div>
  if (state === 'forbidden') return <div className="brand-page">{head}<ForbiddenState /></div>
  if (state === 'empty' || store.versions.length === 0) return <div className="brand-page">{head}
    <EmptyState title="مفيش إصدارات مسجلة" text="أول اعتماد للـDNA بينشئ الإصدار V1.0، وبعده كل تعديل بيتسجل باسم صاحبه وسببه." action={<Link className="button button-primary" to="/brand-intelligence">ارجع لذكاء العلامة <ArrowDownLeft size={16} /></Link>} icon={<History size={20} />} />
  </div>

  return <div className="brand-page">
    {head}
    <Toast message={store.notice} />
    <div className="bi-version-layout">
      <section className="panel bi-version-list">
        <div className="bi-subhead"><h3>الإصدارات</h3><span>{arabicDigits(store.versions.length)} إصدارًا</span></div>
        <ol className="bi-timeline">
          {store.versions.map(v => <li key={v.id} className={`bi-version ${v.status === 'active' ? 'active' : ''}`}>
            <div className="bi-version-head">
              <div className="bi-version-title">
                <strong>{v.label}</strong>
                {v.status === 'active' ? <Badge tone="success">نشط</Badge> : <Badge>مؤرشف</Badge>}
              </div>
              <span className="bi-version-date">{v.createdAt}</span>
            </div>
            <p>{v.reason}</p>
            <div className="bi-version-meta">
              <span>{v.author}</span>
              <span>· {arabicDigits(v.contentCount)} منشور مرتبط</span>
              <span>· {arabicDigits(v.changes.length)} تغييرات</span>
            </div>
            <div className="bi-version-actions">
              <button className="text-button" onClick={() => { setFromId(v.id); setToId(store.activeVersion?.id ?? '') }}><GitCompare size={14} /> قارن بالنشط</button>
              {v.status !== 'active' && <button className="text-button" onClick={() => setReverting(v.id)}><RotateCcw size={14} /> استعادة هذا الإصدار</button>}
            </div>
          </li>)}
        </ol>
      </section>

      <div className="bi-version-side">
        <section className="panel">
          <div className="bi-subhead"><h3>مقارنة بين إصدارين</h3><GitCompare size={15} /></div>
          <div className="bi-compare-selects">
            <label className="field"><span>من</span><select value={from?.id} onChange={e => setFromId(e.target.value)}>{store.versions.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}</select></label>
            <label className="field"><span>إلى</span><select value={to?.id} onChange={e => setToId(e.target.value)}>{store.versions.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}</select></label>
          </div>
          {from?.id === to?.id ? <p className="bi-note">اختر إصدارين مختلفين لعرض الفرق.</p> : <div className="bi-diff">
            <div className="bi-diff-head"><span>{from?.label}</span><span>{to?.label}</span></div>
            {(to?.changes ?? []).map(change => <div className="bi-diff-row" key={change.field}>
              <strong>{change.field}</strong>
              <div className="bi-diff-cols">
                <p className="before">{change.before}</p>
                <p className="after">{change.after}</p>
              </div>
            </div>)}
            {!to?.changes.length && <p className="bi-note">الإصدار ده مش فيه تغييرات مسجلة.</p>}
          </div>}
        </section>

        <section className="panel">
          <div className="bi-subhead"><h3>سجل التعديلات</h3><span>{arabicDigits(store.audit.length)} حركة</span></div>
          <ul className="bi-audit">
            {store.audit.slice(0, 8).map(entry => <li key={entry.id}>
              <span className="bi-audit-dot" />
              <div><strong>{entry.actor}</strong> <span>{entry.action}</span><small>{entry.target}</small></div>
              <time>{entry.at}</time>
            </li>)}
          </ul>
        </section>
      </div>
    </div>

    {target && <Modal title={`رجوع إلى ${target.label}`} onClose={() => setReverting(null)} footer={<>
      <button className="button button-outline" onClick={() => setReverting(null)}>إلغاء</button>
      <button className="button button-primary" onClick={() => { store.revertTo(target.id); setReverting(null) }}><ShieldCheck size={15} /> إنشاء إصدار الرجوع</button>
    </>}>
      <p>الرجوع مش بيمسح حاجة: هيتعمل إصدار جديد {arabicDigits(store.versions.length + 1)} بقيم {target.label}، والإصدار الحالي {store.activeVersion.label} هيفضل في السجل. المحتوى القديم يفضل مربوط بالإصدار اللي اتولد عليه.</p>
    </Modal>}
  </div>
}
