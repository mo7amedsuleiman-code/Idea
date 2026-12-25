import { PRODUCT } from '../data/product'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Compass } from 'lucide-react'
import { PublicFooter, PublicNav } from './public-chrome'
import '../styles/public.css'

// Its own page: the home page carries the pitch, this carries the argument.
export function Vision() {
  useEffect(() => {
    document.title = `${PRODUCT.name}: رؤيتنا`
    return () => { document.title = PRODUCT.title }
  }, [])
  return <div className="pub-page pub-inner">
    <PublicNav />
    <main className="pub-inner-main">
      <div className="pub-wrap">
        <div className="pub-inner-head">
          <span className="pub-eyebrow"><Compass size={13} /> رؤيتنا</span>
          <h1 className="pub-inner-title">الهوية لا يصنعها <bdi>prompt</bdi></h1>
        </div>
        <div className="pub-vision">
          <p>صار كل من يملك حاسوبًا قادرًا على كتابة أي شيء. والنتيجة أن الشركات بدأت تتحدث بالكلمات نفسها، والنبرة نفسها، والتراكيب نفسها. المحتوى صار مصنوعًا، لا مكتوبًا.</p>
          <p>الهوية ليست جملة تُلصق في أول الطلب. ليست «اكتب بأسلوب ودود»، ولا «تحدث كخبير». الهوية هي الكلمات التي تستخدمها شركتك، والكلمات التي ترفضها، والنبرة التي يعرفها عملاؤك، والمصطلح الذي تقوله بطريقتك أنت. هذا لا يخرج من نموذج عام، ولا من <bdi>prompt</bdi> واحد.</p>
          <p>لذلك نبني لكل شركة طبقة هويتها أولًا: معجمها، ونبرتها، وأنواع محتواها. ثم يكتب الذكاء الاصطناعي، لكن بلسان الشركة لا بلسان الآلة.</p>
          <ol className="pub-vision-list">
            <li><b><i>١</i>المعجم</b><span>لكل شركة كلماتها. «خصم» عند شركة، و«تخفيض» عند أخرى.</span></li>
            <li><b><i>٢</i>النبرة</b><span>محلية أصيلة أو مؤسسية. تختار، ونلتزم.</span></li>
            <li><b><i>٣</i>نوع المحتوى</b><span>سوشيال ميديا، محتوى مؤسسي، رد على عميل. ولكل نوع قواعده.</span></li>
          </ol>
          <p className="pub-vision-close">الهدف أن لا يشعر القارئ أن النص كُتب بآلة، بل أنه من شركة تعرف نفسها.</p>
        </div>
        <Link className="pub-back" to="/"><ArrowRight size={15} /> العودة إلى الصفحة الرئيسية</Link>
      </div>
    </main>
    <PublicFooter />
  </div>
}
