import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, Check, Globe2, Layers, Sparkles, X } from 'lucide-react'
import { BrandMark } from '../components/BrandMark'
import { SPLASH_BADGE, SPLASH_DEF_EMPHASIS, SPLASH_DEF_LEAD, SPLASH_DEF_TAIL, SPLASH_HERO } from './splash-copy'
import { markets } from '../data/brand'
import { cadenceLabel, formatMarketPrice, identityOptions, masterFeatures, planTabs, plansByTab, pricingHead, services, sprint, type MarketId, type PlanTabId } from './pricing'
import { MARKET_SAMPLES } from './market-samples'
import { PublicFooter, PublicNav } from './public-chrome'
import '../styles/public.css'

const DEFAULT_TITLE = 'منصة إدارة العلامة والمحتوى'

// The Egypt / outside-Egypt control. One piece of state drives all three
// blocks, so the same two buttons appear above the packages, above the
// identity block and above the services, and all three move together.
const PRICE_TABS = ['داخل مصر', 'خارج مصر'] as const

function PriceSwitch({ active, onPick, label, small }: {
  active: number
  onPick: (i: number) => void
  label: string
  small?: boolean
}) {
  return <div className={small ? 'pub-market-switch is-inline' : 'pub-market-switch'} role="group" aria-label={label}>
    {PRICE_TABS.map((tab, i) => <button
      key={tab}
      type="button"
      aria-pressed={active === i}
      className={active === i ? 'pub-market-tab is-active' : 'pub-market-tab'}
      onClick={() => onPick(i)}
    >{tab}</button>)}
  </div>
}

// The nav mark introduces itself once per page load: returning to the home page
// inside the same session finds it already settled.
let brandIntroPlayed = false
const L1 = [SPLASH_HERO.before, SPLASH_HERO.highlight] as const
const L2 = SPLASH_HERO.after
const SPEED = 34

// Four steps, the last one being approval: it is the step that separates this
// from a text generator, so it gets its own line instead of hiding in step three.
const STEPS = [
  { t: 'نبني ملف العلامة', d: 'من أنت، ولمن تكتب، وما لا يُقال باسمك.' },
  { t: 'نبني المعجم والنبرة', d: 'مفردات السوق المعتمدة، وما يُمنع فيها.' },
  { t: 'نكتب بطريقة السوق', d: 'نوع المحتوى أولًا، ثم نمط الكتابة، ثم النص.' },
  { t: 'نراجع ونعتمد', d: 'لا يُنشر نص قبل اعتمادك، ويُحفظ مصدر كل تعديل.' },
]

// One market in depth, read from the app's own data. The rest of the markets
// are named in one muted line: no dialect grid, no breadth we do not have.
// The marketing page carries its own example copy: it never reads the
// workspace's markets or glossary, which start empty.
const homeExample = { local: 'دليفري', term: 'توصيل' }
// The four markets the page speaks for. Name and code only: the lexicon and the
// tone are what differ per market, and the sample lines for each are the
// author's to write, so none are invented here.
const PUB_MARKETS = [
  { name: 'مصري', code: 'ar-EG' },
  { name: 'سعودي', code: 'ar-SA' },
  { name: 'إماراتي', code: 'ar-AE' },
  { name: 'كويتي', code: 'ar-KW' },
]
// The marketing page's own example rule: never the workspace's data.
const toneRule = { text: 'لا نخاطب القارئ بـ«عزيزي العميل»' }
// The marketing page describes the product, not the workspace: this line is its
// own example copy, so it never reads the person's patterns.
const tone = 'رصين وواضح'

// The root page. One page, one job: say what this is, then open the app.
export function Home() {
  const [marketTab, setMarketTab] = useState(0)
  // Pricing has its own two-way switch (inside Egypt / outside Egypt), separate
  // from the markets selector, which drives the dialect samples only. The
  // numbers live in pricing.ts, keyed by market.
  const [priceTab, setPriceTab] = useState(0)
  const [planTab, setPlanTab] = useState<PlanTabId>('platform')
  const priceMarket: MarketId = priceTab === 0 ? 'eg' : 'gulf'
  const [intro] = useState(() => { if (brandIntroPlayed) return false; brandIntroPlayed = true; return true })
  const [n, setN] = useState<[number, number, number]>([0, 0, 0])
  const [lit, setLit] = useState(false)
  const [ready, setReady] = useState(false)
  const timers = useRef<number[]>([])
  const done = useRef(false)

  // A link from an inner page arrives as /#how: scroll once the sections exist.
  const { hash } = useLocation()
  useEffect(() => {
    if (!hash) return
    const el = document.getElementById(hash.slice(1))
    if (el) el.scrollIntoView({ block: 'start' })
  }, [hash])

  useEffect(() => {
    document.title = 'سياق: منصة كتابة العلامة وصناعة المحتوى'
    return () => { document.title = DEFAULT_TITLE }
  }, [])

  useEffect(() => {
    const clear = () => { timers.current.forEach(clearTimeout); timers.current = [] }
    const finish = () => {
      if (done.current) return
      done.current = true
      clear()
      setN([L1[0].length, L1[1].length, L2.length])
      setLit(true)
      setReady(true)
    }
    const at = (ms: number, fn: () => void) => { timers.current.push(window.setTimeout(fn, ms)) }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { finish() }
    else {
      // Guard: the font-ready promise and the 1200ms fallback both call start().
      // Without this the fallback fires after typing has begun and restarts the
      // sequence from zero, which emptied line two mid-playback.
      let started = false
      const start = () => {
        if (started || done.current) return
        started = true
        setReady(true)
        let t = 320
        const type = (i: number, text: string, then: () => void) => {
          for (let k = 1; k <= text.length; k++) {
            at(t + k * SPEED, () => setN(prev => { const c = [...prev] as [number, number, number]; c[i] = k; return c }))
          }
          t += text.length * SPEED
          at(t, then)
        }
        type(0, L1[0], () => type(1, L1[1], () => {
          at(40, () => setLit(true))
          type(2, L2, () => { at(300, () => { done.current = true }) })
        }))
      }
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(start)
        at(1200, start)
      } else start()
    }

    const onTap = () => finish()
    window.addEventListener('pointerdown', onTap, { passive: true })
    return () => { clear(); window.removeEventListener('pointerdown', onTap) }
  }, [])

  // The caret only exists once its own line has characters.
  const caret = (i: number) => {
    if (i === 0) return n[0] > 0 && n[0] < L1[0].length ? ' is-caret' : ''
    if (i === 1) return n[0] === L1[0].length && n[1] > 0 && n[1] < L1[1].length ? ' is-caret' : ''
    return n[1] === L1[1].length && n[2] > 0 && n[2] < L2.length ? ' is-caret' : ''
  }

  return <div className={`pub-page pub-home ${ready ? 'is-ready' : ''}`}>
    <PublicNav intro={intro} />

    <main>
      <section className="pub-home-hero">
        <span className="pub-hero-lockup" role="img" aria-label="سياق">
          <BrandMark className="pub-hero-frame" width="100%" height="100%" stroke=".055em" arm=".34em" />
          <span className="pub-hero-word">سياق</span>
        </span>

        <span className="pub-home-tag"><i />{SPLASH_BADGE}</span>

        <h1 className="pub-home-line" aria-label={`${L1[0]}${L1[1]} ${L2}`}>
          <span className="pub-ln" aria-hidden="true">
            <span className="pub-ghost">{L1[0]}{L1[1]}</span>
            <span className="pub-typed">
              <span className={caret(0)}>{L1[0].slice(0, n[0])}</span>
              <span className={`pub-ph ${lit ? 'is-lit' : ''}`}>
                <span className="pub-hl" />
                <span className={`pub-ph-t${caret(1)}`}>{L1[1].slice(0, n[1])}</span>
              </span>
            </span>
          </span>
          <span className="pub-ln" aria-hidden="true">
            <span className="pub-ghost">{L2}<i className="pub-wink-gap" /></span>
            <span className="pub-typed"><span className={caret(2)}>{L2.slice(0, n[2])}</span><span className={n[2] === L2.length ? 'pub-wink is-on' : 'pub-wink'}>
              <svg viewBox="4.6 6.8 15.4 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="7.4" cy="9.6" r="1.5" fill="currentColor" stroke="none" />
                <path d="M14.6 8.1 19 9.9 14.6 11.7" />
                <path d="M7.2 14.9c2.8 3.5 6.8 3.5 9.6 0" />
              </svg>
            </span></span>
          </span>
        </h1>

        <p className="pub-home-def">{SPLASH_DEF_LEAD}<span className="pub-def-em">{SPLASH_DEF_EMPHASIS}</span>{SPLASH_DEF_TAIL}</p>

        <div className="pub-hero-actions">
          <Link className="pub-btn pub-btn-primary pub-btn-lg" to="/auth?tab=signup">إنشاء حساب</Link>
          <a className="pub-btn pub-btn-outline pub-btn-lg" href="#how">كيف يعمل</a>
        </div>
      </section>

      <div className="pub-trust-strip">
        <ul className="pub-wrap">
          <li><Check size={12} strokeWidth={3} /> علامتك ومعجمها في مساحة واحدة</li>
          <li><Check size={12} strokeWidth={3} /> مساحة العمل محلية في متصفحك</li>
          <li><Check size={12} strokeWidth={3} /> لا يُنشر نص قبل اعتمادك</li>
        </ul>
      </div>

      <div className="pub-wrap">
        <section className="pub-section pub-home-how" id="how">
          <div className="pub-section-head">
            <span className="pub-eyebrow"><Sparkles size={13} /> كيف يعمل</span>
            <h2>من علامتك إلى نص معتمد، في أربع خطوات</h2>
            <p>لا من صندوق فارغ: كل نص يخرج من ملف علامتك ومعجم سوقك.</p>
          </div>
          <ol className="pub-how-steps">
            {STEPS.map((s, i) => <li key={s.t}>
              <b>{['١', '٢', '٣', '٤'][i]}</b>
              <div><strong>{s.t}</strong><span>{s.d}</span></div>
            </li>)}
          </ol>
        </section>

        <section className="pub-section" id="identity">
          <div className="pub-section-head">
            <span className="pub-eyebrow"><Layers size={13} /> هوية العلامة</span>
            <h2>تُبنى مرة، وتُطبَّق على كل نص</h2>
            <p>لا نكتب نصًا ثم نصلحه، بل نكتب من قواعد العلامة.</p>
          </div>

          <div className="pub-identity">
            <div className="pub-identity-cells">
              <div><b>المعجم</b><span>{homeExample.local} لا {homeExample.term}</span></div>
              <div><b>النبرة</b><span>{tone}</span></div>
              <div><b>القواعد</b><span>لا مبالغة ولا أرقام بلا مصدر</span></div>
            </div>
            <div className="pub-identity-bar">
              <span>قاعدة واحدة تُغيّر كل نص</span>
              <p>{toneRule.text.replace(/\.\s*$/, '')}، ويظهر مصدر كل تغيير.</p>
            </div>
            <div className="pub-identity-bar">
              <span>السوق جزء من الهوية</span>
              <p>السوق الذي تخاطبه علامتك يُبنى مع الهوية، لا يُضاف بعد الكتابة.</p>
            </div>
            <div className="pub-identity-bar">
              <span>كل نص يحمل أصله</span>
              <p>أي قاعدة، وأي نمط، وأي سوق أنتج النص، قبل أن يصل إلى قارئ.</p>
            </div>
          </div>
        </section>

        <section className="pub-section" id="markets">
          <div className="pub-section-head">
            <span className="pub-eyebrow"><Globe2 size={13} /> الأسواق</span>
            <h2>لكل سوق معجمه ونبرته</h2>
            <p>اختر السوق الذي تستهدفها.</p>
          </div>

          <div className="pub-market-switch" role="tablist" aria-label="الأسواق">
            {MARKET_SAMPLES.map((m, i) => <button
              key={m.id}
              role="tab"
              id={`market-tab-${m.id}`}
              aria-selected={marketTab === i}
              aria-controls="market-panel"
              tabIndex={marketTab === i ? 0 : -1}
              className={marketTab === i ? 'pub-market-tab is-active' : 'pub-market-tab'}
              onClick={() => setMarketTab(i)}
              onKeyDown={e => {
                const last = MARKET_SAMPLES.length - 1
                let next = marketTab
                if (e.key === 'ArrowLeft') next = marketTab === last ? 0 : marketTab + 1
                else if (e.key === 'ArrowRight') next = marketTab === 0 ? last : marketTab - 1
                else if (e.key === 'Home') next = 0
                else if (e.key === 'End') next = last
                else return
                e.preventDefault()
                setMarketTab(next)
                document.getElementById(`market-tab-${MARKET_SAMPLES[next].id}`)?.focus()
              }}
            >{m.name}</button>)}
          </div>

          {MARKET_SAMPLES.map((m, i) => marketTab === i && <div
            key={m.id}
            className="pub-market-panel"
            id="market-panel"
            role="tabpanel"
            aria-labelledby={`market-tab-${m.id}`}
            tabIndex={0}
          >
            <div className="pub-market-head">
              <strong>{m.name}</strong>
              {m.code && <span>{m.code}</span>}
              <span className="pub-sample-tag">أمثلة مبدئية</span>
            </div>
            {m.empty && <div className="pub-market-group">
              <span>الحالة</span>
              <p className="pub-market-empty">لم يُملأ بعد: يُضاف معجمه ونبرته وما يُمنع فيه.</p>
            </div>}
            {!m.empty && <div className="pub-market-group">
              <span>المعجم</span>
              <dl className="pub-market-rows">
                {m.lexicon.map(x => <div key={x.term}>
                  {x.kind === 'prefer'
                    ? <><dt>{x.avoid}</dt><dd><b>{x.term}</b><span>{x.note}</span></dd></>
                    : <><dt>{x.term}</dt><dd><b>{x.local}</b><span>{x.note}</span></dd></>}
                </div>)}
              </dl>
            </div>}
            {!m.empty && <div className="pub-market-group">
              <span>النبرة</span>
              <ul className="pub-market-list">{m.tone.map(x => <li key={x}>{x}</li>)}</ul>
            </div>}
            {!m.empty && <div className="pub-market-group">
              <span>ما يُمنع</span>
              <ul className="pub-market-list">{m.banned.map(x => <li key={x}>«{x}»</li>)}</ul>
            </div>}
          </div>)}
          <p className="pub-market-note">الجدول كله أمثلة مبدئية، تُستبدل بسطور السوق المعتمدة.</p>
        </section>

        <section className="pub-section pub-prov" id="provenance">
          <div className="pub-section-head">
            <span className="pub-eyebrow"><Sparkles size={13} /> الأصل</span>
            <h2>قاعدة واحدة، ونصّ جديد</h2>
          </div>
          <div className="pub-prov-card">
            <div className="pub-prov-line is-before">
              <span className="pub-prov-tag">قبل</span>
              <p><del>عزيزي العميل،</del> النسخة الجديدة أسهل في الاستخدام.</p>
            </div>
            <div className="pub-prov-line is-after">
              <span className="pub-prov-tag">بعد</span>
              <p>النسخة الجديدة أسهل في الاستخدام.</p>
            </div>
            <div className="pub-prov-chips">
              <span>القاعدة: {toneRule.text}</span>
              <span>المصدر: معجم العلامة</span>
              <span>السوق: مصري</span>
            </div>
          </div>
        </section>

        <section className="pub-section" id="pricing">
          <div className="pub-section-head">
            <span className="pub-eyebrow"><Sparkles size={13} /> الأسعار</span>
            <h2>{pricingHead.headline}</h2>
            <p>{pricingHead.sub}</p>
          </div>

          <div className="pub-plan-controls">
            <div className="pub-plan-tabs" role="tablist" aria-label="الباقات">
              {planTabs.map(t => <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={planTab === t.id}
                className={planTab === t.id ? 'pub-plan-tab is-active' : 'pub-plan-tab'}
                onClick={() => setPlanTab(t.id)}
              >{t.label}</button>)}
            </div>
            <PriceSwitch active={priceTab} onPick={setPriceTab} label="عملة الأسعار" small />
          </div>

          <div className="pub-sprint">
            <div className="pub-sprint-copy">
              <strong>{sprint.title}</strong>
              <p>{sprint.line}</p>
            </div>
            <div className="pub-sprint-price">
              <b>{formatMarketPrice(sprint.prices[priceMarket], priceMarket)}</b>
              <small>{cadenceLabel[sprint.prices[priceMarket].cadence ?? 'once']}</small>
            </div>
          </div>

          <div className="pub-pricing">
            {plansByTab[planTab].map(p => <div className={`pub-price-card${p.recommended ? ' is-pick' : ''}`} key={p.id}>
              <span className={`pub-price-badge${p.recommended ? '' : ' is-empty'}`} aria-hidden={!p.recommended}>{p.recommended ? '★ ' + (planTab === 'platform' ? 'الأكثر طلبًا' : 'الموصى بها') : '\u00a0'}</span>
              <div className="pub-price-head"><strong>{p.label}</strong>{p.tag && <span>{p.tag}</span>}</div>
              <div className="pub-price-amount"><b>{formatMarketPrice(p.prices[priceMarket], priceMarket)}</b><small>{cadenceLabel[p.prices[priceMarket].cadence ?? 'monthly']}</small></div>
              {p.blurb && <p className="pub-price-blurb">{p.blurb}</p>}
              <ul className="pub-price-list">
                {masterFeatures.map(f => {
                  const value = p.features[f.id]
                  const off = value === false
                  return <li key={f.id} className={off ? 'is-off' : undefined}>
                    <span className="pub-feat-mark">
                      {typeof value === 'number' || typeof value === 'string'
                        ? <b className={typeof value === 'string' ? 'is-text' : undefined}>{value}</b>
                        : off ? <X size={12} strokeWidth={3} aria-hidden /> : <Check size={12} strokeWidth={3} aria-hidden />}
                    </span>
                    <span className="pub-feat-label">{f.label}</span>
                  </li>
                })}
              </ul>
              {p.cta && <Link className="pub-price-cta" to={`/auth?tab=signup&plan=${p.id}`}>{p.cta}</Link>}
            </div>)}
          </div>

          <h3 className="pub-subhead">بناء هوية العلامة</h3>
          <PriceSwitch active={priceTab} onPick={setPriceTab} label="عملة أسعار الهوية" small />
          <div className="pub-identity">
            {identityOptions.map(o => <div className="pub-identity-opt" key={o.id}>
              <strong>{o.title}</strong>
              <span className="pub-identity-price">{formatMarketPrice(o.prices[priceMarket], priceMarket)}</span>
              <p>{o.note}</p>
            </div>)}
          </div>

          <h3 className="pub-subhead">خدمات منفصلة</h3>
          <PriceSwitch active={priceTab} onPick={setPriceTab} label="عملة أسعار الخدمات" small />
          <div className="pub-services">
            {services.map(row => {
              const price = row.prices[priceMarket]
              const amount = `${formatMarketPrice(price, priceMarket)}${price.cadence ? ` ${cadenceLabel[price.cadence]}` : ''}${row.note ? ` ${row.note}` : ''}`
              return <div className="pub-service" key={row.id}>
                <span className="pub-service-label">{row.label}{row.detail && <span className="pub-service-detail">{row.detail}</span>}</span>
                <span className="pub-service-price">{amount}</span>
              </div>
            })}
          </div>
        </section>

        <section className="pub-closing">
          <h2>افتح مساحة عمل لعلامتك</h2>
          <p>أضف علامتك، وابنِ معجمها، واكتب أول نص. حساب واحد باسم علامتك، فتُحفظ مساحة العمل على سيرفر سياق وتفتحها من أي جهاز. وإن استخدمت التوليد، يُرسل ما تكتبه في الطلب إلى خدمة الذكاء الاصطناعي وحدها؛ ولا يُنشر نص قبل اعتمادك.</p>
          <div className="pub-hero-actions">
            <Link className="pub-btn pub-btn-primary pub-btn-lg" to="/auth?tab=signup">إنشاء حساب <ArrowLeft size={16} /></Link>
            <a className="pub-btn pub-btn-outline pub-btn-lg" href="#identity">كيف تُبنى هوية العلامة</a>
          </div>
        </section>
      </div>
    </main>

    <PublicFooter />
  </div>
}
