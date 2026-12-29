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
  { cls: 'c1', text: '👤 عميل جديد' },
  { cls: 'c2', text: '🛒 طلب شراء' },
  { cls: 'c3', text: '💰 أرباح أعلى' },
]

export function HeroStage({ line1, line2 }: { line1: string; line2: string }) {
  // الديسكتوب: سطر واحد «محتوى أفضل ← نتائج أكبر». تحت ١٠٢٤: نفس الترتيب ستاكد،
  // عشان كده الـDOM واحد والـCSS بس اللي بيقلب الاتجاه.
  return <h1 className="pub-home-head hsx" aria-label={`${line1}، ${line2}`}>
    <span className="stage">
      <span className="hsx-row">
        <span className="hsx-a">{line1}</span>
        {/* السهم فاصل بين الكلمتين، مش خط ماشي تحتهم */}
        <svg className="hsx-arrow" viewBox="0 0 56 32" fill="none" aria-hidden="true">
          <path d="M50 16H8M19 6l-11 10 11 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="hsx-b">
          <span>{line2.split(' ')[0]}</span>
          <span className="big">{line2.split(' ').slice(1).join(' ')}</span>
        </span>
      </span>
      {/* السهم الصاعد بتاع الملف الأصلي: متعرّج، بيطلع من اليمين لفوق-شمال.
          بقى في الفلو تحت الكلمات (مش مطلق) عشان ما يعدّيش عليها. */}
      <svg className="hsx-squiggle" viewBox="0 0 652 64" preserveAspectRatio="none" aria-hidden="true">
        <path d="M640 58 L500 30 L410 46 L250 16 L96 50 L36 8 M96 22 L36 8 L64 46" pathLength={100} />
      </svg>
      {CHIPS.map(c => <span key={c.cls} className={`chip ${c.cls}`} aria-hidden="true">{c.text}</span>)}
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
  if (!HERO_STATS_ENABLED) return null
  return <div className="hsx-status">
    <p className="hsx-status-line">
      <span className="hsx-status-dot" aria-hidden="true" />
      جاهزية النشر والمراجعة ١٠٠٪ · بانتظار موافقتك
    </p>
    <div className="hsx-status-bar" role="progressbar" aria-label="جاهزية النشر والمراجعة" aria-valuemin={0} aria-valuemax={100} aria-valuenow={100}>
      <i style={{ width: '100%' }} />
    </div>
  </div>
}

// بانل «مبيعات من المحتوى» فوق صور المنتج — من ملف محمد hero-preview.html.
// نفس الصفوف ونفس التوقيت: صف كل ١٫٤ ثانية، وعند آخر صف وقفة ٣ ثواني وبعدها
// يبدأ من الأول تاني. الرقم بيكبر ١٫١٢ في ٠٫٤ ثانية مع كل صف (زي sum.animate في الملف).
// القايمة بترتيب الأحدث فوق وآخر ٣ صفوف بس ظاهرة، عشان كده مجموعها أقل من العداد.
const LIVE_ORDERS: [string, number][] = [
  ['طلب جديد', 450],
  ['عميل جديد', 720],
  ['أوردر جديد', 380],
  ['عميل رجع تاني', 950],
  ['طلب كبير', 1500],
]

// نفس تنسيق الأرقام بتاع الملف (toLocaleString('en-US') → 2,500)
const money = (n: number) => n.toLocaleString('en-US')

export function HeroLive() {
  const [count, setCount] = useState(1)
  const sumRef = useRef<HTMLElement>(null)
  const last = LIVE_ORDERS.length

  useEffect(() => {
    const timer = setTimeout(() => setCount(c => (c === last ? 1 : c + 1)), count === last ? 3000 : 1400)
    return () => clearTimeout(timer)
  }, [count, last])

  useEffect(() => {
    // نفس تكبير الملف (١٫١٢) — بنسيبه لو المستخدم طالب تقليل الحركة
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    sumRef.current?.animate?.(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }],
      { duration: 400 },
    )
  }, [count])

  const shown = LIVE_ORDERS.slice(0, count)
  const total = shown.reduce((acc, row) => acc + row[1], 0)
  const rows = shown.slice(-3).reverse()

  return <aside className="hsx-live" aria-label="محاكاة توضيحية لطلبات العملاء">
    <span>مبيعات من المحتوى</span>
    <b ref={sumRef}>{money(total)} ج.م</b>
    <div className="hsx-live-list">
      <ul>
        {rows.map(([label, amount], index) => <li key={`${label}-${index}`}>
          <span>{label}</span>
          <span>+{money(amount)}</span>
        </li>)}
      </ul>
      <small className="hsx-live-cap">آخر ٣ طلبات</small>
    </div>
    <small className="hsx-live-note">محاكاة توضيحية، مش أرباح فعلية ولا مضمونة</small>
  </aside>
}

export const HERO_BADGE = SPLASH_BADGE
