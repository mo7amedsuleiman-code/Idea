import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarDays, Check, ChevronLeft, ChevronRight, LayoutGrid, Table2 } from 'lucide-react'
import { Badge } from '../components/ui/Badge'
import { SectionTitle } from '../components/ui/SectionTitle'
import { arabicDigits } from '../data/brand'
import { CONTENT_TYPES, statusLabel, statusTone, type PieceStatus } from '../data/content'
import { useBrandData } from './brand/store'
import { canApprove, canEditText, useCaps } from './team/caps'
import { PLATFORM_MARKS, markOf } from './calendar/platform-marks'

const WEEK = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة']
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
const STATUSES: PieceStatus[] = ['draft', 'review', 'approved']

// يوم بلا وقت: التاريخ المخزّن 'YYYY-MM-DD' بيتقارن كنص، فمفيش منطقة زمنية
// تغيّر اليوم اللي اختاره.
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const todayKey = dayKey(new Date())
// الأسبوع يبدأ بالسبت: getDay() بيرجّع الأحد ٠، فبنزح لقاعدة السبت.
const weekIndex = (d: Date) => (d.getDay() + 1) % 7

// تقويم المحتوى: جدول الشهر هو الافتراضي — كل صف قطعة موجودة فعلًا، وكل خانة
// بتتعدل في مكانها. عرض «شهر» بديل، ومن غير تمرير أفقي على الموبايل.
export function Calendar() {
  const store = useBrandData()
  const caps = useCaps()
  const navigate = useNavigate()
  const [cursor, setCursor] = useState(() => new Date())
  const [view, setView] = useState<'table' | 'month'>('table')
  const [showEmpty, setShowEmpty] = useState(false)
  const [picker, setPicker] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState('')

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`

  const byDay = useMemo(() => {
    const map: Record<string, typeof store.pieces> = {}
    store.pieces.forEach(piece => {
      if (!piece.scheduledAt) return
      map[piece.scheduledAt] = [...(map[piece.scheduledAt] || []), piece]
    })
    return map
  }, [store.pieces])

  const unscheduled = store.pieces.filter(piece => !piece.scheduledAt)
  const scheduledThisMonth = store.pieces.filter(piece => piece.scheduledAt && piece.scheduledAt.startsWith(monthPrefix)).length
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const canEdit = canEditText(caps)
  const mayApprove = canApprove(caps)

  const flash = () => { setSaved('saved'); window.setTimeout(() => setSaved(''), 1200) }
  const save = (id: string, patch: Parameters<typeof store.editRow>[1]) => { store.editRow(id, patch); flash() }

  const shift = (delta: number) => setCursor(new Date(year, month + delta, 1))

  // صفوف الجدول: كل يوم في الشهر، أو الأيام اللي فيها محتوى بس.
  const tableDays = useMemo(() => {
    const all = Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1))
    return showEmpty ? all : all.filter(d => (byDay[dayKey(d)] || []).length > 0)
  }, [year, month, daysInMonth, byDay, showEmpty])

  const weekNo = (date: Date) => {
    const first = new Date(year, month, 1)
    const offset = Math.floor((date.getDate() - 1 + weekIndex(first)) / 7) + 1
    return offset
  }

  // خلايا الشهر في عرض «شهر»
  const lead = weekIndex(new Date(year, month, 1))
  const cells: (Date | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1)),
  ]
  while (cells.length % 7 !== 0) cells.push(null)

  const platformsOf = (piece: { channels?: string[]; channelId: string }) => (piece.channels && piece.channels.length ? piece.channels : [piece.channelId])
  const togglePlatform = (piece: { id: string; channels?: string[]; channelId: string }, id: string) => {
    const current = platformsOf(piece)
    const next = current.includes(id) ? current.filter(x => x !== id) : [...current, id]
    save(piece.id, { channels: next.length ? next : [id] })
  }

  return <div className="generic-page">
    <div className="welcome-row">
      <div>
        <div className="eyebrow"><CalendarDays size={14} /> مساحة العمل</div>
        <h1>تقويم المحتوى</h1>
        <p>كل صف منشور موجود في مساحتك. عدّل المنصة والنوع والموضوع والبريف والحالة في مكانها.</p>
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
        <div className="calendar-tools">
          {saved && <span className="calendar-saved"><Check size={13} /> اتحفظ</span>}
          {view === 'table' && <label className="cap-choice"><input type="checkbox" checked={showEmpty} onChange={e => setShowEmpty(e.target.checked)} /> أظهر الأيام الفاضية</label>}
          <div className="seg-pair" role="group" aria-label="شكل التقويم">
            <button type="button" className={`seg-option ${view === 'table' ? 'is-active' : ''}`} onClick={() => setView('table')}><Table2 size={14} /> جدول</button>
            <button type="button" className={`seg-option ${view === 'month' ? 'is-active' : ''}`} onClick={() => setView('month')}><LayoutGrid size={14} /> شهر</button>
          </div>
        </div>
      </div>

      {view === 'table'
        ? (tableDays.length === 0
          ? <div className="tasks-empty" style={{ padding: '28px 8px', textAlign: 'center' }}>
            <CalendarDays size={18} />
            <p style={{ margin: '8px 0 0' }}>مفيش منشورات بمواعيد هذا الشهر.</p>
            <p className="muted-note" style={{ margin: '6px 0 0' }}>حدّد تاريخ النشر من الاستوديو أو من قايمة «من غير تاريخ نشر» تحت.</p>
          </div>
          : <div className="cal-table-wrap">
            <table className="cal-table">
              <thead>
                <tr>
                  <th>الأسبوع</th><th>التاريخ</th><th>اليوم</th><th>المنصات</th><th>نوع المحتوى</th><th>الموضوع / الكابشن</th><th>بريف المصمم</th><th>الحالة</th>
                </tr>
              </thead>
              <tbody>
                {tableDays.map(date => {
                  const key = dayKey(date)
                  const items = byDay[key] || []
                  const rows = items.length ? items : [null]
                  const week = weekNo(date)
                  const isToday = key === todayKey
                  return rows.map((piece, index) => <tr key={`${key}-${piece?.id || 'empty'}`} data-piece={piece?.id || ''} data-day={key} className={`${isToday ? 'is-today' : ''} ${week % 2 === 0 ? 'week-even' : ''}`}>
                    {index === 0 && <td className="cal-week" rowSpan={rows.length} data-label="الأسبوع">الأسبوع {arabicDigits(week)}</td>}
                    {index === 0 && <td className="cal-date" rowSpan={rows.length} data-label="التاريخ">
                      <strong>{arabicDigits(date.getDate())} {MONTHS[month]}</strong>
                      {isToday && <span className="cal-today-chip">اليوم</span>}
                    </td>}
                    {index === 0 && <td className="cal-day" rowSpan={rows.length} data-label="اليوم">{WEEK[weekIndex(date)]}</td>}

                    {!piece ? <>
                      <td data-label="المنصات" className="cal-muted">—</td>
                      <td data-label="نوع المحتوى" className="cal-muted">—</td>
                      <td data-label="الموضوع / الكابشن" className="cal-muted">مفيش منشور في اليوم ده. <button className="text-button" onClick={() => navigate('/content-studio')}>أنشئ منشورًا</button></td>
                      <td data-label="بريف المصمم" className="cal-muted">—</td>
                      <td data-label="الحالة" className="cal-muted">—</td>
                    </> : <>
                      <td data-label="المنصات">
                        <details className="cal-platforms">
                          <summary>{platformsOf(piece).map(id => {
                            const mark = markOf(id)
                            return <span className="mark" key={id} style={{ background: mark?.color || 'var(--surface-3)' }} title={mark?.label || id}>
                              {mark?.text ? <em style={{ color: mark.ink }}>{mark.text}</em>
                                : mark?.path ? <svg viewBox="0 0 24 24" width="13" height="13" aria-label={mark.label}><path d={mark.path} fill={mark.ink || '#fff'} /></svg>
                                  : <span className="mark-fallback">{id.slice(0, 2)}</span>}
                            </span>
                          })}</summary>
                          <div className="cal-platform-menu">
                            {PLATFORM_MARKS.map(mark => <label key={mark.id} className="cap-choice">
                              <input type="checkbox" disabled={!canEdit} checked={platformsOf(piece).includes(mark.id)} onChange={() => togglePlatform(piece, mark.id)} />
                              <span className="mark sm" style={{ background: mark.color }}>{mark.text ? <em style={{ color: mark.ink }}>{mark.text}</em> : mark.path ? <svg viewBox="0 0 24 24" width="10" height="10"><path d={mark.path} fill={mark.ink || '#fff'} /></svg> : null}</span>
                              {mark.label}
                            </label>)}
                          </div>
                        </details>
                      </td>
                      <td data-label="نوع المحتوى">
                        <select className="cal-select" disabled={!canEdit} value={piece.typeId} onChange={e => {
                          const next = CONTENT_TYPES.find(t => t.id === e.target.value)
                          save(piece.id, { typeId: e.target.value, typeLabel: next?.label || piece.typeLabel })
                        }}>
                          {CONTENT_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                        </select>
                      </td>
                      <td data-label="الموضوع / الكابشن">
                        <textarea
                          className="cal-text"
                          rows={2}
                          defaultValue={piece.title || piece.body.slice(0, 90)}
                          disabled={!canEdit}
                          onBlur={e => { const value = e.target.value.trim(); if (value !== (piece.title || piece.body.slice(0, 90))) save(piece.id, { title: value }) }}
                        />
                      </td>
                      <td data-label="بريف المصمم">
                        <textarea
                          className="cal-text"
                          rows={2}
                          defaultValue={piece.designerBrief || ''}
                          placeholder="إيه اللي التصميم محتاجه؟"
                          disabled={!canEdit}
                          onBlur={e => { const value = e.target.value.trim(); if (value !== (piece.designerBrief || '')) save(piece.id, { designerBrief: value }) }}
                        />
                      </td>
                      <td data-label="الحالة">
                        <select className="cal-select" value={piece.status} disabled={piece.status === 'approved' && !mayApprove} onChange={e => save(piece.id, { status: e.target.value as PieceStatus })}>
                          {STATUSES.map(state => <option key={state} value={state} disabled={state === 'approved' && !mayApprove}>{statusLabel[state]}</option>)}
                        </select>
                        <button className="text-button cal-open" onClick={() => navigate(`/content-studio/${piece.id}`)}>افتح</button>
                      </td>
                    </>}
                  </tr>)
                })}
              </tbody>
            </table>
          </div>)

        : <div className="calendar-grid" role="grid">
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
        </div>}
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
                  disabled={!canEdit}
                  title={canEdit ? undefined : 'محتاج صلاحية توليد أو مراجعة'}
                  value={picker[piece.id] || ''}
                  onChange={e => {
                    const value = e.target.value
                    setPicker(current => ({ ...current, [piece.id]: value }))
                    if (value) { store.schedulePiece(piece.id, value); flash() }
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
