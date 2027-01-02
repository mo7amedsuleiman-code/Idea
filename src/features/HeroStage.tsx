import { t, getLang, useLang } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { SPLASH_BADGE } from './splash-copy'
import '../styles/hero-stage.css'

// هيرو اللاندنج: نسخة حرفية من ملف محمد (orca_share_media…html).
// مفيش أي اجتهاد هنا: نفس العنوان، نفس المسار، نفس الشرائح والإيموجي،
// نفس العملات، ونفس الحركة ٥ ثواني لوب. الحاجة الوحيدة اللي اتغيرت هي
// بلوك الحالة تحت الزراير (HeroStatus) — وبس.

// بلوك الخطوة الأخيرة تحت الزراير. مقفول بمفتاح واحد لو طلب يشيله.
export const HERO_STATS_ENABLED = true

const CHIPS = [
  { cls: 'c1', text: 'عائد أعلى ROI' },
  { cls: 'c2', text: 'عميل جديد' },
  { cls: 'c3', text: 'طلب شراء' },
]

export function HeroStage({ line1, line2 }: { line1: string; line2: string }) {
  const { lang } = useLang()
  return <h1 className="pub-home-head hsx" aria-label={`${line1}، ${line2}`}>
    <span className="hsx-line1">{line1}</span>
    <span className="stage">
      <span className="words">
        {/* العربي كلمتين بيتحركوا مع بعض؛ الإنجليزي جملة واحدة بتكبر كلها،
            عشان الكلمتين ما يلزقوش في بعض في اتجاه LTR. */}
        {lang === 'en'
          ? <span className="big">{line2}</span>
          : <><span>{line2.split(' ')[0]}</span>{' '}<span className="big">{line2.split(' ').slice(1).join(' ')}</span></>}
      </span>
      <svg className="hsx-svg" viewBox="0 0 400 80" preserveAspectRatio="none" aria-hidden="true">
        <path className="line" pathLength={100} d="M395 70 L310 52 L245 62 L160 32 L105 42 L10 6 M36 4 L10 6 L22 27" />
      </svg>
      {CHIPS.map(c => <span key={c.cls} className={`chip ${c.cls}`} aria-hidden="true">{t(c.text)}</span>)}
      <span className="coin" style={{ left: '6%' }} aria-hidden="true">$</span>
      <span className="coin" style={{ left: '17%', animationDelay: '.8s' }} aria-hidden="true">$</span>
      <span className="coin" style={{ right: '8%', animationDelay: '1.6s' }} aria-hidden="true">$</span>
    </span>
  </h1>
}

// سطر حالة هادي تحت الـCTA: نقطة صغيرة + جملة واحدة + بار تقدّم رفيع.
// مفيش كونتينر ولا زرار ولا أي حاجة شكلها حقل إدخال — وده كومبوننت لوحده عشان
// ينفع ينقل مكانه من غير ما يتلمس.
export function HeroStatus() {
  useLang()
  if (!HERO_STATS_ENABLED) return null
  return <div className="hsx-status">
    <p className="hsx-status-line">
      <span className="hsx-status-dot" aria-hidden="true" />{t('جاهزية النشر والمراجعة ١٠٠٪ · بانتظار موافقتك')}</p>
    <div className="hsx-status-bar" role="progressbar" aria-label={t('جاهزية النشر والمراجعة')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={100}>
      <i style={{ width: '100%' }} />
    </div>
  </div>
}

// بانل «مبيعات من المحتوى» فوق صور المنتج — من ملف محمد hero-preview.html.
// نفس الصفوف ونفس التوقيت: صف كل ١٫٤ ثانية. الرقم بيكبر ١٫١٢ في ٠٫٤ ثانية مع كل صف
// (زي sum.animate في الملف). من ٢٩ ديسمبر: اللوب مفتوح — العداد بيزيد على طول ومفيش
// وقفة ومفيش رجوع لأول رقم، وآخر ٣ صفوف بتتزحلق لبرّه وصف جديد بيدخل فوق.
// القايمة بترتيب الأحدث فوق وآخر ٣ صفوف بس ظاهرة، عشان كده مجموعها أقل من العداد.
const LIVE_LABELS = ['طلب جديد', 'عميل جديد', 'أوردر جديد', 'عميل رجع تاني', 'طلب كبير']
const LIVE_AMOUNTS = [450, 720, 380, 950, 1500]
// الرقم اللي بيبدأ بيه البانل: ٣ صفوف كاملة من أول رسمة، عشان ارتفاع الكارت
// ما يتغيّرش في أول ثانية (٣ صفوف × ٣٤ + فاصلين = ١١٠ جوّه ١١٢).
const LIVE_START = 3

// الطلب رقم i (يبدأ من ١). اللافتة والرقم بيلفّوا على نفس القايمة، وكل دورة
// بتزود ٦٠ ج.م على الأساس فالأرقام مش بتتكرر بالحرف — لكنها محسوبة مش عشوائية،
// عشان نفس اللحظة تطلع نفس الشكل كل مرة.
const orderAt = (i: number) => {
  const k = i - 1
  const cycle = Math.floor(k / LIVE_LABELS.length) % 4
  return { label: LIVE_LABELS[k % LIVE_LABELS.length], amount: LIVE_AMOUNTS[k % LIVE_AMOUNTS.length] + 60 * cycle }
}
const totalUpTo = (n: number) => {
  let sum = 0
  for (let i = 1; i <= n; i += 1) sum += orderAt(i).amount
  return sum
}

// نفس تنسيق الأرقام بتاع الملف (toLocaleString('en-US') → 2,500)
const money = (n: number) => n.toLocaleString('en-US')

export function HeroLive() {
  useLang()
  const [live, setLive] = useState(() => ({ placed: LIVE_START, total: totalUpTo(LIVE_START) }))
  const sumRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const timer = setInterval(() => {
      setLive(prev => {
        const placed = prev.placed + 1
        return { placed, total: prev.total + orderAt(placed).amount }
      })
    }, 1400)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    // نفس تكبير الملف (١٫١٢) — بنسيبه لو المستخدم طالب تقليل الحركة
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    sumRef.current?.animate?.(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }],
      { duration: 400 },
    )
  }, [live.placed])

  const total = live.total
  const rows = [0, 1, 2].map(offset => {
    const i = live.placed - offset
    return { i, ...orderAt(i) }
  })

  return <aside className="hsx-live" aria-label={t('محاكاة توضيحية لطلبات العملاء')}>
    <span>{t('مبيعات من المحتوى')}</span>
    <b ref={sumRef}>{getLang() === 'en' ? `EGP ${money(total)}` : `${money(total)} ج.م`}</b>
    <div className="hsx-live-list">
      <ul>
        {rows.map(row => <li key={row.i}>
          <span>{t(row.label)}</span>
          <span>+{money(row.amount)}</span>
        </li>)}
      </ul>
      <small className="hsx-live-cap">{t('آخر ٣ طلبات')}</small>
    </div>
    <small className="hsx-live-note">{t('محاكاة توضيحية، مش أرباح فعلية ولا مضمونة')}</small>
  </aside>
}

export const HERO_BADGE = SPLASH_BADGE
