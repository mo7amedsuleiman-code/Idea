import { t as tr, t, tf, num , tn } from '../../i18n'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownLeft, Download, Globe2, Languages, Plus, Save, Trash2, Upload } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { arabicDigits, dialectName, marketDialectCode, marketWithDialect, PROFILE_DIALECTS, PROFILE_LANGUAGES, type ProfileLanguage } from '../../data/brand'
import { useBrandData } from './store'
import { EmptyState, ErrorState, ForbiddenState, Progress, ScreenHead, Skeletons, Toast, useScreenState } from './parts'
import { glossaryTemplateCsv, readGlossaryFile, type GlossaryRow } from './glossary-import'
import { PRODUCT } from '../../data/product'

const statusLabel = { complete: 'تغطية كاملة', partial: 'تغطية جزئية', missing: 'ناقصة' } as const
const statusText = (key: keyof typeof statusLabel) => tr(statusLabel[key])
// Egypt first: the workspace's own market leads the cards.
const MARKET_ORDER = ['eg', 'sa', 'ae', 'jo']
const statusTone = { complete: 'success', partial: 'warning', missing: 'danger' } as const

// A term still waiting for a native reviewer: it reaches the engine as a
// dialect signal, but it is never swapped into the text automatically.
const seedCount = (glossary: { note: string }[]) => glossary.filter(t => t.note.startsWith('بذرة غير مراجعة')).length

export function Markets() {
  const store = useBrandData()
  const { state, retry } = useScreenState()
  // مفيش سوق مفتوح لوحده: الصفحة بتفتح على القايمة، والمستخدم هو اللي يختار.
  const [selectedId, setSelectedId] = useState('')
  const [term, setTerm] = useState({ term: '', local: '', note: '' })
  const [manualOpen, setManualOpen] = useState(false)
  const [read, setRead] = useState<{ rows: GlossaryRow[]; skipped: number; source: string } | null>(null)
  const [importError, setImportError] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const rawMarket = store.markets.find(m => m.id === selectedId)
  const market = rawMarket ? marketWithDialect(rawMarket) : undefined

  const head = <ScreenHead
    eyebrow={tr('إدارة العلامة')}
    title={tr('الأسواق واللهجات واللغات')}
    subtitle={tr('اضبط لغة كل سوق ولهجته ومعجمه المحلي لضمان دقة المصطلحات قبل وبعد التوليد.')}
    actions={<>
      <Badge tone="info">{tn(store.markets.length, 'سوق واحد', '{n} أسواق')}</Badge>
      {store.workspaceMarketId && <Badge tone="success">{tf('سوق المساحة: {m}', { m: tr(store.markets.find(m => m.id === store.workspaceMarketId)?.name ?? '—') })}</Badge>}
      <Link className="button button-outline" to="/writing-profiles">{tr('أنماط الكتابة')}<ArrowDownLeft size={16} /></Link>
    </>}
  />

  if (state === 'loading') return <div className="brand-page">{head}<Skeletons rows={4} /></div>
  if (state === 'error') return <div className="brand-page">{head}<ErrorState onRetry={retry} /></div>
  if (state === 'forbidden') return <div className="brand-page">{head}<ForbiddenState /></div>
  if (state === 'empty') return <div className="brand-page">{head}
    <EmptyState title={tr('مفيش أسواق مضافة')} text="أضف سوقًا واحدًا على الأقل، وحدّد لغته ولهجته، وابدأ معجم مصطلحاته. التوليد بعد كده بيمشي على لهجة السوق." action={<button className="button button-primary" onClick={retry}>{tr('أضف سوقًا')}<Plus size={16} /></button>} icon={<Globe2 size={20} />} />
  </div>

  return <div className="brand-page">
    {head}
    <Toast message={store.notice} />
    <div className="bi-market-grid">
      {store.markets.map(raw => marketWithDialect(raw)).sort((a, b) => MARKET_ORDER.indexOf(a.id) - MARKET_ORDER.indexOf(b.id)).map(m => <button key={m.id} className={`panel bi-market-card ${m.id === market?.id ? 'active' : ''}`} onClick={() => setSelectedId(m.id)}>
        <div className="bi-market-top">
          <span className="bi-market-flag"><Globe2 size={17} /></span>
          <div><strong>{tr(m.name)}</strong><small>{m.code} · {tr(PROFILE_LANGUAGES.find(l => l.id === m.language)?.label ?? '')}</small></div>
          {m.id === store.workspaceMarketId
            ? <Badge tone="success">{tr('سوق المساحة')}</Badge>
            : <Badge tone={statusTone[m.status]}>{statusText(m.status)}</Badge>}
        </div>
        <div className="bi-market-meta"><Languages size={13} /> {tf('اللهجة: {d} · {n} مصطلحات', { d: dialectName(m.dialect), n: num(m.glossary.length) })}{seedCount(m.glossary) ? ` (${tn(seedCount(m.glossary), 'بذرة واحدة غير مراجعة', '{n} بذور غير مراجعة')})` : ''}</div>
        <Progress value={m.coverage} tone={m.status === 'complete' ? 'green' : m.status === 'partial' ? 'amber' : 'blue'} />
        <span className="bi-market-coverage">{tf('تغطية {n}٪', { n: num(m.coverage) })}</span>
      </button>)}
    </div>

    {!market && <p className="bi-note">{tr('اختار سوقًا من فوق عشان تعدّل لغته ولهجته ومعجمه. مفيش سوق مفتوح لوحده.')}</p>}

    {market && <div className="bi-layout bi-market-detail">
      <section className="panel bi-main">
        <div className="bi-subhead"><h3>{tf('إعداد سوق {m}', { m: tr(market.name) })}</h3><Badge tone={statusTone[market.status]}>{statusLabel[market.status]}</Badge></div>
        {store.workspaceMarketId === market.id
          ? <p className="bi-note">ده سوق المساحة: استوديو المحتوى بيفتح على «{market.name}»، ونمط الكتابة الافتراضي بيتبع لهجته ({dialectName(marketDialectCode(market))}).</p>
          : <div className="bi-market-choice">
              <button className="button button-primary button-small" onClick={() => { store.setWorkspaceMarket(market.id); store.saveNow(`سوق المساحة ${market.name}`) }}>اجعل «{market.name}» سوق المساحة</button>
              <span className="muted-note">الاستوديو هيفتح على السوق ده، ونمط الكتابة الافتراضي هيتبع لهجته ({dialectName(marketDialectCode(market))}) — من غير ما تختاره في كل توليد.</span>
            </div>}
        <div className="form-grid">
          <label className="field"><span>{tr('اللغة')}</span>
            <select value={market.language} onChange={e => {
              const language = e.target.value as ProfileLanguage
              store.updateMarket(market.id, { language, dialect: PROFILE_DIALECTS[language][0].id })
            }}>
              {PROFILE_LANGUAGES.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </label>
          <label className="field"><span>{tr('اللهجة')}</span>
            <select value={market.dialect} onChange={e => store.updateMarket(market.id, { dialect: e.target.value })}>
              {PROFILE_DIALECTS[market.language].map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
            </select>
          </label>
        </div>

        <div className="bi-subhead bi-subhead-spaced"><h3>{tr('معجم المصطلحات المحلي')}</h3><span>{tr('· المعتمد يُطبَّق في النص، والبذرة تتبعت للمحرك كإشارة لهجة')}</span></div>
        <p className="bi-note">بنك لهجة السوق من بنك «{PRODUCT.name}» المشترك — <strong>{tr('مولّد وراجعه محمد')}</strong>، ومش بنك مكتوب بإيد مراجع من السوق. المحرك بياخد منه حتى ٤٨ مصطلح لكل نص حسب الفكرة، ومعاهم ٣–٥ أمثلة من نوع المحتوى{market.id === 'jo' ? '؛ وبنك الأردن هو البنك الشامي' : ''}.</p>

        <div className="bi-import">
          <div className="bi-import-actions">
            <button className="button button-primary" disabled={busy} onClick={() => fileRef.current?.click()}>
              <Upload size={15} /> {busy ? 'بيقرأ الملف…' : 'رفع ملف مصطلحات'}
            </button>
            <button className="button button-outline" onClick={() => {
              const blob = new Blob([glossaryTemplateCsv()], { type: 'text/csv;charset=utf-8' })
              const url = URL.createObjectURL(blob)
              const link = document.createElement('a')
              link.href = url
              link.download = 'قالب-مصطلحات-السوق.csv'
              link.click()
              URL.revokeObjectURL(url)
            }}><Download size={15} />{tr('تنزيل القالب')}</button>
            <span className="muted-note">{tr('CSV أو XLSX أو DOCX · عمودان: «المصطلح» و«المقابل المحلي» (والملاحظة اختيارية).')}</span>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.xlsx,.xlsm,.docx,text/csv"
            hidden
            onChange={async event => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (!file) return
              setBusy(true); setImportError('')
              try {
                const result = await readGlossaryFile(file)
                if (!result.rows.length) {
                  setRead(null)
                  setImportError('الملف مافيهوش صفوف صالحة: لازم عمود «المصطلح» وعمود «المقابل المحلي» في كل صف.')
                } else setRead(result)
              } catch (error) {
                setRead(null)
                const code = error instanceof Error ? error.message : ''
                setImportError(code === 'format'
                  ? 'الصيغة مش مدعومة. ارفع CSV أو XLSX أو DOCX.'
                  : 'ما قدرناش نقرأ الملف. جرّب تصدّره CSV من نفس البرنامج وارفعه تاني.')
              } finally { setBusy(false) }
            }}
          />
          {importError && <div className="inline-warn">{importError}</div>}
          {read && <div className="bi-import-preview">
            <div className="bi-subhead">
              <h4>{tr('معاينة قبل الحفظ')}</h4>
              <span>{read.source} · {arabicDigits(read.rows.length)} صفًا صالحًا{read.skipped ? ` · ${arabicDigits(read.skipped)} صفًا اتشال لنقص عمود` : ''}</span>
            </div>
            <div className="responsive-table">
              <table>
                <thead><tr><th>{tr('المصطلح')}</th><th>{tr('المقابل المحلي')}</th><th>{tr('ملاحظة')}</th></tr></thead>
                <tbody>
                  {read.rows.slice(0, 8).map((row, i) => <tr key={i}>
                    <td>{row.term}</td>
                    <td><strong className="bi-glossary-local">{row.local}</strong></td>
                    <td className="bi-cell-wrap">{row.note || '—'}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>
            {read.rows.length > 8 && <span className="muted-note">وباقي {arabicDigits(read.rows.length - 8)} صفًا بتتحفظ معاهم.</span>}
            <div className="bi-step-actions">
              <button className="button button-outline" onClick={() => setRead(null)}>{tr('إلغاء')}</button>
              <button className="button button-primary" onClick={() => { store.addTerms(market.id, read.rows); setRead(null) }}>
                حفظ {arabicDigits(read.rows.length)} مصطلحًا
              </button>
            </div>
          </div>}
        </div>

        <div className="responsive-table">
          <table>
            <thead><tr><th>{tr('المصطلح')}</th><th>{tr('المقابل المحلي')}</th><th>{tr('ملاحظة')}</th><th /></tr></thead>
            <tbody>
              {market.glossary.map(t => <tr key={t.id}>
                <td>{t.term}</td>
                <td><strong className="bi-glossary-local">{t.local}</strong></td>
                <td className="bi-cell-wrap">{t.note}</td>
                <td><button className="icon-button" aria-label={`حذف ${t.term}`} onClick={() => store.removeTerm(market.id, t.id)}><Trash2 size={15} /></button></td>
              </tr>)}
            </tbody>
          </table>
        </div>

        <button className="text-button bi-manual-toggle" onClick={() => setManualOpen(open => !open)}>
          <Plus size={14} /> {manualOpen ? 'إخفاء الإدخال اليدوي' : 'إضافة مصطلح يدوياً'}
        </button>
        {manualOpen && <div className="form-grid bi-editor-grid">
          <label className="field"><span>{tr('المصطلح')}</span><input value={term.term} onChange={e => setTerm({ ...term, term: e.target.value })} placeholder={tr('مصطلح')} /></label>
          <label className="field"><span>{tr('المقابل المحلي')}</span><input value={term.local} onChange={e => setTerm({ ...term, local: e.target.value })} placeholder={tr('المقابل المحلي')} /></label>
          <label className="field"><span>{tr('ملاحظة')}</span><input value={term.note} onChange={e => setTerm({ ...term, note: e.target.value })} placeholder={tr('ملاحظة الاستخدام')} /></label>
          <div className="field"><span>&nbsp;</span>
            <button className="button button-outline" disabled={!term.term.trim() || !term.local.trim()} onClick={() => { store.addTerm(market.id, term); setTerm({ term: '', local: '', note: '' }) }}>{tr('إضافة مصطلح')}</button>
          </div>
        </div>}

        <div className="bi-step-actions"><span className="muted-note">{tr('التغييرات هنا تُحدّث تغطية السوق مباشرة، والزرار بيثبّتها في مساحة العمل.')}</span><button className="button button-primary" onClick={() => store.saveNow(`إعدادات سوق ${market.name}`)}><Save size={15} />{tr('حفظ إعدادات السوق')}</button></div>
      </section>

      <aside className="bi-aside">
        <section className="panel bi-side-card">
          <h3>{tr('تغطية الأسواق')}</h3>
          <div className="bi-coverage-list">
            {store.markets.map(m => <div key={m.id}>
              <div><span>{m.name}</span><strong>{arabicDigits(m.coverage)}٪</strong></div>
              <Progress value={m.coverage} tone={m.status === 'complete' ? 'green' : m.status === 'partial' ? 'amber' : 'blue'} />
            </div>)}
          </div>
        </section>
        <section className="panel bi-side-card">
          <h3>{tr('ماذا يعني هذا؟')}</h3>
          <p className="bi-side-text">{tr('التغطية بتحسب المصطلحات المعتمدة. البذرة غير المراجعة بتوصل للمحرك كإشارة لهجة، وما بتتبدّلش في النص لحد ما مراجع من نفس البلد يعتمدها. وقيود الهوية الإقليمية بتتطبّق فوق إعدادات السوق.')}</p>
          <Link className="text-button" to="/brand-intelligence">{tr('قيود المحتوى في هوية علامتك التجارية')}<ArrowDownLeft size={14} /></Link>
        </section>
      </aside>
    </div>}
  </div>
}
