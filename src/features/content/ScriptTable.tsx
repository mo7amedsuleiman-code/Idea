import { clockOf, parseScript } from './script-docx'

// سكريبت الريل على الشاشة: عنوان ومدة، وبعده جدول مشاهد حقيقي بدل النص اللي
// فيه خطوط |. آخر صف هو الـCall to Action وبيبان مختلف. تحت الجدول Caption
// والهاشتاجات. على الموبايل الصف بيتحوّل بلوك بعناوين، فالقراءة تفضل واضحة.
export function ScriptTable({ text, title, targetSeconds }: { text: string; title?: string; targetSeconds?: number }) {
  const { title: parsedTitle, duration, shots, tail, totalSeconds } = parseScript(text)
  const hasTable = shots.length > 0
  // آخر صف هو اللي بيقفل الفيديو. بنعلّمه Call to Action بس لو كلامه فعلًا
  // بيطلب حركة من المتفرج، عشان ما نسميش لقطة عادية CTA.
  const closing = shots[shots.length - 1]
  const ctaIndex = closing && /اكتب|كومنت|لينك|فولو|شير|دوس|احجز|اطلب|زور|كلمنا|تواصل|سجّل|سجل/.test(closing.speech) ? shots.length - 1 : -1
  const isCta = (_shot: { speech: string }, index: number) => index === ctaIndex
  // الاستوديو بيعرض عنوان القطعة فوق الكارت أصلًا: بنشيله هنا بدل ما يتكرر،
  // والمدة تفضل ظاهرة.
  const parsed = title === undefined || parsedTitle.trim() !== title.trim()
  // الرقم المعروض محسوب من صفوف الجدول. جملة المحرك عن المدة بتتعرض بس لو
  // المدى مش مقروء، وبتتكتب صريحة إنها من المحرك.
  const shown = totalSeconds > 0 ? clockOf(totalSeconds) : ''
  const drift = targetSeconds && totalSeconds > 0 ? Math.abs(totalSeconds - targetSeconds) : 0
  const drifted = !!targetSeconds && totalSeconds > 0 && drift > Math.max(10, Math.round(targetSeconds * 0.2))
  return <div className="script-card">
    <div className={`script-head ${parsed ? '' : 'is-duration-only'}`}>
      {parsed && <b>{parsedTitle || 'سكريبت ريل'}</b>}
      {shown
        ? <span className="script-duration">{shown}{shots.length ? ` · ${shots.length} لقطات` : ''}</span>
        : hasTable
          ? <span className="script-duration is-missing">مدة غير محسوبة</span>
          : duration && <span className="script-duration">{duration} (من المحرك)</span>}
      {drifted && <span className="script-drift">المستهدف {clockOf(targetSeconds!)}</span>}
    </div>
    {hasTable && totalSeconds === 0 && <p className="script-warn">
      عمود «الثواني» فاضي أو مش مقروء في اللقطات، فمش قادرين نحسب المدة من الجدول
      {duration ? ` — والمحرك كتب «${duration}» في سطره، وده مش محسوب من اللقطات` : ''}. أعد التوليد عشان تطلع بالمدد.
    </p>}
    {drifted && <p className="script-warn">
      المدة المحسوبة {clockOf(totalSeconds)} والمستهدف {clockOf(targetSeconds!)} — أعد التوليد أو قسّم اللقطات على الطول المستهدف.
    </p>}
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
