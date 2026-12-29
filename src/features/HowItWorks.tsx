import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Eye, ListChecks, Sparkles } from 'lucide-react'
import { SectionTitle } from '../components/ui/SectionTitle'

// صفحة «كيف يعمل»: شرح المنتج بلغته — المحرك مش بيعرف حاجة عن السوق من دماغه،
// وكل اللي بيعرفه عن العلامة هو اللي التطبيق بيبعته له. مفيش هنا أي وعد خصوصية:
// إحنا بنشرح اللي بيتبعت واللي بيتفحص، وسايبين الوعود لمكانها.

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

export function HowItWorks() {
  return <div className="content-page">
    <div className="welcome-row">
      <div>
        <div className="eyebrow"><Sparkles size={14} /> كيف يعمل</div>
        <h1>المحرك بيكتب من بياناتك، مش من معرفة عامة</h1>
        <p>المحرك ما يعرفش علامتك ولا سوقك ولا أسعارك. كل اللي بيعرفه عنك هو اللي التطبيق بيبعته له في الطلب — وده اللي بيخلي النص يشبه علامتك بدل ما يشبه أي حد.</p>
      </div>
    </div>

    <div className="how-sections">
    <section className="panel">
      <SectionTitle title="إيه اللي بيتبعت للمحرك في كل طلب" subtitle="دي كل المادة اللي بيتكتب منها النص. مفيش حاجة تانية." />
      <ul className="how-list">
        {SENT.map(item => <li key={item.title}>
          <strong>{item.title}</strong>
          <span>{item.body}</span>
        </li>)}
      </ul>
      <p className="muted-note">تقدر تشوف الرسالة نفسها قبل التوليد: في الاستوديو تحت «شوف اللي هيتبعت للمحرك» ← «معاينة بالحرف».</p>
    </section>

    <section className="panel">
      <SectionTitle title="الأمثلة: الاسترجاع من بياناتك" subtitle="ده اللي بيخلي الأسلوب أسلوبك." />
      <p>قبل الكتابة، التطبيق بيختار من منشوراتك المعتمدة الأقرب للطلب — نفس النوع والشكل والسوق واللهجة — وبيبعتهم للمحرك كأمثلة أسلوب، مع تعليمة إنه يقلّد الإيقاع والطول والنبرة، وما ينسخش الكلمات ولا العروض ولا الأرقام ولا الأسماء.</p>
      <p>ولو ما كانش عندك ولا منشور معتمد، مفيش أمثلة بتتبعت خالص — مش بنخترع أمثلة من بره علامتك.</p>
    </section>

    <section className="panel">
      <SectionTitle title="الحقائق مش من عند المحرك" subtitle="اللي بيتقال عن منتجك لازم يكون جاي منك." />
      <p>الأسعار، المواعيد، الضمانات، أسماء المنتجات، أماكن الفروع: كلها بتوصل من حقائق علامتك أو من نص طلبك. المحرك ما بيعرفش سعرك ولا مواعيدك، ولو طلع برقم من عنده الفحص بيعلّم عليه.</p>
    </section>

    <section className="panel">
      <SectionTitle title="الفحص بعد الكتابة" subtitle="ده كود في التطبيق، مش المحرك." />
      <p>بعد ما النص يوصل، التطبيق بيفحصه بنفسه وبيعلّم على اللي بيحتاج مراجعة:</p>
      <ul className="how-list">
        {CHECKS.map(item => <li key={item.title}>
          <strong><ListChecks size={13} /> {item.title}</strong>
          <span>{item.body}</span>
        </li>)}
      </ul>
    </section>

    <section className="panel">
      <SectionTitle title="وضع التظبيط" subtitle="لما يكون عندك نص جاهز." />
      <p>لو النص مكتوب خلاص، هو الأساس: المحرك بيعيد صياغته بصوت العلامة ولهجة سوقها وجمهورها، بنفس المعنى والحقائق والأرقام، ويفضل في نفس الحجم تقريبًا — مش بيقصّر مقال ولا بيطوّل ستوري.</p>
    </section>

    <section className="panel">
      <SectionTitle title="الحدود" subtitle="بصراحة، عشان تعرف إيه اللي تتوقعه." />
      <ul className="how-limits">
        <li>علامتك وقطعك محفوظة في حسابك، ومحدش بيشوفها غيرك — الأدمن بيشوف الطلبات اللي تبعتهالنا بس.</li>
        <li>النص بيتكتب عند مزوّد المحرك، والناتج بيتراجع قبل النشر.</li>
        {PAID_TIER_PRIVACY_LINE.enabled && <li>{PAID_TIER_PRIVACY_LINE.text}</li>}
      </ul>
      <div className="how-actions">
        <Link className="button button-primary" to="/content-studio"><Sparkles size={15} /> ابدأ طلب من الاستوديو</Link>
        <Link className="button button-outline" to="/brand-intelligence"><Eye size={15} /> راجع هوية علامتك</Link>
        <Link className="link-button" to="/dashboard"><CheckCircle2 size={13} /> الرئيسية <ArrowLeft size={13} /></Link>
      </div>
    </section>
    </div>
  </div>
}
