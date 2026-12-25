import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, Check, Globe2, Layers, Sparkles, X } from 'lucide-react'
import { HERO, SPLASH_BADGE } from './splash-copy'
import { markets } from '../data/brand'
import { cadenceLabel, formatMarketPrice, identityOptions, masterFeatures, planTabs, plansByTab, pricingHead, services, sprint, type MarketId, type PlanTabId } from './pricing'
import { MARKET_SAMPLES } from './market-samples'
import { PublicFooter, PublicNav } from './public-chrome'
import '../styles/public.css'
import { PRODUCT } from '../data/product'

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

// Four steps, the last one being approval: it is the step that separates this
// from a text generator, so it gets its own line instead of hiding in step three.
const STEPS = [
  { t: 'هوية العلامة', d: 'من أنت، ولمن تكتب، وما لا يُقال باسمك' },
  { t: 'المعجم والنبرة', d: 'مفردات سوقك المعتمدة، وما يُمنع فيها' },
  { t: 'الكتابة', d: 'نوع المحتوى أولًا، ثم نمط الكتابة، ثم النص' },
  { t: 'المراجعة والاعتماد', d: 'لا يُنشر نص قبل اعتمادك، ويُحفظ مصدر كل تعديل' },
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

  // A link from an inner page arrives as /#how: scroll once the sections exist.
  const { hash } = useLocation()
  useEffect(() => {
    if (!hash) return
    const el = document.getElementById(hash.slice(1))
    if (el) el.scrollIntoView({ block: 'start' })
  }, [hash])

  useEffect(() => {
    document.title = `${PRODUCT.name}: منصة كتابة العلامة وصناعة المحتوى`
    return () => { document.title = DEFAULT_TITLE }
  }, [])

  return <div className="pub-page pub-home is-ready">
    <PublicNav intro={intro} />

    <main>
      {/* الهيرو عمودين: الكلام يمين، وسكرينات المنتج شمال */}
      <section className="pub-home-hero">
        <div className="pub-hero-copy">
          <span className="pub-home-tag"><i />{SPLASH_BADGE}</span>

          <h1 className="pub-home-head">
            <span className="pub-head-line">{HERO.line1}</span>
            <span className="pub-head-line is-blue">{HERO.line2}</span>
          </h1>

          <p className="pub-home-def">{HERO.def}</p>

          <div className="pub-hero-actions">
            <Link className="pub-btn pub-btn-primary pub-btn-lg" to="/auth?tab=signup">إنشاء حساب</Link>
            <a className="pub-btn pub-btn-outline pub-btn-lg" href="#how">كيف يعمل</a>
          </div>

          <p className="pub-hero-trust">منصة {PRODUCT.name} تعرف علامتك قبل أن تكتب</p>
        </div>

        {/* صور المنتج نفسه: سكرينات من الشاشات الحقيقية، مش موك أب */}
        <div className="pub-shots" aria-label="من داخل المنصة">
          <figure className="pub-shot is-back-top">
            <figcaption>هوية العلامة</figcaption>
            <img src={`${import.meta.env.BASE_URL}shots/home.png`} alt="كارت هوية العلامة داخل مساحة العمل" loading="lazy" />
          </figure>
          <figure className="pub-shot is-main">
            <figcaption>الاستوديو</figcaption>
            <img src={`${import.meta.env.BASE_URL}shots/studio.png`} alt="شاشة إنشاء المحتوى بعمودين" loading="lazy" />
          </figure>
          <figure className="pub-shot is-back-bottom">
            <figcaption>المراجعة والاعتماد</figcaption>
            <img src={`${import.meta.env.BASE_URL}shots/review.png`} alt="قائمة القطع بانتظار المراجعة والاعتماد" loading="lazy" />
          </figure>
        </div>
      </section>

      <div className="pub-trust-strip">
        <ul className="pub-wrap">
          <li><Check size={12} strokeWidth={3} /> علامتك ومعجم سوقك في مساحة واحدة</li>
          <li><Check size={12} strokeWidth={3} /> مساحة عملك محفوظة في متصفحك وتفتحها من أي جهاز</li>
          <li><Check size={12} strokeWidth={3} /> لا يُنشر نص قبل اعتمادك</li>
        </ul>
      </div>

      <div className="pub-wrap">
        <section className="pub-section pub-home-how" id="how">
          <div className="pub-section-head">
            <span className="pub-eyebrow"><Sparkles size={13} /> كيف يعمل</span>
            <h2>من الفكرة إلى النشر في أربع خطوات</h2>
            <p>لا تبدأ من صندوق فارغ: كل نص يخرج من هوية علامتك ومعجم سوقك</p>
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
            <p>لا نكتب نصًا ثم نصلحه، بل نكتب من قواعد علامتك</p>
          </div>

          <div className="pub-identity">
            <div className="pub-identity-cells">
              <div><b>المعجم</b><span>{homeExample.local} لا {homeExample.term}</span></div>
              <div><b>النبرة</b><span>{tone}</span></div>
              <div><b>القواعد</b><span>لا مبالغة، ولا رقم بلا مصدر</span></div>
            </div>
            <div className="pub-identity-bar">
              <span>قاعدة واحدة تُغيّر كل نص</span>
              <p>{toneRule.text.replace(/\.\s*$/, '')}، ويظهر مصدر كل تغيير</p>
            </div>
            <div className="pub-identity-bar">
              <span>السوق جزء من الهوية</span>
              <p>السوق الذي تخاطبه علامتك يُبنى مع الهوية، لا يُضاف بعد الكتابة</p>
            </div>
            <div className="pub-identity-bar">
              <span>كل نص يحمل أصله</span>
              <p>أي قاعدة، وأي نمط، وأي سوق أنتج النص، قبل أن يصل إلى قارئ</p>
            </div>
          </div>
        </section>

        <section className="pub-section" id="markets">
          <div className="pub-section-head">
            <span className="pub-eyebrow"><Globe2 size={13} /> الأسواق</span>
            <h2>لكل سوق معجمه ونبرته</h2>
            <p>اختر السوق، واقرأ معجمه ونبرته وما يُمنع فيه</p>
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
          <p>أضف علامتك، وابنِ معجمها، واكتب أول نص. حساب واحد باسم علامتك، فتُحفظ مساحة العمل على سيرفر {PRODUCT.name} وتفتحها من أي جهاز. وإن استخدمت التوليد، يُرسل ما تكتبه في الطلب إلى خدمة الذكاء الاصطناعي وحدها، ولا يُنشر نص قبل اعتمادك.</p>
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
