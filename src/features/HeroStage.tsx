import { SPLASH_BADGE } from './splash-copy'
import '../styles/hero-stage.css'

// هيرو اللاندنج: نسخة حرفية من ملف محمد (orca_share_media…html).
// مفيش أي اجتهاد هنا: نفس العنوان، نفس المسار، نفس الشرائح والإيموجي،
// نفس العملات، ونفس الحركة ٥ ثواني لوب. الحاجة الوحيدة اللي اتغيرت هي
// بلوك الخطوة الأخيرة تحت (HeroStats) — وبس.

// بلوك الخطوة الأخيرة تحت الزراير. مقفول بمفتاح واحد لو طلب يشيله.
export const HERO_STATS_ENABLED = true

const CHIPS = [
  { cls: 'c1', text: '👤 عميل جديد' },
  { cls: 'c2', text: '🛒 طلب شراء' },
  { cls: 'c3', text: '💰 أرباح أعلى' },
]

export function HeroStage({ line1, line2 }: { line1: string; line2: string }) {
  return <h1 className="pub-home-head hsx" aria-label={`${line1}، ${line2}`}>
    <span className="hsx-line1">{line1}</span>
    <span className="stage">
      <span className="words">
        <span>{line2.split(' ')[0]}</span>
        <span className="big">{line2.split(' ').slice(1).join(' ')}</span>
      </span>
      <svg className="hsx-svg" viewBox="0 0 400 80" preserveAspectRatio="none" aria-hidden="true">
        <path className="line" pathLength={100} d="M395 70 L310 52 L245 62 L160 32 L105 42 L10 6 M36 4 L10 6 L22 27" />
      </svg>
      {CHIPS.map(c => <span key={c.cls} className={`chip ${c.cls}`} aria-hidden="true">{c.text}</span>)}
      <span className="coin" style={{ left: '6%' }} aria-hidden="true">$</span>
      <span className="coin" style={{ left: '17%', animationDelay: '.8s' }} aria-hidden="true">$</span>
      <span className="coin" style={{ right: '8%', animationDelay: '1.6s' }} aria-hidden="true">$</span>
    </span>
  </h1>
}

// بلوك الخطوة الأخيرة: البوكس الشمال زي الملف (داكن، ١٠٠٪)، واليمين بقى
// «بانتظار موافقتك» بزرار «اعتماد» شكله زرار ومش شغّال. سطر «أرقام توضيحية» اتشال.
export function HeroStats() {
  if (!HERO_STATS_ENABLED) return null
  return <div className="hsx-dash">
    <div className="hsx-wait">
      <span>بانتظار موافقتك</span>
      <span className="hsx-fake-btn" aria-hidden="true">اعتماد</span>
    </div>
    <div className="hsx-ready">جاهزية النشر والمراجعة<b>١٠٠٪</b></div>
  </div>
}

export const HERO_BADGE = SPLASH_BADGE
