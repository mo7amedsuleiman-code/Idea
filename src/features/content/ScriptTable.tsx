import { t, tf, num , tn } from '../../i18n'
import { clockOf, parseScript } from './script-docx'

type CellColumn = 'screen' | 'shot'

// سكريبت الريل على الشاشة: عنوان ومدة، وبعده جدول مشاهد حقيقي بدل النص اللي
// فيه خطوط |. آخر صف هو الـCall to Action وبيبان مختلف. تحت الجدول Caption
// والهاشتاجات. على الموبايل الصف بيتحوّل بلوك بعناوين، فالقراءة تفضل واضحة.
//
// لما onCell يتبعت، عمودين بس بيتعدّلوا: «على الشاشة» و«اللقطة». «الكلام»
// بيفضل مقروء بس — ده اللي بيتقال في الفيديو، ومش بيتغيّر من الشاشة.
export function ScriptTable({ text, title, targetSeconds, onCell, lockedNote }: {
  text: string
  title?: string
  targetSeconds?: number
  onCell?: (index: number, column: CellColumn, value: string) => void
  /** سبب إن «الكلام» مقفول — بيتكتب تحت الجدول مرة واحدة. */
  lockedNote?: string
}) {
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
  // مفيش عنوان في النص (زي سكريبت التفريغ، اللي عنوانه فوق الكارت): بنعرض
  // المدة بس بدل ما نكتب عنوان عام.
  const showTitle = parsed && !!parsedTitle.trim()
  // الرقم المعروض محسوب من صفوف الجدول. جملة المحرك عن المدة بتتعرض بس لو
  // المدى مش مقروء، وبتتكتب صريحة إنها من المحرك.
  const shown = totalSeconds > 0 ? clockOf(totalSeconds) : ''
  const drift = targetSeconds && totalSeconds > 0 ? Math.abs(totalSeconds - targetSeconds) : 0
  const drifted = !!targetSeconds && totalSeconds > 0 && drift > Math.max(10, Math.round(targetSeconds * 0.2))
  // خلية قابلة للتعديل: ارتفاعها بيمشي مع طول النص، فالسطر الطويل ما يتقصّش.
  const editableCell = (index: number, column: CellColumn, value: string, className: string, label: string) => (
    <td className={className} data-label={label}>
      <textarea
        className="script-cell-input"
        rows={Math.min(8, Math.max(1, Math.ceil(String(value || '').length / 24)))}
        value={value}
        aria-label={`${label} — لقطة ${index + 1}`}
        onChange={event => onCell?.(index, column, event.target.value)}
      />
    </td>
  )
  return <div className="script-card">
    <div className={`script-head ${showTitle ? '' : 'is-duration-only'}`}>
      {showTitle && <b>{parsedTitle}</b>}
      {shown
        ? <span className="script-duration">{shown}{shots.length ? ` · ${tn(shots.length, 'لقطة واحدة', '{n} لقطات')}` : ''}</span>
        : hasTable
          ? <span className="script-duration is-missing">{t('مدة غير محسوبة')}</span>
          : duration && <span className="script-duration">{tf('{d} (من المحرك)', { d: duration })}</span>}
      {drifted && <span className="script-drift">{tf('المستهدف {v}', { v: clockOf(targetSeconds!) })}</span>}
    </div>
    {hasTable && totalSeconds === 0 && <p className="script-warn">
      عمود «الثواني» فاضي أو مش مقروء في اللقطات، فمش قادرين نحسب المدة من الجدول
      {duration ? ` — والمحرك كتب «${duration}» في سطره، وده مش محسوب من اللقطات` : ''}. أعد التوليد عشان تطلع بالمدد.
    </p>}
    {drifted && <p className="script-warn">
      المدة المحسوبة {clockOf(totalSeconds)} والمستهدف {clockOf(targetSeconds!)} — أعد التوليد أو قسّم اللقطات على الطول المستهدف.
    </p>}
    {hasTable && onCell && lockedNote && <p className="script-lock-note">{lockedNote}</p>}
    {hasTable && <div className="script-table-wrap">
      <table className={`script-table${onCell ? ' is-editing' : ''}`}>
        {/* في وضع التعديل الأعمدة بتتقاس بالنسب، فالجدول بيدخل في عرض الكارت
            من غير سكرول، والخانتين اللي بيتعدّلوا بياخدوا مساحتهم. */}
        {onCell && <colgroup>
          <col className="col-time" />
          <col />
          <col className="col-screen" />
          <col className="col-shot" />
        </colgroup>}
        <thead>
          <tr>
            <th className="col-time">{t('الثواني')}</th>
            <th>{t('الكلام')}</th>
            <th className="col-screen">{t('على الشاشة')}</th>
            <th className="col-shot">{t('اللقطة')}</th>
          </tr>
        </thead>
        <tbody>
          {shots.map((shot, index) => <tr key={index} className={isCta(shot, index) ? 'is-cta' : ''}>
            <td className="col-time" data-label={t('الثواني')}>{shot.range}</td>
            <td data-label={t('الكلام')}>{shot.speech}</td>
            {onCell
              ? editableCell(index, 'screen', shot.screen, 'col-screen', t('على الشاشة'))
              : <td className="col-screen" data-label={t('على الشاشة')}>{shot.screen}</td>}
            {onCell
              ? editableCell(index, 'shot', shot.shot, 'col-shot', t('اللقطة'))
              : <td className="col-shot" data-label={t('اللقطة')}>{shot.shot}</td>}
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
