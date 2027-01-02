import { t as tr } from '../../i18n'
import { PRODUCT, productTitle } from '../../data/product'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, FileText } from 'lucide-react'
import { legalDocuments, legalDocumentByPath, CONTACT_EMAIL, LEGAL_PUBLISHED } from './documents'

// صفحة مستند قانوني: بتتقري من غير تسجيل دخول، ومفيش عليها أي بيانات حساب.
// وهي مش منشورة لسه: الصفحة نفسها بتقول إنها نسخة للمراجعة، ومفيش أي لينك
// ليها من الفوتر أو التسجيل لحد ما LEGAL_PUBLISHED يتحوّل true.
export function LegalPage({ path }: { path: string }) {
  const doc = legalDocumentByPath(path)

  useEffect(() => {
    if (!doc) return
    document.title = productTitle(doc.title)
    // الصفحات دي مش المفروض تتأرشف قبل ما تتنشر.
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = LEGAL_PUBLISHED ? 'index,follow' : 'noindex,nofollow'
    document.head.appendChild(meta)
    return () => { document.head.removeChild(meta); document.title = PRODUCT.title }
  }, [doc])

  if (!doc) {
    return <div className="legal-shell">
      <div className="legal-page">
        <p>{tr('المستند ده مش موجود.')}</p>
        <Link to="/">{tr('العودة إلى الصفحة الرئيسية')}</Link>
      </div>
    </div>
  }

  return <div className="legal-shell">
    <header className="legal-bar">
      <Link className="legal-brand" to="/"><strong>{PRODUCT.name}</strong><small>{PRODUCT.tagline}</small></Link>
      <Link className="legal-back" to="/"><ArrowRight size={14} />{tr('العودة إلى الصفحة الرئيسية')}</Link>
    </header>

    <main className="legal-page">
      {!LEGAL_PUBLISHED && <p className="legal-draft">{tr('نسخة للمراجعة — لسه مش منشورة، ومفيش لينك ليها من الموقع.')}</p>}

      <h1>{doc.title}</h1>
      <p className="legal-summary">{doc.summary}</p>
      <p className="legal-updated">آخر تحديث: {doc.updated}</p>

      {doc.sections.map(section => <section key={section.heading}>
        <h2>{section.heading}</h2>
        {section.paragraphs.map(paragraph => <p key={paragraph.slice(0, 40)}>{paragraph}</p>)}
      </section>)}

      <p className="legal-contact">
        <FileText size={15} />{tr('لأي سؤال بخصوص المستند ده:')}<a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>

      <nav className="legal-other">
        {legalDocuments.filter(other => other.id !== doc.id).map(other => <Link key={other.id} to={other.path}>{other.title}</Link>)}
      </nav>
    </main>
  </div>
}
