import { PRODUCT } from '../data/product'
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { BrandMark } from '../components/BrandMark'
import { useSession } from '../lib/session'

// The home page keeps its in-page anchors; رؤيتنا and فريق العمل are real routes,
// so they survive a cold load at their own URL and the browser back button works.
const HOME = import.meta.env.BASE_URL

export function PublicNav({ intro = false }: { intro?: boolean }) {
  const [menu, setMenu] = useState(false)
  const { signedIn } = useSession()
  const { pathname } = useLocation()
  const closeMenu = () => setMenu(false)
  // On the home page the section links stay in-page so they scroll instead of
  // reloading; from an inner page they carry the full path back home.
  const at = (id: string) => pathname === '/' ? `#${id}` : `${HOME}#${id}`
  return <header className="pub-nav">
    <div className="pub-wrap pub-nav-inner">
      <Link className={intro ? 'pub-brand is-intro' : 'pub-brand'} to="/" aria-label={PRODUCT.name}>
        <span className="pub-brand-slot" aria-hidden="true" />
        <span className="pub-brand-copy"><strong>{PRODUCT.name}</strong></span>
        <span className="pub-brand-frame"><BrandMark width="100%" height="100%" stroke={2.4} arm={8} /></span>
      </Link>
      <nav className="pub-nav-links">
        <a href={at('how')}>كيف يعمل</a>
        <a href={at('markets')}>الأسواق</a>
        <Link to="/vision">رؤيتنا</Link>
        <Link to="/our-team">فريق العمل</Link>
      </nav>
      <div className="pub-nav-actions">
        {signedIn
          ? <Link className="pub-btn pub-btn-primary" to="/dashboard">مساحتي</Link>
          : <><Link className="pub-btn pub-btn-primary" to="/auth?tab=signup">إنشاء حساب</Link>
            <Link className="pub-nav-signin" to="/auth?tab=signin">تسجيل الدخول</Link></>}
        <button className="pub-nav-menu" aria-label={menu ? 'إغلاق القائمة' : 'القائمة'} aria-expanded={menu} onClick={() => setMenu(v => !v)}>
          {menu ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>
      {menu && <div className="pub-nav-sheet">
        <a href={at('how')} onClick={closeMenu}>كيف يعمل</a>
        <a href={at('markets')} onClick={closeMenu}>الأسواق</a>
        <Link to="/vision" onClick={closeMenu}>رؤيتنا</Link>
        <Link to="/our-team" onClick={closeMenu}>فريق العمل</Link>
        {signedIn
          ? <Link to="/dashboard" onClick={closeMenu}>مساحتي</Link>
          : <><Link to="/auth?tab=signup" onClick={closeMenu}>إنشاء حساب</Link>
            <Link to="/auth?tab=signin" onClick={closeMenu}>تسجيل الدخول</Link></>}
      </div>}
    </div>
  </header>
}

export function PublicFooter() {
  return <footer className="pub-footer">
    <div className="pub-wrap pub-footer-inner">
      <span className="pub-footer-brand">
        <span className="pub-logo"><BrandMark size={20} stroke={2.2} arm={7} /></span>
        {PRODUCT.name}: منصة كتابة العلامة وصناعة المحتوى
      </span>
      <span>© ٢٠٢٦ {PRODUCT.name}. جميع الحقوق محفوظة.</span>
    </div>
  </footer>
}
