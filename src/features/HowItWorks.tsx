import { t as tr, num } from '../i18n'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Eye, ListChecks } from 'lucide-react'
import { SectionTitle } from '../components/ui/SectionTitle'
import { PublicFooter, PublicNav } from './public-chrome'
import { PRODUCT } from '../data/product'

// صفحة «كيف يعمل»: شرح المنتج بلغته — المحرك مش بيعرف حاجة عن السوق من دماغه،
// وكل اللي بيعرفه عن العلامة هو اللي التطبيق بيبعته له. مفيش هنا أي وعد خصوصية:
// إحنا بنشرح اللي بيتبعت واللي بيتفحص، وسايبين الوعود لمكانها.

// الخطوات الأربع اللي كانت في اللاندنج. بقت هنا، عشان الصفحة دي هي المصدر
// الوحيد لشرح «كيف يعمل»، واللاندنج بقى مدخل قصير بيوّدي عليها.
const STEPS: { title: string; body: string }[] = [
  { title: 'هوية العلامة', body: 'من أنت، ولمن تكتب، وما لا يُقال باسمك.' },
  { title: 'المعجم والنبرة', body: 'مفردات سوقك المعتمدة، وما يُمنع فيها.' },
  { title: 'الكتابة', body: 'نوع المحتوى أولًا، ثم نمط الكتابة، ثم النص.' },
  { title: 'المراجعة والاعتماد', body: 'لا يُنشر نص قبل اعتمادك، ويُحفظ مصدر كل تعديل.' },
]

const SENT: { title: string; body: string }[] = [
  { title: 'هوية العلامة', body: 'الاسم، القطاع، النبرة، القيود والكلمات الممنوعة.' },
  { title: 'نمط الكتابة', body: 'اللهجة، درجة الفصحى، الطول، طريقة الفتح والخِتام.' },
  { title: 'السوق', body: 'اسمه ولهجته، ومصطلحاته المعتمدة والمفردات اللي بيتجنبها.' },
  { title: 'شرائح الجمهور', body: 'الشرايح اللي كتبتها بنفسك في هوية علامتك، بكلامها.' },
  { title: 'أمثلة معتمدة من علامتك', body: 'منشورات اعتمدتها إنت، مختارة من بياناتك بحسب قربها من الطلب.' },
  { title: 'شكل النص', body: 'ريل، كاروسيل، مقال… وتعليمة الشكل اللي بتحدد التنظيم.' },
  { title: 'طلبك', body: 'اللي كتبته أو قلته، أو النص الجاهز في وضع التظبيط.' },
]

const CHECKS: { title: string; body: string }[] = [
  { title: 'أرقام مش في مصدرك', body: 'أي رقم في النص مش موجود في طلبك ولا في حقائق علامتك بيتعلم عليه.' },
  { title: 'كلمات ممنوعة', body: 'المفردات اللي وقفتها في هوية علامتك أو في سوقك.' },
  { title: 'لهجة تانية', body: 'مفردات من لهجة غير لهجة السوق المختارة.' },
  { title: 'الطول', body: 'نص أطول من المساحة اللي الشكل بيسمح بيها.' },
  { title: 'Hook و Call to Action', body: 'Hook طويل، أو آخر النص مفيهوش خطوة للقارئ.' },
]

// سطر الوعد بالخصوصية: مقفول عن قصد. إحنا على الطبقة المجانية عند مزوّد
// المحرك، والوعد ده ما ينفعش يتقال قبل الانتقال للطبقة المدفوعة. يوم التبديل
// بيتفتح بسطر واحد: enabled: true — وما بيتكتبش أي وعد قبله في أي شاشة.
export const PAID_TIER_PRIVACY_LINE = {
  enabled: false,
  text: 'بنستخدم الطبقة المدفوعة اللي ما بتستخدمش مدخلاتك للتدريب.',
}

/**
 * متن الصفحة. مصدر واحد بيتلبس في قوقعتين: قوقعة المساحة (/how-it-works)،
 * وقوقعة الموقع العام (/how) — عشان ما يبقاش فيه نسختين من نفس الشرح.
 * publicView بيغيّر أزرار آخر قسم بس: الزائر مالوش استوديو ولا هوية.
 */
export function HowItWorksBody({ publicView = false }: { publicView?: boolean }) {
  return <>
    <div className="welcome-row">
      <div>
        <div className="eyebrow">{tr('كيف يعمل')}</div>
        <h1>{tr('المحرك بيكتب من بياناتك، مش من معرفة عامة')}</h1>
        <p>{tr('المحرك ما يعرفش علامتك ولا سوقك ولا أسعارك. كل اللي بيعرفه عنك هو اللي التطبيق بيبعته له في الطلب — وده اللي بيخلي النص يشبه علامتك بدل ما يشبه أي حد.')}</p>
      </div>
    </div>

    <div className="how-sections">
    <section className="panel">
      <SectionTitle title={tr('من الفكرة إلى النشر في أربع خطوات')} subtitle={tr('لا تبدأ من صندوق فارغ: كل نص يخرج من هوية علامتك ومعجم سوقك.')} />
      <ol className="how-steps">
        {STEPS.map((step, index) => <li key={step.title}>
          <b>{num(index + 1)}</b>
          <div><strong>{tr(step.title)}</strong><span>{tr(step.body)}</span></div>
        </li>)}
      </ol>
    </section>

    <section className="panel">
      <SectionTitle title={tr('إيه اللي بيتبعت للمحرك في كل طلب')} subtitle={tr('دي كل المادة اللي بيتكتب منها النص. مفيش حاجة تانية.')} />
      <ul className="how-list">
        {SENT.map(item => <li key={item.title}>
          <strong>{tr(item.title)}</strong>
          <span>{tr(item.body)}</span>
        </li>)}
      </ul>
      <p className="muted-note">{tr('تقدر تشوف الرسالة نفسها قبل التوليد: في الاستوديو تحت «شوف اللي هيتبعت للمحرك» ← «معاينة بالحرف».')}</p>
    </section>

    <section className="panel">
      <SectionTitle title={tr('الأمثلة: الاسترجاع من بياناتك')} subtitle={tr('ده اللي بيخلي الأسلوب أسلوبك.')} />
      <p>{tr('قبل الكتابة، التطبيق بيختار من منشوراتك المعتمدة الأقرب للطلب — نفس النوع والشكل والسوق واللهجة — وبيبعتهم للمحرك كأمثلة أسلوب، مع تعليمة إنه يقلّد الإيقاع والطول والنبرة، وما ينسخش الكلمات ولا العروض ولا الأرقام ولا الأسماء.')}</p>
      <p>{tr('ولو ما كانش عندك ولا منشور معتمد، مفيش أمثلة بتتبعت خالص — مش بنخترع أمثلة من بره علامتك.')}</p>
    </section>

    <section className="panel">
      <SectionTitle title={tr('التقنية بالاسم: استرجاع (RAG) مش تدريب موديل')} subtitle={tr('الفرق بيفرق في اللي تتوقعه من النظام.')} />
      <p>{tr('إحنا')}<strong>{tr('مش بندرّب موديل')}</strong>{tr('على علامتك: مفيش تدريب دقيق (fine-tuning)، ومفيش موديل خاص لكل براند.')}</p>
      <p>{tr('مفيش موديل بيتدرّب على بياناتك: براندك بيتقرا مع كل طلب، ومش بيتحوّل لتدريب جوه الموديل.')}</p>
      <p>{tr('اللي بيحصل إن كل طلب بيتبني من الصفر: التطبيق بيختار أمثلة معتمدة من بيانات علامتك الأقرب للطلب، ومعاها الهوية والمصطلحات وشرائح الجمهور، وبيبعتهم مع الطلب نفسه للمحرك.')}</p>
      <p>{tr('النتيجة العملية: وزن المحرك ثابت ومش بيتغيّر بسببك. كل نص بيتكتب من المادة اللي اتبعتت في الطلب ده بس — امسح مرجع يختفي من أول طلب، ولو غيّرت هويتك أو أمثلتك النص الجاي بيتغيّر معاه من غير تدريب ولا انتظار.')}</p>
    </section>

    <section className="panel">
      <SectionTitle title={tr('الحقائق مش من عند المحرك')} subtitle={tr('اللي بيتقال عن منتجك لازم يكون جاي منك.')} />
      <p>{tr('الأسعار، المواعيد، الضمانات، أسماء المنتجات، أماكن الفروع: كلها بتوصل من حقائق علامتك أو من نص طلبك. المحرك ما بيعرفش سعرك ولا مواعيدك، ولو طلع برقم من عنده الفحص بيعلّم عليه.')}</p>
    </section>

    <section className="panel">
      <SectionTitle title={tr('الفحص بعد الكتابة')} subtitle={tr('ده كود في التطبيق، مش المحرك.')} />
      <p>{tr('بعد ما النص يوصل، التطبيق بيفحصه بنفسه وبيعلّم على اللي بيحتاج مراجعة:')}</p>
      <ul className="how-list">
        {CHECKS.map(item => <li key={item.title}>
          <strong><ListChecks size={13} /> {tr(item.title)}</strong>
          <span>{tr(item.body)}</span>
        </li>)}
      </ul>
    </section>

    <section className="panel">
      <SectionTitle title={tr('وضع التظبيط')} subtitle={tr('لما يكون عندك نص جاهز.')} />
      <p>{tr('لو النص مكتوب خلاص، هو الأساس: المحرك بيعيد صياغته بصوت العلامة ولهجة سوقها وجمهورها، بنفس المعنى والحقائق والأرقام، ويفضل في نفس الحجم تقريبًا — مش بيقصّر مقال ولا بيطوّل ستوري.')}</p>
    </section>

    <section className="panel">
      <SectionTitle title={tr('الحدود')} subtitle={tr('بصراحة، عشان تعرف إيه اللي تتوقعه.')} />
      <ul className="how-limits">
        <li>{tr('علامتك وقطعك محفوظة في حسابك، ومحدش بيشوفها غيرك — الأدمن بيشوف الطلبات اللي تبعتهالنا بس.')}</li>
        <li>{tr('النص بيتكتب عند مزوّد المحرك، والناتج بيتراجع قبل النشر.')}</li>
        {PAID_TIER_PRIVACY_LINE.enabled && <li>{tr(PAID_TIER_PRIVACY_LINE.text)}</li>}
      </ul>
      <div className="how-actions">
        {publicView
          ? <>
              <Link className="button button-primary" to="/auth?tab=signup">{tr('إنشاء حساب')}</Link>
              <Link className="button button-outline" to="/auth?tab=signin"><Eye size={15} />{tr('تسجيل الدخول')}</Link>
              <Link className="link-button" to="/"><CheckCircle2 size={13} />{tr('الرئيسية')}<ArrowLeft size={13} /></Link>
            </>
          : <>
              <Link className="button button-primary" to="/content-studio">{tr('ابدأ طلب من الاستوديو')}</Link>
              <Link className="button button-outline" to="/brand-intelligence"><Eye size={15} />{tr('راجع هوية علامتك')}</Link>
              <Link className="link-button" to="/dashboard"><CheckCircle2 size={13} />{tr('الرئيسية')}<ArrowLeft size={13} /></Link>
            </>}
      </div>
    </section>
    </div>
  </>
}

/** في المساحة: نفس المتن جوه قوقعة التطبيق. */
export function HowItWorks() {
  return <div className="content-page"><HowItWorksBody /></div>
}

/** على الموقع العام: نفس المتن جوه قوقعة اللاندنج، وبيقرا من غير حساب. */
export function PublicHowItWorks() {
  useEffect(() => {
    document.title = `${PRODUCT.name}: كيف يعمل`
    return () => { document.title = PRODUCT.title }
  }, [])
  return <div className="pub-page pub-inner">
    <PublicNav />
    <main className="pub-inner-main">
      <div className="pub-wrap pub-how">
        <HowItWorksBody publicView />
      </div>
    </main>
    <PublicFooter />
  </div>
}
