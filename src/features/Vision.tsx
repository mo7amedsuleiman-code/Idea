import { t as tr } from '../i18n'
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
          <span className="pub-eyebrow"><Compass size={13} />{tr('رؤيتنا')}</span>
          <h1 className="pub-inner-title">{tr('الهوية لا يصنعها')}<bdi>prompt</bdi></h1>
        </div>
        <div className="pub-vision">
          <p>{tr('صار كل من يملك حاسوبًا قادرًا على كتابة أي شيء. والنتيجة أن الشركات بدأت تتحدث بالكلمات نفسها، والنبرة نفسها، والتراكيب نفسها. المحتوى صار مصنوعًا، لا مكتوبًا.')}</p>
          <p>{tr('الهوية ليست جملة تُلصق في أول الطلب. ليست «اكتب بأسلوب ودود»، ولا «تحدث كخبير». الهوية هي الكلمات التي تستخدمها شركتك، والكلمات التي ترفضها، والنبرة التي يعرفها عملاؤك، والمصطلح الذي تقوله بطريقتك أنت. هذا لا يخرج من نموذج عام، ولا من')}<bdi>prompt</bdi>{tr('واحد.')}</p>
          <p>{tr('لذلك نبني لكل شركة طبقة هويتها أولًا: معجمها، ونبرتها، وأنواع محتواها. ثم يكتب الذكاء الاصطناعي، لكن بلسان الشركة لا بلسان الآلة.')}</p>
          <ol className="pub-vision-list">
            <li><b><i>{tr('١')}</i>{tr('المعجم')}</b><span>{tr('لكل شركة كلماتها. «خصم» عند شركة، و«تخفيض» عند أخرى.')}</span></li>
            <li><b><i>{tr('٢')}</i>{tr('النبرة')}</b><span>{tr('محلية أصيلة أو مؤسسية. تختار، ونلتزم.')}</span></li>
            <li><b><i>{tr('٣')}</i>{tr('نوع المحتوى')}</b><span>{tr('سوشيال ميديا، محتوى مؤسسي، رد على عميل. ولكل نوع قواعده.')}</span></li>
          </ol>
          <p className="pub-vision-close">{tr('الهدف أن لا يشعر القارئ أن النص كُتب بآلة، بل أنه من شركة تعرف نفسها.')}</p>
        </div>
        <Link className="pub-back" to="/"><ArrowRight size={15} />{tr('العودة إلى الصفحة الرئيسية')}</Link>
      </div>
    </main>
    <PublicFooter />
  </div>
}
