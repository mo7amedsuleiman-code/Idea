import { t as tr, t, tf, num, useLang } from '../i18n'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, Check, Globe2, Layers } from 'lucide-react'
import { HERO, SPLASH_BADGE } from './splash-copy'
import { HeroLive, HeroStage, HeroStatus } from './HeroStage'
import { markets } from '../data/brand'
import { MARKET_SAMPLES } from './market-samples'
import { PublicFooter, PublicNav } from './public-chrome'
import '../styles/public.css'
import { PRODUCT } from '../data/product'

const DEFAULT_TITLE = 'منصة إدارة العلامة والمحتوى'

// The nav mark introduces itself once per page load: returning to the home page
// inside the same session finds it already settled.
let brandIntroPlayed = false

// Four steps, the last one being approval: it is the step that separates this
// from a text generator, so it gets its own line instead of hiding in step three.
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

// «كيف يعمل» على الرئيسية: العمود الشمال كان فاضي. ده اللي بيوصل للمحرك
// فعلًا قبل ما يكتب، بنفس ترتيب الاسترجاع في الوركر: طبقات الهوية، بنك مفردات
// السوق، الإطار الكتابي اللي بيتختار على حسب الهدف، الأمثلة المعتمدة، وبعدهم
// المحرك، وبعدهم المراجعة قبل الاعتماد. مفيش لون ولا خط جديد.
const RAG_INPUTS = [
  { label: 'طبقات هوية علامتك', detail: 'النبرة، الجمهور، الممنوعات، ولهجة سوقك' },
  { label: 'بنك مفردات السوق', detail: 'مفردات لهجتك، مش فصحى مترجمة' },
  { label: 'إطار كتابة حسب الهدف', detail: 'المحرك يختاره من شكل الطلب' },
  { label: 'أمثلة معتمدة منك', detail: 'قطع وافقت عليها، تروح للمحرك بالحرف' },
]

// الأربع خطوات في عمود الكلام: سطر قصير لكل خطوة، بنفس علامات الأرقام اللي
// في الكارت، من غير أيقونات جديدة. الهدف إن العمود يوازن الكارت من غير ما نمد
// الكارت نفسه.
const HOW_STEPS = [
  { title: 'ابنِ هوية علامتك مرة واحدة', detail: 'تملأها مرة، وتعدّلها وقت ما تحتاج' },
  { title: 'اطلب المحتوى', detail: 'اكتب الفكرة والقناة والهدف، أو اطلبها بصوتك' },
  { title: 'المحرك يسترجع موادك ويكتب', detail: 'يختار من هويتك، ويكتب Hook ونصًا وCall to Action' },
  { title: 'راجع واعتمد', detail: 'لا ينشر إلا ما توافق عليه، وتعديلك يلحق كل نص بعده' },
]

function HomeRag() {
  return <div className="pub-rag" aria-label={t('ما يصل إلى المحرك قبل الكتابة')}>
    <h3 className="pub-rag-title">{t('RAG وليس Fine-tuning')}</h3>
    <p className="pub-rag-lead">
      <b>{t('مش بندرّب الموديل على بياناتك.')}</b> {t('بنسترجع موادك وقت الطلب — طبقات هويتك، مفردات لهجتك، الإطار المناسب، وأمثلتك المعتمدة — وبنبعتها مع الطلب. فالنص بيطلع من موادك إنت، وأي تعديل في الهوية بيلحق كل نص بعدها.')}</p>
    <ol className="pub-rag-list">
      {RAG_INPUTS.map((row, index) => <li key={row.label}>
        <i>{num(index + 1)}</i>
        <div><b>{t(row.label)}</b><span>{t(row.detail)}</span></div>
      </li>)}
    </ol>
    <div className="pub-rag-flow" aria-hidden="true" />
    <div className="pub-rag-model">
      <b>{t('المحرك يكتب')}</b>
      <small>{t('من موادك، مش من الصفر')}</small>
    </div>
    <div className="pub-rag-review">
      <b>{t('مراجعة قبل الاعتماد')}</b>
      <span>{t('القواعد بتمسك المخالفة، والاعتماد قرارك')}</span>
    </div>
  </div>
}

// The root page. One page, one job: say what this is, then open the app.
export function Home() {
  useLang()
  const [marketTab, setMarketTab] = useState(0)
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
        <span className="pub-home-tag"><i />{t(SPLASH_BADGE)}</span>

        <div className="pub-hero-copy">
          {/* العنوان نص حقيقي. السطر التاني هو المسرح: «أكبر» بيكبر، وخط النمو
              طالع من ضربة الكاف، والشرائح والعملات بيظهروا في دورة واحدة بتستقر. */}
          <HeroStage line1={t(HERO.line1)} line2={t(HERO.line2)} />

          <p className="hsx-def">{t(HERO.def)}</p>

          <div className="pub-hero-actions">
            <Link className="pub-btn pub-btn-primary pub-btn-lg" to="/auth?tab=signup">{t('ابنِ محتوى علامتك')}</Link>
            <Link className="pub-btn pub-btn-outline pub-btn-lg" to="/how">{t('كيف تعمل المنصة؟')}</Link>
          </div>

          <HeroStatus />

          <p className="pub-hero-trust">{t('منصة {name} تعرف علامتك قبل أن تكتب').replace('{name}', PRODUCT.name)}</p>
        </div>

        {/* صور المنتج نفسه: سكرينات من الشاشات الحقيقية، مش موك أب.
            البانل اللي تحت (`HeroLive`) من ملف محمد: مبيعات من المحتوى فوق
            السكرينات من تحت-شمال، وموبايل ينزل تحتهم. */}
        <div className="hsx-side">
          <div className="pub-shots" aria-label={t('من داخل المنصة')}>
            <figure className="pub-shot is-back-top">
              <figcaption>{t('هوية العلامة')}</figcaption>
              <img src={`${import.meta.env.BASE_URL}shots/home.png`} alt={t('كارت هوية العلامة داخل مساحة العمل')} loading="lazy" />
            </figure>
            <figure className="pub-shot is-main">
              <figcaption>{t('الاستوديو')}</figcaption>
              <img src={`${import.meta.env.BASE_URL}shots/studio.png`} alt={t('شاشة إنشاء المحتوى بعمودين')} loading="lazy" />
            </figure>
            <figure className="pub-shot is-back-bottom">
              <figcaption>{t('المراجعة والاعتماد')}</figcaption>
              <img src={`${import.meta.env.BASE_URL}shots/review.png`} alt={t('قائمة القطع بانتظار المراجعة والاعتماد')} loading="lazy" />
            </figure>
          </div>
          <HeroLive />
        </div>
      </section>

      <div className="pub-trust-strip">
        <ul className="pub-wrap">
          <li><Check size={12} strokeWidth={3} />{t('علامتك ومعجم سوقك في مساحة واحدة')}</li>
          <li><Check size={12} strokeWidth={3} />{t('مساحة عملك محفوظة في متصفحك وتفتحها من أي جهاز')}</li>
          <li><Check size={12} strokeWidth={3} />{t('لا يُنشر نص قبل اعتمادك')}</li>
        </ul>
      </div>

      <div className="pub-wrap">
        {/* مدخل قصير لصفحة «كيف يعمل». الشرح نفسه مكانه واحد: /how — نفس
            المتن اللي في المساحة، عشان ما يبقاش فيه نسختين بيتفرقوا مع الوقت.
            الـid فاضل زي ما هو عشان أي لينك قديم على #how يفضل شغال. */}
        <section className="pub-section pub-home-how" id="how">
          <div className="pub-section-head pub-how-head">
            <span className="pub-eyebrow">{t('كيف يعمل')}</span>
            <h2>{t('من هوية علامتك إلى نص معتمد')}</h2>
          </div>
          <div className="pub-how-grid">
            <div className="pub-how-copy">
              <p className="pub-how-lead"><b>{t('أربع خطوات')}</b>{t('، وبعدها الشرح التقني بالاسم: استرجاع (RAG) مش تدريب موديل')}</p>
              <ol className="pub-how-mini">
                {HOW_STEPS.map((step, index) => <li key={step.title}>
                  <i>{num(index + 1)}</i>
                  <div><b>{tr(step.title)}</b><span>{tr(step.detail)}</span></div>
                </li>)}
              </ol>
              <div className="pub-how-model">
                <b>{t('النص يخرج جاهزًا للنشر')}</b>
                <small>{t('Hook يشدّ، ونص بلغة سوقك، وCall to Action واضح')}</small>
              </div>
              <div className="pub-how-review">
                <b>{t('التفاصيل خطوة بخطوة')}</b>
                <span>{t('الطبقات والاسترجاع والمراجعة')}</span>
                <Link className="pub-btn pub-btn-outline" to="/how">{t('كيف يعمل بالتفصيل')}</Link>
              </div>
            </div>
            <HomeRag />
          </div>
        </section>

        <div className="pub-pair">
        <section className="pub-section" id="identity">
          <div className="pub-section-head">
            <span className="pub-eyebrow"><Layers size={13} />{t('هوية العلامة')}</span>
            <h2>{t('تُبنى مرة، وتُطبَّق على كل نص')}</h2>
            <p>{t('لا نكتب نصًا ثم نصلحه، بل نكتب من قواعد علامتك')}</p>
          </div>

          <div className="pub-identity">
            <div className="pub-identity-cells">
              <div><b>{t('المعجم')}</b><span>{tr(homeExample.local)} {t('لا')} {tr(homeExample.term)}</span></div>
              <div><b>{t('النبرة')}</b><span>{t(tone)}</span></div>
              <div><b>{t('القواعد')}</b><span>{t('لا مبالغة، ولا رقم بلا مصدر')}</span></div>
            </div>
            <div className="pub-identity-bar">
              <span>{t('قاعدة واحدة تُغيّر كل نص')}</span>
              <p>{t(toneRule.text).replace(/\.\s*$/, '')}{t('، ويظهر مصدر كل تغيير')}</p>
            </div>
            <div className="pub-identity-bar">
              <span>{t('السوق جزء من الهوية')}</span>
              <p>{t('السوق الذي تخاطبه علامتك يُبنى مع الهوية، لا يُضاف بعد الكتابة')}</p>
            </div>
            <div className="pub-identity-bar">
              <span>{t('كل نص يحمل أصله')}</span>
              <p>{t('أي قاعدة، وأي نمط، وأي سوق أنتج النص، قبل أن يصل إلى قارئ')}</p>
            </div>
          </div>
        </section>

        <section className="pub-section" id="markets">
          <div className="pub-section-head">
            <span className="pub-eyebrow"><Globe2 size={13} />{t('الأسواق')}</span>
            <h2>{t('لكل سوق معجمه ونبرته')}</h2>
            <p>{t('اختر السوق، واقرأ معجمه ونبرته وما يُمنع فيه')}</p>
          </div>

          <div className="pub-market-switch" role="tablist" aria-label={t('الأسواق')}>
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
            >{t(m.name)}</button>)}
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
              <strong>{t(m.name)}</strong>
              {m.code && <span>{m.code}</span>}
              <span className="pub-sample-tag">{t('أمثلة مبدئية')}</span>
            </div>
            {m.empty && <div className="pub-market-group">
              <span>{t('الحالة')}</span>
              <p className="pub-market-empty">{t('لم يُملأ بعد: يُضاف معجمه ونبرته وما يُمنع فيه.')}</p>
            </div>}
            {!m.empty && <div className="pub-market-group">
              <span>{t('المعجم')}</span>
              <dl className="pub-market-rows">
                {m.lexicon.map(x => <div key={x.term}>
                  {x.kind === 'prefer'
                    ? <><dt>{t(x.avoid)}</dt><dd><b>{t(x.term)}</b><span>{t(x.note)}</span></dd></>
                    : <><dt>{t(x.term)}</dt><dd><b>{t(x.local)}</b><span>{t(x.note)}</span></dd></>}
                </div>)}
              </dl>
            </div>}
            {!m.empty && <div className="pub-market-group">
              <span>{t('النبرة')}</span>
              <ul className="pub-market-list">{m.tone.map(x => <li key={x}>{t(x)}</li>)}</ul>
            </div>}
            {!m.empty && <div className="pub-market-group">
              <span>{t('ما يُمنع')}</span>
              <ul className="pub-market-list">{m.banned.map(x => <li key={x}>«{t(x)}»</li>)}</ul>
            </div>}
          </div>)}
          <p className="pub-market-note">{t('الجدول كله أمثلة مبدئية، تُستبدل بسطور السوق المعتمدة.')}</p>
        </section>
        </div>

        <section className="pub-section pub-prov" id="provenance">
          <div className="pub-section-head">
            <span className="pub-eyebrow">{t('الأصل')}</span>
            <h2>{t('قاعدة واحدة، ونصّ جديد')}</h2>
          </div>
          <div className="pub-prov-card">
            <div className="pub-prov-pair">
              <div className="pub-prov-line is-before">
                <span className="pub-prov-tag">{t('قبل')}</span>
                <p><del>{t('عزيزي العميل،')}</del> {t('النسخة الجديدة أسهل في الاستخدام.')}</p>
              </div>
              <span className="pub-prov-arrow" aria-hidden><ArrowLeft size={15} /></span>
              <div className="pub-prov-line is-after">
                <span className="pub-prov-tag">{t('بعد')}</span>
                <p>{t('النسخة الجديدة أسهل في الاستخدام.')}</p>
              </div>
            </div>
            <div className="pub-prov-chips">
              <span>{tr('القاعدة:')} {tr(toneRule.text)}</span>
              <span>{t('المصدر: معجم العلامة')}</span>
              <span>{t('السوق: مصري')}</span>
            </div>
          </div>
        </section>

        <section className="pub-closing">
          <h2>{t('افتح مساحة عمل لعلامتك')}</h2>
          <p>{tf('أضف علامتك، وابنِ معجمها، واكتب أول نص. حساب واحد باسم علامتك، فتُحفظ مساحة العمل على سيرفر {name} وتفتحها من أي جهاز. وإن استخدمت التوليد، يُرسل ما تكتبه في الطلب إلى خدمة الذكاء الاصطناعي وحدها، ولا يُنشر نص قبل اعتمادك.', { name: PRODUCT.name })}</p>
          <div className="pub-hero-actions">
            <Link className="pub-btn pub-btn-primary pub-btn-lg" to="/auth?tab=signup">{t('إنشاء حساب')}<ArrowLeft size={16} /></Link>
            <a className="pub-btn pub-btn-outline pub-btn-lg" href="#identity">{t('كيف تُبنى هوية العلامة')}</a>
          </div>
        </section>
      </div>
    </main>

    <PublicFooter />
  </div>
}
