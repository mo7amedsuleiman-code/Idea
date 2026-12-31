import { Fragment, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarDays, Check, ChevronLeft, ChevronRight, Library, Plus, Send } from 'lucide-react'
import { Badge } from '../components/ui/Badge'
import { SectionTitle } from '../components/ui/SectionTitle'
import { arabicDigits } from '../data/brand'
import { CONTENT_TYPES, PIECE_STATUSES, isApproved, statusLabel, statusTone, type PieceStatus } from '../data/content'
import { useBrandData } from './brand/store'
import { useSession } from '../lib/session'
import { getImage, listImages, type LibraryImage } from '../lib/images'
import { canApprove, canEditText, useCaps } from './team/caps'
import { PLATFORM_MARKS, markOf } from './calendar/platform-marks'
import { DismissableDetails, PickerMenu } from './calendar/menus'
import './content/library-images.css'

// شريط الحالة على حرف الصف: لون واحد لكل حالة.
const statusBar: Record<PieceStatus, string> = {
  idea: 'var(--subtle)',
  draft: 'var(--warning)',
  review: 'var(--warning)',
  in_progress: 'var(--primary)',
  published: 'var(--success)',
}

const WEEK = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة']
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
const ORDINALS = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس']
// ساعات النشر بنصف ساعة، بالعربي: «٩:٣٠ ص». الساعة اللي مش على النصف بتتضاف
// كخيار لوحدها لو كانت محفوظة قبل كده.
const TIME_SLOTS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
const timeLabel = (value: string) => {
  const [hours, minutes] = value.split(':').map(Number)
  const suffix = hours < 12 ? 'ص' : 'م'
  const hour = hours % 12 === 0 ? 12 : hours % 12
  return `${arabicDigits(hour)}:${arabicDigits(String(minutes).padStart(2, '0'))} ${suffix}`
}

// يوم بلا وقت: التاريخ المخزّن 'YYYY-MM-DD' بيتقارن كنص، فمفيش منطقة زمنية
// تغيّر اليوم اللي اختاره.
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const todayKey = dayKey(new Date())
// الأسبوع يبدأ بالسبت: getDay() بيرجّع الأحد ٠، فبنزح لقاعدة السبت.
const weekIndex = (d: Date) => (d.getDay() + 1) % 7

// تقويم المحتوى: الشهر كله جدول، كل يوم صف، وكل خانة بتتعدل في مكانها.
// الصفوف قطع موجودة فعلًا؛ اليوم الفاضي بياخد قطعة من المكتبة، مش بينشئ واحدة.
export function Calendar() {
  const store = useBrandData()
  const caps = useCaps()
  const navigate = useNavigate()
  const [cursor, setCursor] = useState(() => new Date())
  const [picker, setPicker] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState('')
  const [removing, setRemoving] = useState('')
  // الصفوف المضغوطة: صف واحد بس مفتوح في المرة، ويفضل مفتوح بعد التعديل.
  const [openRow, setOpenRow] = useState('')
  // صور المكتبة: نفس المنتقي، وبيظهر منها ثامبنيل. اختيار صورة لوحده = يوم
  // صورة بس، واختيارها مع قطعة = نص وصورة في نفس اليوم.
  const { token, activeWorkspace } = useSession()
  const workspaceId = activeWorkspace?.id || ''
  const [images, setImages] = useState<LibraryImage[]>([])
  const [thumbs, setThumbs] = useState<Record<string, string>>({})

  const loadImages = async () => {
    if (!token || !workspaceId || images.length) return
    try {
      const res = await listImages(token, workspaceId)
      setImages(Array.isArray(res?.images) ? res.images : [])
    } catch { /* القايمة النصية لسه شغالة حتى لو الصور ما جاتش */ }
  }

  // كل صورة مربوطة بيوم في الشهر بنجيب ثامبنيلها عشان تبان في الخانة.
  const linkedImageIds = Array.from(new Set(store.pieces.map(piece => piece.imageId).filter(Boolean) as string[]))
  useEffect(() => { for (const id of linkedImageIds.slice(0, 60)) void loadThumb(id) }, [linkedImageIds.join(',')])

  const loadThumb = async (id: string) => {
    if (!token || !workspaceId || thumbs[id]) return
    try {
      const res = await getImage(token, workspaceId, id)
      if (res?.image?.data) setThumbs(current => ({ ...current, [id]: res.image!.data }))
    } catch { /* صورة واحدة مش مشكلة */ }
  }

  // صورة على يوم فاضي: بنعمل قطعة بالعنوان بتاع الصورة وبنربطها.
  const scheduleImageOnly = (image: LibraryImage, day: string) => {
    const piece = store.addManualPiece({ title: image.title || 'صورة من المكتبة', body: '', channels: ['instagram'], typeId: 'social', status: 'draft' })
    if (!piece) return
    store.schedulePiece(piece.id, day)
    store.editRow(piece.id, { imageId: image.id, imageIds: [image.id] })
    flash()
  }

  const imagesMenu = (close: () => void, onPick: (image: LibraryImage) => void) => {
    void loadImages()
    if (!images.length) return <p className="muted-note">مفيش صور في المكتبة لسه.</p>
    return <div className="cal-lib-images">
      {images.map(image => {
        // الثامبنيل بيتجاب على طول للقايمة القصيرة، مش مستني الماوس.
        if (!thumbs[image.id]) void loadThumb(image.id)
        return <button key={image.id} className="cal-lib-image" onClick={() => { onPick(image); close() }}>
        {thumbs[image.id] ? <img src={thumbs[image.id]} alt={image.title || 'صورة'} /> : <span className="cal-lib-image-ph" />}
        <span>{image.title || 'بدون عنوان'}</span>
      </button>})}
    </div>
  }

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const canEdit = canEditText(caps)
  const mayApprove = canApprove(caps)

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
  const days = Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1))

  const flash = () => { setSaved('saved'); window.setTimeout(() => setSaved(''), 1200) }
  const save = (id: string, patch: Parameters<typeof store.editRow>[1]) => { store.editRow(id, patch); flash() }

  const weekNo = (date: Date) => {
    const first = new Date(year, month, 1)
    return Math.floor((date.getDate() - 1 + weekIndex(first)) / 7) + 1
  }

  // الأيام مجمّعة بالأسبوع: عنوان أسبوع واحد، وتحته أيامه، بدل ما اسم الأسبوع
  // يتكرر في كل صف.
  // الأسبوع بيتكتب مرة واحدة في أول صف منه («الأول»، «الثاني»…)، وبيغطي كل
  // صفوفه بـrowSpan، فمفيش خلية مكرّرة ولا كلمة «الأسبوع» في كل سطر.
  const weeks = useMemo(() => {
    const groups: { week: number; days: { date: Date; items: typeof store.pieces }[] }[] = []
    for (const date of days) {
      const week = weekNo(date)
      const items = (byDay[dayKey(date)] || []).slice().sort((a, b) => (a.scheduledTime || '99:99').localeCompare(b.scheduledTime || '99:99'))
      const last = groups[groups.length - 1]
      if (!last || last.week !== week) groups.push({ week, days: [{ date, items }] })
      else last.days.push({ date, items })
    }
    return groups.map(group => ({
      week: group.week,
      rowCount: group.days.reduce((total, day) => total + Math.max(1, day.items.length), 0),
      days: group.days,
    }))
  }, [month, year, byDay])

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
        <p>كل يوم في الشهر صف. اختار الموضوع من المكتبة، وحدّد المنصات والنوع والحالة في مكانها.</p>
      </div>
      <Badge tone={scheduledThisMonth ? 'info' : 'neutral'}>{scheduledThisMonth ? `${arabicDigits(scheduledThisMonth)} منشور هذا الشهر` : 'مفيش مواعيد هذا الشهر'}</Badge>
    </div>

    <section className="panel">
      <div className="calendar-head">
        <div className="calendar-nav">
          <button className="icon-button" aria-label="الشهر السابق" onClick={() => setCursor(new Date(year, month - 1, 1))}><ChevronRight size={17} /></button>
          <strong>{MONTHS[month]} {arabicDigits(year)}</strong>
          <button className="icon-button" aria-label="الشهر التالي" onClick={() => setCursor(new Date(year, month + 1, 1))}><ChevronLeft size={17} /></button>
        </div>
        {saved && <span className="calendar-saved"><Check size={13} /> اتحفظ</span>}
      </div>

      <div className="cal-table-wrap">
        <table className="cal-table cal-table-compact">
          <thead>
            <tr>
              <th>الأسبوع</th><th>التاريخ</th><th>المحتوى</th><th>الصور</th><th aria-label="التفاصيل" />
            </tr>
          </thead>
          <tbody>
            {weeks.map(group => <Fragment key={`week-${group.week}`}>
            {group.days.map(({ date, items }, dayPosition) => {
              const key = dayKey(date)
              // اليوم ممكن يشيل أكتر من منشور: الترتيب بساعة النشر، واللي بلا وقت في الآخر.
              const rows = items.length ? items : [null]
              const week = weekNo(date)
              const isToday = key === todayKey
              return rows.map((piece, index) => {
                const rowKey = `${key}-${piece?.id || 'empty'}`
                const open = openRow === rowKey
                const ids = piece ? (piece.imageIds?.length ? piece.imageIds : (piece.imageId ? [piece.imageId] : [])) : []
                return <Fragment key={rowKey}>
                <tr data-piece={piece?.id || ''} data-day={key} className={`cal-row ${isToday ? 'is-today' : ''} week-tone-${week % 2 ? 'a' : 'b'} ${open ? 'is-open' : ''} ${piece ? '' : 'is-empty'}`}>
                  {dayPosition === 0 && index === 0 && <td className="cal-week" rowSpan={group.rowCount} data-label="الأسبوع">{ORDINALS[week - 1] || arabicDigits(week)}</td>}
                  {/* شريط الحالة على حرف الصف: لون الحالة، والاسم في الـtitle. */}
                  <td className="cal-date" data-label="التاريخ" style={{ ['--status' as string]: piece ? statusBar[piece.status] : 'transparent' }} title={piece ? statusLabel[piece.status] : undefined}>
                    <strong>{arabicDigits(date.getDate())} {MONTHS[month]}</strong>
                    <span className="cal-day-name">{WEEK[weekIndex(date)]}</span>
                    {isToday && <span className="cal-today-chip">اليوم</span>}
                    {piece && <select
                      className="cal-time"
                      value={piece.scheduledTime || ''}
                      disabled={!canEdit}
                      aria-label={`ساعة النشر ${arabicDigits(date.getDate())} ${MONTHS[month]}`}
                      onChange={e => save(piece.id, { scheduledTime: e.target.value || null })}
                    >
                      <option value="">بدون وقت</option>
                      {piece.scheduledTime && !TIME_SLOTS.includes(piece.scheduledTime) && <option value={piece.scheduledTime}>{timeLabel(piece.scheduledTime)}</option>}
                      {TIME_SLOTS.map(slot => <option key={slot} value={slot}>{timeLabel(slot)}</option>)}
                    </select>}
                  </td>
                  {!piece ? <td className="cal-content" data-label="المحتوى">
                    <PickerMenu label="اختر من المكتبة" icon={<Library size={13} />} disabled={!canEdit}>
                      {close => <>
                        {store.pieces.length === 0
                          ? <p className="muted-note">المكتبة فاضية لسه.</p>
                          : store.pieces.map(candidate => <button key={candidate.id} className="cal-lib-item" onClick={() => { store.schedulePiece(candidate.id, key); flash(); close() }}>
                            <span>{candidate.title || candidate.body.slice(0, 40) || 'بدون عنوان'}</span>
                            <Badge tone={statusTone[candidate.status]}>{statusLabel[candidate.status]}</Badge>
                          </button>)}
                        <p className="cal-lib-sep">أو صورة من المكتبة (يوم صورة بس)</p>
                        {imagesMenu(close, image => scheduleImageOnly(image, key))}
                      </>}
                    </PickerMenu>
                  </td> : <td className="cal-content" data-label="المحتوى">
                    <div className="cal-content-line">
                      <strong className="cal-content-title">{piece.title || piece.body.slice(0, 70) || 'بدون عنوان'}</strong>
                      <span className="cal-content-type">{piece.typeLabel}</span>
                      <span className="cal-content-marks">{platformsOf(piece).map(id => {
                        const mark = markOf(id)
                        return <span className="mark sm" key={id} style={{ background: mark?.color || 'var(--surface-3)' }} title={mark?.label || id}>
                          {mark?.text ? <em style={{ color: mark.ink }}>{mark.text}</em>
                            : mark?.path ? <svg viewBox="0 0 24 24" width="10" height="10" aria-label={mark.label}><path d={mark.path} fill={mark.ink || '#fff'} /></svg>
                              : <span className="mark-fallback">{id.slice(0, 2)}</span>}
                        </span>
                      })}</span>
                    </div>
                  </td>}
                  <td className="cal-images" data-label="الصور">
                    {!piece ? <span className="cal-muted">—</span>
                      : ids.length === 0 ? <span className="cal-media-empty">مفيش صور</span>
                        : <span className="cal-media-thumbs">{ids.slice(0, 3).map(id => <span className="cal-media-thumb" key={id}>
                            {thumbs[id] ? <img src={thumbs[id]} alt="صورة مصاحبة" /> : <span className="cal-cell-thumb-ph" />}
                          </span>)}
                          {ids.length > 3 && <span className="cal-media-more">+{arabicDigits(ids.length - 3)}</span>}
                        </span>}
                  </td>
                  <td className="cal-toggle" data-label="التفاصيل">
                    {piece && <button type="button" className="tx-btn tx-btn-ghost cal-toggle-btn" aria-expanded={open} onClick={() => setOpenRow(current => current === rowKey ? '' : rowKey)}>
                      {open ? 'إخفاء' : 'التفاصيل'}
                    </button>}
                  </td>
                </tr>
                {piece && open && <tr className={`cal-detail week-tone-${week % 2 ? 'a' : 'b'}`}>
                  <td colSpan={5}>
                    <div className="cal-detail-grid">
                      <div className="cal-detail-field">
                        <span className="cal-detail-label">المنصات</span>
                        <DismissableDetails className="cal-platforms" summary={<>{platformsOf(piece).map(id => {
                          const mark = markOf(id)
                          return <span className="mark" key={id} style={{ background: mark?.color || 'var(--surface-3)' }} title={mark?.label || id}>
                            {mark?.text ? <em style={{ color: mark.ink }}>{mark.text}</em>
                              : mark?.path ? <svg viewBox="0 0 24 24" width="13" height="13" aria-label={mark.label}><path d={mark.path} fill={mark.ink || '#fff'} /></svg>
                                : <span className="mark-fallback">{id.slice(0, 2)}</span>}
                          </span>
                        })}</>}>
                          <div className="cal-platform-menu">
                            {PLATFORM_MARKS.map(mark => <label key={mark.id} className="cap-choice">
                              <input type="checkbox" disabled={!canEdit} checked={platformsOf(piece).includes(mark.id)} onChange={() => togglePlatform(piece, mark.id)} />
                              <span className="mark sm" style={{ background: mark.color }}>{mark.text ? <em style={{ color: mark.ink }}>{mark.text}</em> : mark.path ? <svg viewBox="0 0 24 24" width="10" height="10"><path d={mark.path} fill={mark.ink || '#fff'} /></svg> : null}</span>
                              {mark.label}
                            </label>)}
                          </div>
                        </DismissableDetails>
                      </div>
                      <div className="cal-detail-field">
                        <span className="cal-detail-label">نوع المحتوى</span>
                        <select className="cal-select" disabled={!canEdit} value={piece.typeId} onChange={e => {
                          const next = CONTENT_TYPES.find(t => t.id === e.target.value)
                          save(piece.id, { typeId: e.target.value, typeLabel: next?.label || piece.typeLabel })
                        }}>
                          {CONTENT_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                        </select>
                      </div>
                      <div className="cal-detail-field">
                        <span className="cal-detail-label">الحالة</span>
                        <select className="cal-select" value={piece.status} disabled={!canEdit} onChange={e => {
                          const next = e.target.value as PieceStatus
                          if (isApproved(next) && !mayApprove) return
                          save(piece.id, { status: next })
                        }}>
                          {PIECE_STATUSES.map(state => <option key={state} value={state} disabled={isApproved(state) && !mayApprove}>{statusLabel[state]}</option>)}
                        </select>
                      </div>
                      <div className="cal-detail-field cal-detail-wide">
                        <span className="cal-detail-label">المحتوى</span>
                        <textarea
                          className="cal-text"
                          rows={2}
                          defaultValue={piece.title || piece.body.slice(0, 90)}
                          disabled={!canEdit}
                          onBlur={e => { const value = e.target.value.trim(); if (value !== (piece.title || piece.body.slice(0, 90))) save(piece.id, { title: value }) }}
                        />
                        <div className="cal-lib-row">
                          <PickerMenu label="من المكتبة" icon={<Library size={12} />} disabled={!canEdit}>
                            {close => <>
                              {store.pieces.map(candidate => <button key={candidate.id} className="cal-lib-item" disabled={!canEdit} onClick={() => { save(piece.id, { title: candidate.title || candidate.body.slice(0, 40) }); close() }}>
                                <span>{candidate.title || candidate.body.slice(0, 40) || 'بدون عنوان'}</span>
                                <Badge tone={statusTone[candidate.status]}>{statusLabel[candidate.status]}</Badge>
                              </button>)}
                            </>}
                          </PickerMenu>
                          <PickerMenu label="منشور آخر في نفس اليوم" icon={<Plus size={12} />} disabled={!canEdit}>
                            {close => store.pieces.filter(candidate => candidate.scheduledAt !== key).length === 0
                              ? <p className="muted-note">لا توجد قطع أخرى في المكتبة.</p>
                              : store.pieces.filter(candidate => candidate.scheduledAt !== key).map(candidate => <button key={candidate.id} className="cal-lib-item" disabled={!canEdit} onClick={() => { store.schedulePiece(candidate.id, key); flash(); close() }}>
                                <span>{candidate.title || candidate.body.slice(0, 40) || 'بدون عنوان'}</span>
                                <span className="cal-lib-when">{candidate.scheduledAt ? `مجدول ${arabicDigits(Number(candidate.scheduledAt.slice(8, 10)))} ${MONTHS[Number(candidate.scheduledAt.slice(5, 7)) - 1]}` : statusLabel[candidate.status]}</span>
                              </button>)}
                          </PickerMenu>
                        </div>
                      </div>
                      <div className="cal-detail-field">
                        <span className="cal-detail-label">الصور أو الفيديو المصاحب</span>
                        <div className="cal-media">
                          {ids.length === 0 ? <span className="cal-media-empty">مفيش صور</span>
                            : <div className="cal-media-thumbs">
                              {ids.map(id => <span className="cal-media-thumb" key={id}>
                                {thumbs[id] ? <img src={thumbs[id]} alt="صورة مصاحبة" /> : <span className="cal-cell-thumb-ph" />}
                                <button type="button" className="cal-media-remove" title="شيل الصورة" aria-label="شيل الصورة" disabled={!canEdit}
                                  onClick={() => save(piece.id, { imageIds: ids.filter(x => x !== id), imageId: ids.filter(x => x !== id)[0] || null })}>×</button>
                              </span>)}
                            </div>}
                          <PickerMenu label="من المكتبة" icon={<Library size={12} />} disabled={!canEdit}>
                            {close => imagesMenu(close, image => save(piece.id, { imageId: image.id, imageIds: [...(piece.imageIds || (piece.imageId ? [piece.imageId] : [])), image.id].filter((id, i, all) => all.indexOf(id) === i) }))}
                          </PickerMenu>
                          <span className="cal-media-note">فيديو: مش متاح لسه</span>
                        </div>
                      </div>
                      <div className="cal-detail-field cal-detail-full">
                        <span className="cal-detail-label">بريف المصمم</span>
                        <textarea
                          className="cal-text"
                          rows={2}
                          defaultValue={piece.designerBrief || ''}
                          placeholder="إيه اللي التصميم محتاجه؟"
                          disabled={!canEdit}
                          onBlur={e => { const value = e.target.value.trim(); if (value !== (piece.designerBrief || '')) save(piece.id, { designerBrief: value }) }}
                        />
                      </div>
                      <div className="cal-detail-actions">
                        <button className="text-button cal-open" onClick={() => navigate(`/content-studio/${piece.id}`)}>افتح المنشور</button>
                        <button className="cal-publish" disabled title="يُفتح عند تفعيل النشر على المنصات"><Send size={12} /> انشر</button>
                        {removing === piece.id
                          ? <span className="cal-confirm">
                              <button className="text-button" onClick={() => { store.schedulePiece(piece.id, null); setRemoving(''); flash() }}>تأكيد الحذف</button>
                              <button className="text-button cal-cancel" onClick={() => setRemoving('')}>إلغاء</button>
                            </span>
                          : <button className="text-button cal-remove" title="حذف المنشور من اليوم وإرجاعه للمكتبة" onClick={() => setRemoving(piece.id)}>حذف</button>}
                      </div>
                    </div>
                  </td>
                </tr>}
                </Fragment>
              })
            })}
            </Fragment>)}
          </tbody>
        </table>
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
