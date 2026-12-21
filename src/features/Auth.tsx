import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Check } from 'lucide-react'
import { BrandMark } from '../components/BrandMark'
import '../styles/public.css'

const DEFAULT_TITLE = 'منصة إدارة العلامة والمحتوى'

const GoogleMark = () => <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>

export function Auth() {
  const [params, setParams] = useSearchParams()
  const signup = params.get('tab') === 'signup'
  const [notice, setNotice] = useState('')

  useEffect(() => {
    document.title = signup ? 'سياق — إنشاء حساب' : 'سياق — تسجيل الدخول'
    return () => { document.title = DEFAULT_TITLE }
  }, [signup])

  const switchTab = (toSignup: boolean) => {
    setNotice('')
    setParams(toSignup ? { tab: 'signup' } : {}, { replace: true })
  }
  const notConnected = (event: FormEvent) => {
    event.preventDefault()
    setNotice('نسخة تجريبية للواجهة: تسجيل الدخول غير موصول بالخدمة بعد، وسيُفعّل عند ربط الخادم.')
  }

  return <div className="pub-page pub-auth">
    <section className="pub-form-side">
      <Link className="pub-mobile-brand" to="/welcome">
        <span className="pub-logo"><BrandMark size={26} stroke={2.6} arm={9} /></span>
        <span className="pub-brand-copy"><strong>سياق</strong><small>ذكاء العلامة وصناعة المحتوى</small></span>
      </Link>

      <div className="pub-card">
        <div className="pub-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={!signup} className={`pub-tab ${signup ? '' : 'active'}`} onClick={() => switchTab(false)}>تسجيل الدخول</button>
          <button type="button" role="tab" aria-selected={signup} className={`pub-tab ${signup ? 'active' : ''}`} onClick={() => switchTab(true)}>إنشاء حساب</button>
        </div>

        <h1>{signup ? 'أنشئ حسابك' : 'أهلًا بعودتك'}</h1>
        <p className="pub-sub">{signup ? 'خطوتان: الحساب، ثم مساحة العمل وعلامتك الأولى.' : 'سجّل الدخول لمتابعة العمل على علامتك التجارية ومحتواك.'}</p>

        <button type="button" className="pub-google" onClick={notConnected}><GoogleMark /> المتابعة بحساب Google</button>

        <div className="pub-divider"><span>أو</span></div>

        <form onSubmit={notConnected} noValidate>
          {signup && <label className="pub-field">
            <span className="pub-field-label">الاسم الكامل</span>
            <input type="text" name="name" placeholder="اسمك كما يظهر لفريق العمل" autoComplete="name" />
          </label>}

          <label className="pub-field">
            <span className="pub-field-label">البريد الإلكتروني</span>
            <input type="email" name="email" placeholder="بريدك الإلكتروني" autoComplete="email" />
          </label>

          <label className="pub-field">
            <span className="pub-field-label">
              <span>كلمة المرور</span>
              {!signup && <a href="#forgot" onClick={e => e.preventDefault()}>نسيت كلمة المرور؟</a>}
            </span>
            <input type="password" name="password" placeholder="أدخل كلمة المرور" autoComplete={signup ? 'new-password' : 'current-password'} />
          </label>

          {signup
            ? <label className="pub-check"><input type="checkbox" /><span>أوافق على <a href="#terms" onClick={e => e.preventDefault()}>شروط الاستخدام</a> و<a href="#privacy" onClick={e => e.preventDefault()}>سياسة الخصوصية</a></span></label>
            : <label className="pub-check"><input type="checkbox" defaultChecked /><span>تذكرني على هذا الجهاز</span></label>}

          <button type="submit" className="pub-submit">{signup ? 'إنشاء حساب' : 'تسجيل الدخول'}</button>
        </form>

        {notice && <p className="pub-note">{notice}</p>}

        <p className="pub-switch">
          {signup ? <>لديك حساب بالفعل؟ <a href="#login" onClick={e => { e.preventDefault(); switchTab(false) }}>تسجيل الدخول</a></> : <>ليس لديك حساب؟ <a href="#signup" onClick={e => { e.preventDefault(); switchTab(true) }}>أنشئ مساحة عمل جديدة</a></>}
        </p>

        <div className="pub-next">
          <span className="pub-next-title">بعد إنشاء الحساب</span>
          <ol>
            <li><b>١</b> اختيار نوع الحساب: فرد / شركة / وكالة</li>
            <li><b>٢</b> إنشاء مساحة العمل</li>
            <li><b>٣</b> إضافة أول علامة تجارية وإعداد ملفها</li>
          </ol>
        </div>
      </div>
    </section>

    <section className="pub-aside">
      <Link className="pub-aside-brand" to="/welcome">
        <span className="pub-logo"><BrandMark size={26} stroke={2.6} arm={9} /></span>
        <span className="pub-brand-copy"><strong>سياق</strong><small>ذكاء العلامة وصناعة المحتوى</small></span>
      </Link>

      <div className="pub-aside-main">
        <h2>مساحة عمل واحدة لعلامتك: المعرفة، والكتابة، والمراجعة، والاعتماد.</h2>
        <p>كل ما تحتاجه لتحويل معرفة علامتك التجارية إلى محتوى متسق، في مكان واحد بدل رسائل متفرقة وملفات متناثرة.</p>
        <ul className="pub-points">
          <li><i><Check size={11} strokeWidth={3} /></i> ملف علامة تجارية معتمد بإصدارات وسجل تعديلات</li>
          <li><i><Check size={11} strokeWidth={3} /></i> ملفات كتابة لكل قناة ونوع محتوى</li>
          <li><i><Check size={11} strokeWidth={3} /></i> مراجعة واعتماد قبل النشر، لا بعده</li>
        </ul>
      </div>

      <div className="pub-aside-foot">أكثر من علامة تجارية، وأكثر من مساحة عمل، بصلاحيات منفصلة لكل فريق.</div>
    </section>
  </div>
}
