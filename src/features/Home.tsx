import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check, Compass, Globe2, Layers, Menu, Sparkles, X } from 'lucide-react'
import { BrandMark } from '../components/BrandMark'
import { SPLASH_BADGE, SPLASH_DEF_EMPHASIS, SPLASH_DEF_LEAD, SPLASH_DEF_TAIL, SPLASH_HERO } from './splash-copy'
import { markets, toneRules, writingProfiles } from '../data/brand'
import { config, formatPrice, packages } from './pricing'
import { MARKET_SAMPLES } from './market-samples'
import '../styles/public.css'

const DEFAULT_TITLE = 'منصة إدارة العلامة والمحتوى'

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
const home = markets[0]
// The four markets the page speaks for. Name and code only: the lexicon and the
// tone are what differ per market, and the sample lines for each are the
// author's to write, so none are invented here.
const PUB_MARKETS = [
  { name: 'مصري', code: 'ar-EG' },
  { name: 'سعودي', code: 'ar-SA' },
  { name: 'إماراتي', code: 'ar-AE' },
  { name: 'كويتي', code: 'ar-KW' },
]
const toneRule = toneRules.find(r => r.kind === 'dont' && r.text.includes('عزيزي العميل')) ?? toneRules[3]
const tone = writingProfiles[0].name.split('—').pop()!.trim()

// The root page. One page, one job: say what this is, then open the app.
export function Home() {
  const [menu, setMenu] = useState(false)
  const [marketTab, setMarketTab] = useState(0)
  const [intro] = useState(() => { if (brandIntroPlayed) return false; brandIntroPlayed = true; return true })
  const [n, setN] = useState<[number, number, number]>([0, 0, 0])
  const [lit, setLit] = useState(false)
  const [ready, setReady] = useState(false)
  const timers = useRef<number[]>([])
  const done = useRef(false)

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

  const closeMenu = () => setMenu(false)

  return <div className={`pub-page pub-home ${ready ? 'is-ready' : ''}`}>
    <header className="pub-nav">
      <div className="pub-wrap pub-nav-inner">
        <Link className={intro ? 'pub-brand is-intro' : 'pub-brand'} to="/" aria-label="سياق">
          <span className="pub-brand-slot" aria-hidden="true" />
          <span className="pub-brand-copy"><strong>سياق</strong></span>
          <span className="pub-brand-frame"><BrandMark width="100%" height="100%" stroke={2.4} arm={8} /></span>
        </Link>
        <nav className="pub-nav-links">
          <a href="#how">كيف يعمل</a>
          <a href="#markets">الأسواق</a>
          <a href="#vision">رؤيتنا</a>
          <a href="#team">فريق العمل</a>
        </nav>
        <div className="pub-nav-actions">
          <Link className="pub-btn pub-btn-primary" to="/dashboard">افتح مساحة العمل</Link>
          <button className="pub-nav-menu" aria-label={menu ? 'إغلاق القائمة' : 'القائمة'} aria-expanded={menu} onClick={() => setMenu(v => !v)}>
            {menu ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
        {menu && <div className="pub-nav-sheet">
          <a href="#how" onClick={closeMenu}>كيف يعمل</a>
          <a href="#markets" onClick={closeMenu}>الأسواق</a>
          <a href="#vision" onClick={closeMenu}>رؤيتنا</a>
          <a href="#team" onClick={closeMenu}>فريق العمل</a>
          <Link to="/dashboard" onClick={closeMenu}>افتح مساحة العمل</Link>
        </div>}
      </div>
    </header>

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
          <Link className="pub-btn pub-btn-primary pub-btn-lg" to="/dashboard">افتح مساحة العمل</Link>
          <a className="pub-btn pub-btn-outline pub-btn-lg" href="#how">كيف يعمل</a>
        </div>
      </section>

      <div className="pub-trust-strip">
        <ul className="pub-wrap">
          <li><Check size={12} strokeWidth={3} /> علامتك ومعجمها في مساحة واحدة</li>
          <li><Check size={12} strokeWidth={3} /> مسوداتك في متصفحك</li>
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
              <div><b>المعجم</b><span>{home.glossary[0].local} لا {home.glossary[0].term}</span></div>
              <div><b>النبرة</b><span>{tone}</span></div>
              <div><b>القواعد</b><span>لا مبالغة ولا أرقام بلا مصدر</span></div>
            </div>
            <div className="pub-identity-bar">
              <span>قاعدة واحدة تُغيّر كل نص</span>
              <p>{toneRule.text}، ويظهر مصدر كل تغيير.</p>
            </div>
            <div className="pub-identity-bar">
              <span>السوق جزء من الهوية</span>
              <p>السوق الذي تخاطب علامتك يُبنى مع الهوية، لا يُضاف بعد الكتابة.</p>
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

        <section className="pub-section" id="vision">
          <div className="pub-section-head">
            <span className="pub-eyebrow"><Compass size={13} /> رؤيتنا</span>
            <h2>الهوية لا يصنعها <bdi>prompt</bdi>.</h2>
          </div>
          <div className="pub-vision">
            <p>صار كل من يملك حاسوبًا قادرًا على كتابة أي شيء. والنتيجة أن الشركات بدأت تتحدث بالكلمات نفسها، والنبرة نفسها، والتراكيب نفسها. المحتوى صار مصنوعًا، لا مكتوبًا.</p>
            <p>الهوية ليست جملة تُلصق في أول الطلب. ليست «اكتب بأسلوب ودود»، ولا «تحدث كخبير». الهوية هي الكلمات التي تستخدمها شركتك، والكلمات التي ترفضها، والنبرة التي يعرفها عملاؤك، والمصطلح الذي تقوله بطريقتك أنت. هذا لا يخرج من نموذج عام، ولا من <bdi>prompt</bdi> واحد.</p>
            <p>لذلك نبني لكل شركة طبقة هويتها أولًا: معجمها، ونبرتها، وأنواع محتواها. ثم يكتب الذكاء الاصطناعي، لكن بلسان الشركة لا بلسان الآلة.</p>
            <ol className="pub-vision-list">
              <li><b><i>١</i>المعجم</b><span>لكل شركة كلماتها. «خصم» عند شركة، و«تخفيض» عند أخرى.</span></li>
              <li><b><i>٢</i>النبرة</b><span>محلية أصيلة أو مؤسسية. تختار، ونلتزم.</span></li>
              <li><b><i>٣</i>نوع المحتوى</b><span>سوشيال ميديا، محتوى مؤسسي، رد على عميل. ولكل نوع قواعده.</span></li>
            </ol>
            <p className="pub-vision-close">الهدف أن لا يشعر القارئ أن النص كُتب بآلة، بل أنه من شركة تعرف نفسها.</p>
          </div>
        </section>

        {/* Deliberately empty until he writes it: the heading only, no names,
            no bios, no placeholder line. */}
        <section className="pub-section" id="team">
          <div className="pub-section-head">
            <h2>فريق العمل</h2>
          </div>
        </section>

        <section className="pub-section" id="pricing">
          <div className="pub-section-head">
            <span className="pub-eyebrow"><Sparkles size={13} /> الأسعار</span>
            <h2>الباقة عدد منشورات، والسعر يتبع العدد</h2>
            <p>السعر يُحسب من عدد المنشورات لا من اسم الباقة. تغيير العدد أو السعر يتم في مكان واحد.</p>
          </div>

          <div className="pub-pricing">
            {packages['done-for-you'].map(p => <div className="pub-price-card" key={p.label}>
              <div className="pub-price-head"><strong>{p.label}</strong><span>{p.posts} منشورًا شهريًا</span></div>
              <div className="pub-price-amount"><b>{formatPrice(p.price)}</b><small>شهريًا</small></div>
              <ul className="pub-price-list">
                <li><Check size={12} strokeWidth={3} /> نكتب نحن، وأنت تراجع وتعتمد</li>
                <li><Check size={12} strokeWidth={3} /> معجم السوق ونبرة العلامة في كل نص</li>
                <li><Check size={12} strokeWidth={3} /> لا يُنشر نص قبل اعتمادك</li>
              </ul>
            </div>)}
          </div>
          <p className="pub-market-note">الأسعار شهرية، ويُضاف رسم تأسيس لمرة واحدة {formatPrice(config.tracks['done-for-you'].setupPrice)}. لا التزام.</p>
        </section>

        <section className="pub-closing">
          <h2>افتح مساحة عمل لعلامتك</h2>
          <p>أضف علامتك، وابنِ معجمها، واكتب أول نص. مسوداتك في متصفحك حتى تعتمدها.</p>
          <div className="pub-hero-actions">
            <Link className="pub-btn pub-btn-primary pub-btn-lg" to="/dashboard">افتح مساحة العمل <ArrowLeft size={16} /></Link>
            <a className="pub-btn pub-btn-outline pub-btn-lg" href="#identity">كيف تُبنى هوية العلامة</a>
          </div>
        </section>
      </div>
    </main>

    <footer className="pub-footer">
      <div className="pub-wrap pub-footer-inner">
        <span className="pub-footer-brand">
          <span className="pub-logo"><BrandMark size={20} stroke={2.2} arm={7} /></span>
          سياق: منصة كتابة العلامة وصناعة المحتوى
        </span>
        <span>© ٢٠٢٦ سياق. جميع الحقوق محفوظة.</span>
      </div>
    </footer>
  </div>
}
