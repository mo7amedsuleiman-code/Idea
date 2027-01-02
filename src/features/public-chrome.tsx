import { t as tr, t, useLang } from '../i18n'
import { PRODUCT } from '../data/product'
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { useSession } from '../lib/session'

// The home page keeps its in-page anchors; رؤيتنا and فريق العمل are real routes,
// so they survive a cold load at their own URL and the browser back button works.
const HOME = import.meta.env.BASE_URL

export function PublicNav({ intro = false }: { intro?: boolean }) {
  const { lang, setLang } = useLang()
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
        <span className="pub-brand-copy"><strong>{PRODUCT.name}</strong></span>
      </Link>
      <nav className="pub-nav-links">
        <Link to="/how">{t('كيف يعمل')}</Link>
        <a href={at('markets')}>{t('الأسواق')}</a>
        <Link to="/vision">{t('رؤيتنا')}</Link>
        <Link to="/our-team">{t('فريق العمل')}</Link>
      </nav>
      <div className="pub-nav-actions">
        <div className="lang-switch" role="group" aria-label={t('لغة الواجهة')}>
          <button type="button" className={lang === 'ar' ? 'on' : ''} onClick={() => setLang('ar')} aria-pressed={lang === 'ar'}>{tr('ع')}</button>
          <button type="button" className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')} aria-pressed={lang === 'en'}>EN</button>
        </div>
        {signedIn
          ? <Link className="pub-btn pub-btn-primary" to="/dashboard">{t('مساحتي')}</Link>
          : <><Link className="pub-btn pub-btn-primary" to="/auth?tab=signup">{t('إنشاء حساب')}</Link>
            <Link className="pub-nav-signin" to="/auth?tab=signin">{t('تسجيل الدخول')}</Link></>}
        <button className="pub-nav-menu" aria-label={menu ? t('إغلاق القائمة') : t('القائمة')} aria-expanded={menu} onClick={() => setMenu(v => !v)}>
          {menu ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>
      {menu && <div className="pub-nav-sheet">
        <Link to="/how" onClick={closeMenu}>{t('كيف يعمل')}</Link>
        <a href={at('markets')} onClick={closeMenu}>{t('الأسواق')}</a>
        <Link to="/vision" onClick={closeMenu}>{t('رؤيتنا')}</Link>
        <Link to="/our-team" onClick={closeMenu}>{t('فريق العمل')}</Link>
        {signedIn
          ? <Link to="/dashboard" onClick={closeMenu}>{t('مساحتي')}</Link>
          : <><Link to="/auth?tab=signup" onClick={closeMenu}>{t('إنشاء حساب')}</Link>
            <Link to="/auth?tab=signin" onClick={closeMenu}>{t('تسجيل الدخول')}</Link></>}
      </div>}
    </div>
  </header>
}

export function PublicFooter() {
  useLang()
  return <footer className="pub-footer">
    <div className="pub-wrap pub-footer-inner">
      <span className="pub-footer-brand">
        {PRODUCT.name}{t(': منصة كتابة العلامة وصناعة المحتوى')}
      </span>
      <span>© ٢٠٢٦ {PRODUCT.name}{t('. جميع الحقوق محفوظة.')}</span>
    </div>
  </footer>
}
