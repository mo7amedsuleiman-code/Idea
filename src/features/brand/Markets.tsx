import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownLeft, Globe2, Languages, Plus, Save, Trash2 } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { arabicDigits } from '../../data/brand'
import { useBrandData } from './store'
import { EmptyState, ErrorState, ForbiddenState, Progress, ScreenHead, Skeletons, Toast, useScreenState } from './parts'

const statusLabel = { complete: 'تغطية كاملة', partial: 'تغطية جزئية', missing: 'ناقصة' } as const
const statusTone = { complete: 'success', partial: 'warning', missing: 'danger' } as const

export function Markets() {
  const store = useBrandData()
  const { state, retry } = useScreenState()
  const [selectedId, setSelectedId] = useState(store.markets[0]?.id ?? '')
  const [term, setTerm] = useState({ term: '', local: '', note: '' })
  const market = store.markets.find(m => m.id === selectedId) ?? store.markets[0]

  const head = <ScreenHead
    eyebrow="إدارة العلامة"
    title="الأسواق واللهجات واللغات"
    subtitle="لكل سوق لغته ولهجته ومصطلحاته قبل التوليد، ومعجم محلي يحكم الكلمات."
    actions={<>
      <Badge tone="info">{arabicDigits(store.markets.length)} أسواق</Badge>
      <Link className="button button-outline" to="/writing-profiles">أنماط الكتابة <ArrowDownLeft size={16} /></Link>
    </>}
  />

  if (state === 'loading') return <div className="brand-page">{head}<Skeletons rows={4} /></div>
  if (state === 'error') return <div className="brand-page">{head}<ErrorState onRetry={retry} /></div>
  if (state === 'forbidden') return <div className="brand-page">{head}<ForbiddenState /></div>
  if (state === 'empty') return <div className="brand-page">{head}
    <EmptyState title="مفيش أسواق مضافة" text="أضف سوقًا واحدًا على الأقل، وحدّد لغته ولهجته، وابدأ معجم مصطلحاته. التوليد بعد كده بيمشي على لهجة السوق." action={<button className="button button-primary" onClick={retry}>أضف سوقًا <Plus size={16} /></button>} icon={<Globe2 size={20} />} />
  </div>

  return <div className="brand-page">
    {head}
    <Toast message={store.notice} />
    <div className="bi-market-grid">
      {store.markets.map(m => <button key={m.id} className={`panel bi-market-card ${m.id === market?.id ? 'active' : ''}`} onClick={() => setSelectedId(m.id)}>
        <div className="bi-market-top">
          <span className="bi-market-flag"><Globe2 size={17} /></span>
          <div><strong>{m.name}</strong><small>{m.code} · {m.language}</small></div>
          <Badge tone={statusTone[m.status]}>{statusLabel[m.status]}</Badge>
        </div>
        <div className="bi-market-meta"><Languages size={13} /> اللهجة: {m.dialect} · {arabicDigits(m.glossary.length)} مصطلحات</div>
        <Progress value={m.coverage} tone={m.status === 'complete' ? 'green' : m.status === 'partial' ? 'amber' : 'blue'} />
        <span className="bi-market-coverage">تغطية {arabicDigits(m.coverage)}٪</span>
      </button>)}
    </div>

    {market && <div className="bi-layout bi-market-detail">
      <section className="panel bi-main">
        <div className="bi-subhead"><h3>إعداد سوق {market.name}</h3><Badge tone={statusTone[market.status]}>{statusLabel[market.status]}</Badge></div>
        <div className="form-grid">
          <label className="field"><span>اللغة</span>
            <select value={market.language} onChange={e => store.updateMarket(market.id, { language: e.target.value })}>
              {['العربية', 'الإنجليزية', 'الفرنسية'].map(l => <option key={l}>{l}</option>)}
            </select>
          </label>
          <label className="field"><span>اللهجة</span>
            <select value={market.dialect} onChange={e => store.updateMarket(market.id, { dialect: e.target.value })}>
              {['الخليجية', 'المصرية', 'الشامية', 'المغاربية', 'العربية الفصحى'].map(d => <option key={d}>{d}</option>)}
            </select>
          </label>
        </div>

        <div className="bi-subhead bi-subhead-spaced"><h3>معجم المصطلحات المحلي</h3><span>يُطبّق قبل التوليد وبعده</span></div>
        <div className="responsive-table">
          <table>
            <thead><tr><th>المصطلح</th><th>المقابل المحلي</th><th>ملاحظة</th><th /></tr></thead>
            <tbody>
              {market.glossary.map(t => <tr key={t.id}>
                <td>{t.term}</td>
                <td><strong className="bi-glossary-local">{t.local}</strong></td>
                <td className="bi-cell-wrap">{t.note}</td>
                <td><button className="icon-button" aria-label={`حذف ${t.term}`} onClick={() => store.removeTerm(market.id, t.id)}><Trash2 size={15} /></button></td>
              </tr>)}
              <tr className="bi-add-row">
                <td><input value={term.term} onChange={e => setTerm({ ...term, term: e.target.value })} placeholder="مصطلح" /></td>
                <td><input value={term.local} onChange={e => setTerm({ ...term, local: e.target.value })} placeholder="المقابل المحلي" /></td>
                <td><input value={term.note} onChange={e => setTerm({ ...term, note: e.target.value })} placeholder="ملاحظة الاستخدام" /></td>
                <td><button className="button button-primary button-small" disabled={!term.term.trim() || !term.local.trim()} onClick={() => { store.addTerm(market.id, term); setTerm({ term: '', local: '', note: '' }) }}>إضافة</button></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="bi-step-actions"><span className="muted-note">التغييرات هنا تُحدّث تغطية السوق مباشرة.</span><button className="button button-primary" onClick={() => store.notify(`تم حفظ إعدادات سوق ${market.name}.`)}><Save size={15} /> حفظ إعدادات السوق</button></div>
      </section>

      <aside className="bi-aside">
        <section className="panel bi-side-card">
          <h3>تغطية الأسواق</h3>
          <div className="bi-coverage-list">
            {store.markets.map(m => <div key={m.id}>
              <div><span>{m.name}</span><strong>{arabicDigits(m.coverage)}٪</strong></div>
              <Progress value={m.coverage} tone={m.status === 'complete' ? 'green' : m.status === 'partial' ? 'amber' : 'blue'} />
            </div>)}
          </div>
        </section>
        <section className="panel bi-side-card">
          <h3>ماذا يعني هذا؟</h3>
          <p className="bi-side-text">السوق اللي تغطيته أقل من ٦٠٪ بيتولّد محتواه بالفصحى الافتراضية، لحد ما يكمّل معجمه. القيود الإقليمية في الـDNA بتتطبّق فوق إعداد السوق.</p>
          <Link className="text-button" to="/brand-intelligence">قيود المحتوى في ذكاء العلامة <ArrowDownLeft size={14} /></Link>
        </section>
      </aside>
    </div>}
  </div>
}
