import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Layers } from 'lucide-react'
import '../styles/public.css'

const DEFAULT_TITLE = 'منصة إدارة العلامة والمحتوى'

// The splash line lives here and nowhere else: one string, MSA, with the ellipsis
// separating the plain half from the half drawn in the accent colour.
export const SPLASH_LINE = 'قبل أن نكتب… نعرف باسم من نكتب'

// One sentence under the line, then the five steps. Wording is fixed; edit here only.
const SPLASH_DEF = 'كل المحتوى صار شبه بعضه. سياق يبني معرفة علامتك أولاً — معجمها ونبرتها وقواعدها — ثم يكتب الذكاء الاصطناعي بلسانها، وتراجع أنت وتعتمد.'
const SPLASH_STEPS = ['نتعرف على علامتك', 'نبني ملفها المعرفي', 'نفهم نوع المحتوى', 'نختار المنهج', 'نكتب ونراجع ونعتمد']
const NUMS = ['١', '٢', '٣', '٤', '٥']

function splitLine(line: string) {
  const at = line.indexOf('…')
  if (at === -1) return { lead: line, accent: '' }
  return { lead: line.slice(0, at + 1), accent: line.slice(at + 1).trim() }
}

export function Splash() {
  const { lead, accent } = splitLine(SPLASH_LINE)

  useEffect(() => {
    document.title = 'سياق — منصة ذكاء العلامة وصناعة المحتوى'
    return () => { document.title = DEFAULT_TITLE }
  }, [])

  return <div className="pub-page pub-splash">
    <div className="pub-splash-inner">
      <Link className="pub-splash-brand" to="/" aria-label="سياق">
        <span className="pub-splash-logo"><Layers size={26} /></span>
        <span className="pub-splash-wordmark">سياق</span>
      </Link>

      <h1 className="pub-splash-line">
        {lead}{accent && <> <span>{accent}</span></>}
      </h1>

      <p className="pub-splash-def">{SPLASH_DEF}</p>

      <ol className="pub-splash-steps">
        {SPLASH_STEPS.map((step, i) => <li key={step}><b>{NUMS[i]}.</b>{step}</li>)}
      </ol>

      <Link className="pub-splash-cta" to="/welcome">
        ابدأ الآن
        <ArrowLeft size={18} />
      </Link>
    </div>
  </div>
}
