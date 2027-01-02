// عرض الأشكال المولّدة: كل شكل بشكله، مش نص واحد بلوك واحد.
// الكاروسيل شرائح، البوستات بوستات، والمقال عنوان وعناوين فرعية وفقرات.

import { t as tr } from '../../i18n'
import { parseArticle, parseCarousel, parsePosts, shapeText, type DerivedOutput } from './derive'
import { downloadImage } from './image'
import { ScriptTable } from '../content/ScriptTable'

type SlideImageProps = {
  /** صور الشرائح المركّبة، مفتاحها رقم الشريحة (يبدأ من صفر). */
  slideImages?: Record<number, string>
  /** الشريحة اللي بتتصوّر دلوقتي. */
  slideBusy?: number | null
  /** زرار صورة لكل شريحة، لما الشاشة تقدر تولّد. */
  onSlideImage?: (slide: number) => void
  /** حذف صورة الشريحة من الشاشة. */
  onSlideRemove?: (slide: number) => void
}

export function ShapeView({ output, slideImages, slideBusy, onSlideImage, onSlideRemove }: { output: DerivedOutput } & SlideImageProps) {
  if (output.shape === 'carousel') {
    const { slides, caption } = parseCarousel(output.body)
    return <div className="shape-carousel">
      {slides.map((slide, position) => {
        const image = slideImages?.[position]
        return <article className={`shape-slide ${image ? 'has-image' : ''}`} key={`${slide.index}-${slide.heading}`}>
          <span className="shape-slide-num">{slide.index}</span>
          <div className="shape-slide-body">
            {image && <img className="shape-slide-image" src={image} alt={`صورة الشريحة ${slide.index}`} />}
            {slide.heading && <b>{slide.heading}</b>}
            {slide.body && <p>{slide.body}</p>}
            {onSlideImage && <div className="shape-slide-actions">
              <button type="button" className="tx-btn tx-btn-ghost" onClick={() => onSlideImage(position)} disabled={slideBusy != null}>
                {slideBusy === position ? 'بيتصوّر…' : image ? 'صورة تانية' : 'صورة'}
              </button>
              {image && <button type="button" className="tx-btn tx-btn-ghost" onClick={() => downloadImage(image, `siyaq-slide-${slide.index}.jpg`)}>{tr('تنزيل')}</button>}
              {image && onSlideRemove && <button type="button" className="tx-btn tx-btn-ghost" onClick={() => onSlideRemove(position)}>{tr('حذف الصورة')}</button>}
            </div>}
          </div>
        </article>
      })}
      {caption.length > 0 && <div className="shape-caption">
        {caption.map((line, i) => line.startsWith('#')
          ? <p key={i} className="shape-tags">{line}</p>
          : <p key={i}>{line}</p>)}
      </div>}
      {output.cta && <p className="shape-cta-line">{output.cta}</p>}
    </div>
  }

  // الريل سكريبت مش نص: جدول مشاهد، وعمود «اللي على الشاشة» جنب الكلام.
  if (output.shape === 'reel') {
    return <div className="shape-reel">
      <ScriptTable text={shapeText(output)} title={output.title} targetSeconds={output.targetSeconds} />
    </div>
  }

  if (output.shape === 'posts') {
    const posts = parsePosts(output.body)
    return <div className="shape-posts">
      {posts.map((post, i) => <article className="shape-post" key={i}>
        <span className="shape-post-num">بوست {i + 1}</span>
        <div className="shape-part"><span className="shape-label">Hook</span><p>{post.hook}</p></div>
        {post.body && <div className="shape-part"><span className="shape-label">{tr('النص')}</span><p>{post.body}</p></div>}
        {post.cta && <div className="shape-part is-cta"><span className="shape-label">Call to Action</span><p>{post.cta}</p></div>}
      </article>)}
    </div>
  }

  const { title, blocks } = parseArticle(output)
  return <div className="shape-article">
    {title && <h3>{title}</h3>}
    {blocks.map((block, i) => block.heading
      ? <h4 key={i}>{block.heading}</h4>
      : <p key={i}>{block.text}</p>)}
    {output.cta && <p className="shape-cta-line">{output.cta}</p>}
  </div>
}
