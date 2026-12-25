import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { Badge } from '../components/ui/Badge'
import { SectionTitle } from '../components/ui/SectionTitle'
import { arabicDigits } from '../data/brand'
import { statusLabel, statusTone } from '../data/content'
import { useBrandData } from './brand/store'
import { canEditText, useCaps } from './team/caps'

const WEEK = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة']
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']

// يوم بلا وقت: التاريخ المخزّن 'YYYY-MM-DD' بيتقارن كنص، فمفيش منطقة زمنية
// تغيّر اليوم اللي اختاره.
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const todayKey = dayKey(new Date())

// تقويم المحتوى: الشهر كله من تواريخ النشر المخططة على المنشورات نفسها.
// مفيش منشور مخترع هنا، والمنشور اللي لسه من غير تاريخ ظاهر في قايمة تحته.
export function Calendar() {
  const store = useBrandData()
  const caps = useCaps()
  const navigate = useNavigate()
  const [cursor, setCursor] = useState(() => new Date())
  const [picker, setPicker] = useState<Record<string, string>>({})

  const year = cursor.getFullYear()
  const month = cursor.getMonth()

  const byDay = useMemo(() => {
    const map: Record<string, typeof store.pieces> = {}
    store.pieces.forEach(piece => {
      if (!piece.scheduledAt) return
      map[piece.scheduledAt] = [...(map[piece.scheduledAt] || []), piece]
    })
    return map
  }, [store.pieces])

  const unscheduled = store.pieces.filter(piece => !piece.scheduledAt)
  const scheduledThisMonth = store.pieces.filter(piece => piece.scheduledAt && piece.scheduledAt.startsWith(`${year}-${String(month + 1).padStart(2, '0')}`)).length

  const first = new Date(year, month, 1)
  const lead = (first.getDay() + 1) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells: (Date | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1)),
  ]
  while (cells.length % 7 !== 0) cells.push(null)

  const shift = (delta: number) => setCursor(new Date(year, month + delta, 1))

  return <div className="generic-page">
    <div className="welcome-row">
      <div>
        <div className="eyebrow"><CalendarDays size={14} /> مساحة العمل</div>
        <h1>تقويم المحتوى</h1>
        <p>الشهر كله في شاشة واحدة: كل منشور على يوم نشره المخطط. التاريخ بيتحدد من هنا أو من الاستوديو.</p>
      </div>
      <Badge tone={scheduledThisMonth ? 'info' : 'neutral'}>{scheduledThisMonth ? `${arabicDigits(scheduledThisMonth)} منشور هذا الشهر` : 'مفيش مواعيد هذا الشهر'}</Badge>
    </div>

    <section className="panel">
      <div className="calendar-head">
        <div className="calendar-nav">
          <button className="icon-button" aria-label="الشهر السابق" onClick={() => shift(-1)}><ChevronRight size={17} /></button>
          <strong>{MONTHS[month]} {arabicDigits(year)}</strong>
          <button className="icon-button" aria-label="الشهر التالي" onClick={() => shift(1)}><ChevronLeft size={17} /></button>
        </div>
        <button className="button button-outline button-small" onClick={() => setCursor(new Date())}>الشهر الحالي</button>
      </div>

      <div className="calendar-grid" role="grid">
        {WEEK.map(day => <div className="calendar-weekday" key={day} role="columnheader">{day}</div>)}
        {cells.map((date, index) => {
          if (!date) return <div className="calendar-cell empty" key={`e${index}`} />
          const key = dayKey(date)
          const items = byDay[key] || []
          return <div className={`calendar-cell ${key === todayKey ? 'today' : ''}`} key={key} role="gridcell">
            <span className="calendar-day">{arabicDigits(date.getDate())}</span>
            {items.map(piece => <button
              key={piece.id}
              className={`calendar-chip ${piece.status}`}
              title={`${piece.title || 'بدون عنوان'} · ${statusLabel[piece.status]}`}
              onClick={() => navigate(`/content-studio/${piece.id}`)}
            >{piece.title || 'بدون عنوان'}</button>)}
          </div>
        })}
      </div>
    </section>

    <section className="panel table-panel">
      <SectionTitle
        title="من غير تاريخ نشر"
        subtitle={unscheduled.length ? `${arabicDigits(unscheduled.length)} منشور محتاج يوم` : 'كل المنشورات ليها تاريخ.'}
      />
      {unscheduled.length === 0
        ? <p className="muted-note" style={{ padding: '12px 0' }}>مفيش منشورات من غير تاريخ.</p>
        : <div className="responsive-table">
          <table>
            <thead><tr><th>المنشور</th><th>الحالة</th><th>تاريخ النشر المخطط</th><th></th></tr></thead>
            <tbody>
              {unscheduled.map(piece => <tr key={piece.id}>
                <td><strong>{piece.title || 'بدون عنوان'}</strong><br /><small className="muted-note">{piece.typeLabel} · {piece.marketName}</small></td>
                <td><Badge tone={statusTone[piece.status]}>{statusLabel[piece.status]}</Badge></td>
                <td><input
                  type="date"
                  className="calendar-date"
                  disabled={!canEditText(caps)}
                  title={canEditText(caps) ? undefined : 'محتاج صلاحية توليد أو مراجعة'}
                  value={picker[piece.id] || ''}
                  onChange={e => {
                    const value = e.target.value
                    setPicker(current => ({ ...current, [piece.id]: value }))
                    if (value) store.schedulePiece(piece.id, value)
                  }}
                /></td>
                <td><button className="button button-outline button-small" onClick={() => navigate(`/content-studio/${piece.id}`)}>افتح</button></td>
              </tr>)}
            </tbody>
          </table>
        </div>}
    </section>
  </div>
}
