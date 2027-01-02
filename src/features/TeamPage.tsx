import { t as tr } from '../i18n'
import { PRODUCT } from '../data/product'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { PublicFooter, PublicNav } from './public-chrome'
import '../styles/public.css'

// Deliberately empty until he writes it: the heading only, no names, no bios.
export function TeamPage() {
  useEffect(() => {
    document.title = `${PRODUCT.name}: فريق العمل`
    return () => { document.title = PRODUCT.title }
  }, [])
  return <div className="pub-page pub-inner">
    <PublicNav />
    <main className="pub-inner-main">
      <div className="pub-wrap">
        <div className="pub-inner-head">
          <h1 className="pub-inner-title">{tr('فريق العمل')}</h1>
        </div>
        <Link className="pub-back" to="/"><ArrowRight size={15} />{tr('العودة إلى الصفحة الرئيسية')}</Link>
      </div>
    </main>
    <PublicFooter />
  </div>
}
