import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Building, Check, Compass, FileText, PenLine, Sparkles, Sun } from 'lucide-react'
import { BrandMark } from '../components/BrandMark'
import '../styles/public.css'

const DEFAULT_TITLE = 'منصة إدارة العلامة والمحتوى'

const steps = [
  { icon: Building, tone: 'pub-tone-blue', title: 'نتعرف على علامتك التجارية', text: 'نبني ملفًا معرفيًا يشمل الهوية والرسالة والقيم والجمهور والميزة التنافسية ونبرة التواصل.' },
  { icon: FileText, tone: 'pub-tone-violet', title: 'نفهم احتياجات كل نوع من المحتوى', text: 'منشور، حملة إعلانية، مقال، محتوى تقني، رسالة رسمية: كل مهمة تُعامَل بمتطلباتها الخاصة.' },
  { icon: Compass, tone: 'pub-tone-amber', title: 'نختار المنهج المناسب تلقائيًا', text: 'المنصة تحدد الإطار الأنسب وفق الهدف والجمهور والقناة ونوع المحتوى، بدل أن تبحث أنت عن الإطار المناسب بلا مرجع.' },
  { icon: PenLine, tone: 'pub-tone-green', title: 'ننتج محتوى متسقًا مع هويتك', text: 'معرفة متراكمة عن علامتك تُستخدم في كل طلب، مع المراجعة والتعديل وإعادة التوليد قبل الاعتماد.' },
]

const audience = ['أصحاب الشركات والعلامات', 'فرق التسويق والاتصال المؤسسي', 'وكالات التسويق', 'صنّاع المحتوى والكتّاب المستقلون']

export function Welcome() {
  useEffect(() => {
    document.title = 'سياق — منصة ذكاء العلامة وصناعة المحتوى'
    return () => { document.title = DEFAULT_TITLE }
  }, [])

  return <div className="pub-page">
    <header className="pub-nav">
      <div className="pub-wrap pub-nav-inner">
        <Link className="pub-brand" to="/welcome">
          <span className="pub-logo"><BrandMark size={26} stroke={2.6} arm={9} /></span>
          <span className="pub-brand-copy"><strong>سياق</strong><small>ذكاء العلامة وصناعة المحتوى</small></span>
        </Link>
        <nav className="pub-nav-links">
          <a href="#how">كيف تعمل</a>
          <a href="#who">لمن صُممت</a>
          <a href="#why">ما الذي يميّزها</a>
        </nav>
        <div className="pub-nav-actions">
          <Link className="pub-btn pub-btn-outline" to="/auth">تسجيل الدخول</Link>
          <Link className="pub-btn pub-btn-primary" to="/auth?tab=signup">ابدأ الآن</Link>
        </div>
      </div>
    </header>

    <main>
      <div className="pub-wrap">
        <section className="pub-hero">
          <div>
            <span className="pub-eyebrow"><Sparkles size={13} /> منصة ذكاء العلامة التجارية</span>
            <h1>منصة ذكية تفهم علامتك التجارية قبل أن تصنع محتواك</h1>
            <p className="pub-lead">تخيّل أن يكون لديك مساعد ذكي يعرف علامتك التجارية جيدًا؛ يفهم هويتها، وجمهورها، وطريقة تواصلها، وأهدافها، ويستطيع تحويل هذه المعرفة إلى محتوى احترافي ومتسق في كل مرة.</p>
            <p className="pub-sub">نحن لسنا أداة كتابة بالذكاء الاصطناعي، بل بيئة متكاملة تنتج محتوى يعكس هويتك الحقيقية، بدل نصوص عامة تصلح لأي علامة تجارية.</p>
            <div className="pub-hero-actions">
              <Link className="pub-btn pub-btn-primary pub-btn-lg" to="/auth?tab=signup">أنشئ مساحة عمل</Link>
              <Link className="pub-btn pub-btn-outline pub-btn-lg" to="/auth">تسجيل الدخول</Link>
            </div>
            <ul className="pub-audience" id="who">
              {audience.map(item => <li key={item}>{item}</li>)}
            </ul>
          </div>

          <div className="pub-visual">
            <div className="pub-visual-frame">
              <div className="pub-frame-top">
                <span>ملف العلامة التجارية · العلامة الرئيسية</span>
                <span className="pub-badge">إصدار ٣</span>
              </div>
              <div className="pub-app-card">
                <div className="pub-health">
                  <div className="pub-donut"><div><strong>٨٦٪</strong><small>مكتمل</small></div></div>
                  <div className="pub-health-copy">
                    <strong>جيد جدًا</strong>
                    <p>ملف العلامة يحتوي على معظم المعلومات الأساسية التي يحتاجها المحرك.</p>
                  </div>
                </div>
                <div className="pub-health-list">
                  <div><span><i className="pub-dot pub-dot-green" /> الهوية والتموضع</span><strong>مكتمل</strong></div>
                  <div><span><i className="pub-dot pub-dot-green" /> الجمهور المستهدف</span><strong>مكتمل</strong></div>
                  <div><span><i className="pub-dot pub-dot-amber" /> نبرة التواصل</span><strong>تحتاج مراجعة</strong></div>
                </div>
              </div>
            </div>
            <div className="pub-float">
              <span className="pub-float-icon"><Check size={16} strokeWidth={2.2} /></span>
              <span className="pub-float-copy">
                <strong>مسودة جاهزة للمراجعة</strong>
                <small>منشور حملة إطلاق المنتج · العلامة الرئيسية</small>
              </span>
              <span className="pub-badge pub-badge-info">بانتظار الاعتماد</span>
            </div>
          </div>
        </section>

        <section className="pub-section" id="how">
          <div className="pub-section-head">
            <h2>كيف تعمل المنصة؟</h2>
            <p>أربع خطوات تبدأ من علامتك التجارية، لا من صندوق كتابة فارغ.</p>
          </div>
          <div className="pub-steps">
            {steps.map(step => {
              const Icon = step.icon
              return <article className="pub-step" key={step.title}>
                <div className={`pub-step-icon ${step.tone}`}><Icon size={19} /></div>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            })}
          </div>
        </section>

        <section className="pub-difference" id="why">
          <div>
            <span className="pub-eyebrow"><Sun size={13} /> ما الذي يجعلها مختلفة؟</span>
            <h2>نقطة البداية هي الفرق.</h2>
          </div>
          <div>
            <blockquote>لا نبدأ بسؤال: ماذا تريد أن تكتب؟ <span>بل بسؤال أهم: من هي العلامة التجارية التي نكتب باسمها؟</span></blockquote>
            <p>النتيجة: محتوى أكثر اتساقًا، وعملية إنتاج أكثر تنظيمًا، واستفادة أذكى من الذكاء الاصطناعي، دون التضحية بهوية العلامة التجارية أو خصوصيتها.</p>
            <div className="pub-result">
              <i><Check size={11} strokeWidth={3} /></i>
              <span>كل محتوى يمر بمراجعة واعتماد قبل النشر، وملف العلامة لا يتغيّر بصمت.</span>
            </div>
          </div>
        </section>

        <section className="pub-closing">
          <h2>ابدأ بعلامة تجارية واحدة</h2>
          <p>أنشئ مساحة عملك، أضف علامتك الأولى، وابنِ ملفها المعرفي خطوة بخطوة. الباقي يأتي مع كل محتوى تنتجه.</p>
          <div className="pub-hero-actions">
            <Link className="pub-btn pub-btn-primary pub-btn-lg" to="/auth?tab=signup">أنشئ مساحة عمل</Link>
            <Link className="pub-btn pub-btn-outline pub-btn-lg" to="/auth">لديّ حساب — تسجيل الدخول</Link>
          </div>
        </section>
      </div>
    </main>

    <footer className="pub-footer">
      <div className="pub-wrap pub-footer-inner">
        <span className="pub-footer-brand">
          <span className="pub-logo"><BrandMark size={20} stroke={2.2} arm={7} /></span>
          سياق — منصة ذكاء العلامة وصناعة المحتوى
        </span>
        <span>© ٢٠٢٦ سياق. جميع الحقوق محفوظة.</span>
      </div>
    </footer>
  </div>
}
