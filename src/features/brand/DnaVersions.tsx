import { t as tr } from '../../i18n'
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
  // العدد محسوب من القطع نفسها: كل قطعة بتشيل نسخة الهوية اللي اتكتبت عليها.
  // الرقم المخزَّن في النسخة عمره ما كان بيتحدّث، فما بنعرضهوش.
  const piecesOn = (versionId: string) => store.pieces.filter(piece => piece.dnaVersionId === versionId).length
  const [fromId, setFromId] = useState(store.versions[1]?.id ?? store.versions[0]?.id ?? '')
  const [toId, setToId] = useState(store.activeVersion?.id ?? '')
  const [reverting, setReverting] = useState<string | null>(null)

  const from = store.versions.find(v => v.id === fromId) ?? store.versions[0]
  const to = store.versions.find(v => v.id === toId) ?? store.activeVersion
  const target = store.versions.find(v => v.id === reverting)

  const head = <ScreenHead
    eyebrow="إدارة العلامة"
    title={tr('نسخ الهوية')}
    subtitle={tr('كل نسخة محفوظة من هوية علامتك تبقى هنا. وفي كل مرة تعتمد فيها تعديلًا نحفظ نسخة جديدة، لترى ما تغيّر، وتعود إلى أي نسخة قديمة وقتما تشاء.')}
    actions={<>
      <Badge tone="success">النسخة الحالية: {store.versionOrdinalOf(store.activeVersion?.id)}</Badge>
      <Link className="button button-outline" to="/brand-intelligence">{tr('هوية علامتك التجارية')}<ArrowDownLeft size={16} /></Link>
    </>}
  />

  if (state === 'loading') return <div className="brand-page">{head}<Skeletons rows={3} /></div>
  if (state === 'error') return <div className="brand-page">{head}<ErrorState onRetry={retry} /></div>
  if (state === 'forbidden') return <div className="brand-page">{head}<ForbiddenState /></div>
  if (state === 'empty' || store.versions.length === 0) return <div className="brand-page">{head}
    <EmptyState title={tr('لا توجد نسخ بعد')} text="أول نسخة من الهوية بتتحفظ لما تبدأ، وكل تعديل بيتحفظ فورًا في الهوية الشغالة. السجل هنا بيفضل للمراجعة والرجوع." action={<Link className="button button-primary" to="/brand-intelligence">{tr('ارجع لهوية علامتك التجارية')}<ArrowDownLeft size={16} /></Link>} icon={<History size={20} />} />
  </div>

  return <div className="brand-page">
    {head}
    <Toast message={store.notice} />
    <div className="bi-version-layout">
      <section className="panel bi-version-list">
        <div className="bi-subhead"><h3>{tr('النسخ')}</h3><span>{arabicDigits(store.versions.length)} نسخ</span></div>
        <ol className="bi-timeline">
          {store.versions.map(v => <li key={v.id} className={`bi-version ${v.status === 'active' ? 'active' : ''}`}>
            <div className="bi-version-head">
              <div className="bi-version-title">
                <strong>{store.versionName(v.id)}</strong>
                {v.status === 'active' ? <Badge tone="success">{tr('الحالية')}</Badge> : <Badge>{tr('قديمة')}</Badge>}
              </div>
              <span className="bi-version-date">{v.createdAt}</span>
            </div>
            <p>{v.reason}</p>
            <div className="bi-version-meta">
              <span>اعتمدها {v.author}</span>
              <span>· {arabicDigits(piecesOn(v.id))} {piecesOn(v.id) === 1 ? 'منشور مبني عليها' : 'منشورات مبنية عليها'}</span>
              <span>· {arabicDigits(v.changes.length)} تعديل</span>
            </div>
            <div className="bi-version-actions">
              <button className="text-button" onClick={() => { setFromId(v.id); setToId(store.activeVersion?.id ?? '') }}><GitCompare size={14} />{tr('قارن بالنسخة الحالية')}</button>
              {v.status !== 'active' && <button className="text-button" onClick={() => setReverting(v.id)}><RotateCcw size={14} />{tr('أعِد الهوية إلى هذه النسخة')}</button>}
            </div>
          </li>)}
        </ol>
      </section>

      <div className="bi-version-side">
        <section className="panel">
          <div className="bi-subhead"><h3>{tr('ما الذي تغيّر بين النسختين؟')}</h3><GitCompare size={15} /></div>
          <div className="bi-compare-selects">
            <label className="field"><span>{tr('من نسخة')}</span><select value={from?.id} onChange={e => setFromId(e.target.value)}>{store.versions.map(v => <option key={v.id} value={v.id}>{store.versionName(v.id)}</option>)}</select></label>
            <label className="field"><span>{tr('لنسخة')}</span><select value={to?.id} onChange={e => setToId(e.target.value)}>{store.versions.map(v => <option key={v.id} value={v.id}>{store.versionName(v.id)}</option>)}</select></label>
          </div>
          {from?.id === to?.id ? <p className="bi-note">{tr('اختر نسختين مختلفتين لعرض الفرق.')}</p> : <div className="bi-diff">
            <div className="bi-diff-head"><span>{store.versionName(from?.id)} · قبل</span><span>{store.versionName(to?.id)} · بعد</span></div>
            {(to?.changes ?? []).map(change => <div className="bi-diff-row" key={change.field}>
              <strong>{change.field}</strong>
              <div className="bi-diff-cols">
                <p className="before">{change.before}</p>
                <p className="after">{change.after}</p>
              </div>
            </div>)}
            {!to?.changes.length && <p className="bi-note">{tr('لم يُسجَّل في هذه النسخة أي تعديل.')}</p>}
          </div>}
        </section>

        <section className="panel">
          <div className="bi-subhead"><h3>{tr('سجل التغييرات')}</h3><span>{arabicDigits(store.audit.length)} تعديل</span></div>
          <ul className="bi-audit">
            {store.audit.slice(0, 8).map(entry => <li key={entry.id}>
              <span className="bi-audit-dot" />
              <div><strong>{entry.actor}</strong> <span>{entry.action}</span><small>{store.versionNameByLabel(entry.target)}</small></div>
              <time>{entry.at}</time>
            </li>)}
          </ul>
        </section>
      </div>
    </div>

    {target && <Modal title={`العودة إلى ${store.versionName(target.id)}؟`} onClose={() => setReverting(null)} footer={<>
      <button className="button button-outline" onClick={() => setReverting(null)}>{tr('إلغاء')}</button>
      <button className="button button-primary" onClick={() => { store.revertTo(target.id); setReverting(null) }}><ShieldCheck size={15} />{tr('أعِد الهوية إلى هذه النسخة')}</button>
    </>}>
      <p>لا نحذف شيئًا. سنحفظ نسخة جديدة بمحتوى {store.versionName(target.id)} نفسه، وتبقى نسختك الحالية ({store.versionOrdinalOf(store.activeVersion?.id)}) محفوظة في السجل. أما المنشورات التي كُتبت على النسخ القديمة فتبقى كما هي.</p>
    </Modal>}
  </div>
}
