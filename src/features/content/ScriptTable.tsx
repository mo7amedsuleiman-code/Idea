import { parseScript } from './script-docx'

// سكريبت الريل على الشاشة: عنوان ومدة، وبعده جدول مشاهد حقيقي بدل النص اللي
// فيه خطوط |. آخر صف هو الـCall to Action وبيبان مختلف. تحت الجدول Caption
// والهاشتاجات. على الموبايل الصف بيتحوّل بلوك بعناوين، فالقراءة تفضل واضحة.
export function ScriptTable({ text, title }: { text: string; title?: string }) {
  const { title: parsedTitle, duration, shots, tail } = parseScript(text)
  const hasTable = shots.length > 0
  // آخر صف هو اللي بيقفل الفيديو. بنعلّمه Call to Action بس لو كلامه فعلًا
  // بيطلب حركة من المتفرج، عشان ما نسميش لقطة عادية CTA.
  const closing = shots[shots.length - 1]
  const ctaIndex = closing && /اكتب|كومنت|لينك|فولو|شير|دوس|احجز|اطلب|زور|كلمنا|تواصل|سجّل|سجل/.test(closing.speech) ? shots.length - 1 : -1
  const isCta = (_shot: { speech: string }, index: number) => index === ctaIndex
  // الاستوديو بيعرض عنوان القطعة فوق الكارت أصلًا: بنشيله هنا بدل ما يتكرر،
  // والمدة تفضل ظاهرة.
  const parsed = title === undefined || parsedTitle.trim() !== title.trim()
  return <div className="script-card">
    <div className={`script-head ${parsed ? '' : 'is-duration-only'}`}>
      {parsed && <b>{parsedTitle || 'سكريبت ريل'}</b>}
      {duration && <span className="script-duration">{duration}</span>}
    </div>
    {hasTable && <div className="script-table-wrap">
      <table className="script-table">
        <thead>
          <tr>
            <th className="col-time">الثواني</th>
            <th>الكلام</th>
            <th className="col-screen">على الشاشة</th>
            <th className="col-shot">اللقطة</th>
          </tr>
        </thead>
        <tbody>
          {shots.map((shot, index) => <tr key={index} className={isCta(shot, index) ? 'is-cta' : ''}>
            <td className="col-time" data-label="الثواني">{shot.range}</td>
            <td data-label="الكلام">{shot.speech}</td>
            <td className="col-screen" data-label="على الشاشة">{shot.screen}</td>
            <td className="col-shot" data-label="اللقطة">{shot.shot}</td>
          </tr>)}
        </tbody>
      </table>
    </div>}
    {tail.length > 0 && <div className="script-tail">
      {tail.map((line, index) => {
        if (line.startsWith('#')) return <p key={index} className="script-tags">{line}</p>
        // «Caption: …» بنفصل اللابل عن النص، عشان العربي ياخد اتجاهه الطبيعي.
        const caption = /^caption\s*[:：]\s*/i.exec(line)
        return caption
          ? <p key={index}><span className="script-tail-label">Caption</span>{line.slice(caption[0].length)}</p>
          : <p key={index}>{line}</p>
      })}
    </div>}
  </div>
}
