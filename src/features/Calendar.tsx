import { t as tr, t, tf, useLang , tn } from '../i18n'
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

const WEEK = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة']
const WEEK_EN = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const ORDINALS = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس']
const ORDINALS_EN = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth']
// ساعات النشر بنصف ساعة، بالعربي: «٩:٣٠ ص». الساعة اللي مش على النصف بتتضاف
// كخيار لوحدها لو كانت محفوظة قبل كده.
const TIME_SLOTS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
const timeLabel = (value: string, lang: 'ar' | 'en' = 'ar') => {
  const [hours, minutes] = value.split(':').map(Number)
  const hour = hours % 12 === 0 ? 12 : hours % 12
  const mm = String(minutes).padStart(2, '0')
  // الإنجليزي: 9:30 AM. العربي: «٩:٣٠ ص» — نفس الوقت، بلغة الواجهة.
  if (lang === 'en') return `${hour}:${mm} ${hours < 12 ? 'AM' : 'PM'}`
  return `${arabicDigits(hour)}:${arabicDigits(mm)} ${hours < 12 ? 'ص' : 'م'}`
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
  // تبديل اللغة بيعيد رسم الشاشة كلها.
  const { lang, num } = useLang()
  const store = useBrandData()
  const caps = useCaps()
  const navigate = useNavigate()
  const [cursor, setCursor] = useState(() => new Date())
  const [picker, setPicker] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState('')
  const [removing, setRemoving] = useState('')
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
    if (!images.length) return <p className="muted-note">{t('مفيش صور في المكتبة لسه.')}</p>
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
        <div className="eyebrow"><CalendarDays size={14} />{t('مساحة العمل')}</div>
        <h1>{t('تقويم المحتوى')}</h1>
        <p>{t('كل يوم في الشهر صف. اختار الموضوع من المكتبة، وحدّد المنصات والنوع والحالة في مكانها.')}</p>
      </div>
      <Badge tone={scheduledThisMonth ? 'info' : 'neutral'}>{scheduledThisMonth ? tn(scheduledThisMonth, 'منشور واحد هذا الشهر', '{n} منشورات هذا الشهر') : t('مفيش مواعيد هذا الشهر')}</Badge>
    </div>

    <section className="panel">
      <div className="calendar-head">
        <div className="calendar-nav">
          <button className="icon-button" aria-label={t('الشهر السابق')} onClick={() => setCursor(new Date(year, month - 1, 1))}><ChevronRight size={17} /></button>
          <strong>{(lang === 'en' ? MONTHS_EN : MONTHS)[month]} {num(year)}</strong>
          <button className="icon-button" aria-label={t('الشهر التالي')} onClick={() => setCursor(new Date(year, month + 1, 1))}><ChevronLeft size={17} /></button>
        </div>
        {saved && <span className="calendar-saved"><Check size={13} />{t('اتحفظ')}</span>}
      </div>

      <div className="cal-table-wrap">
        <table className="cal-table">
          <thead>
            <tr>
              <th>{t('الأسبوع')}</th><th>{t('التاريخ')}</th><th>{t('اليوم')}</th><th>{t('المنصات')}</th><th>{t('نوع المحتوى')}</th><th>{t('المحتوى')}</th><th>{t('الصور / الفيديو')}</th><th>{t('بريف المصمم')}</th><th>{t('الحالة')}</th><th>{t('انشر')}</th>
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
              return rows.map((piece, index) => <tr key={`${key}-${piece?.id || 'empty'}`} data-piece={piece?.id || ''} data-day={key} className={`${isToday ? 'is-today' : ''} week-tone-${week % 2 ? 'a' : 'b'}`}>
                {dayPosition === 0 && index === 0 && <td className="cal-week" rowSpan={group.rowCount} data-label={t("الأسبوع")}>{(lang === 'en' ? ORDINALS_EN : ORDINALS)[week - 1] || num(week)}</td>}
                <td className="cal-date" data-label="التاريخ">
                  {index === 0
                    ? <strong>{num(date.getDate())} {(lang === 'en' ? MONTHS_EN : MONTHS)[month]}</strong>
                    : <span className="cal-same-day">{t('نفس اليوم')}</span>}
                  {isToday && index === 0 && <span className="cal-today-chip">{t('اليوم')}</span>}
                  {piece && <select
                    className="cal-time"
                    value={piece.scheduledTime || ''}
                    disabled={!canEdit}
                    aria-label={`${t('ساعة النشر')} ${num(date.getDate())} ${(lang === 'en' ? MONTHS_EN : MONTHS)[month]}`}
                    onChange={e => save(piece.id, { scheduledTime: e.target.value || null })}
                  >
                    <option value="">{t('بدون وقت')}</option>
                    {piece.scheduledTime && !TIME_SLOTS.includes(piece.scheduledTime) && <option value={piece.scheduledTime}>{timeLabel(piece.scheduledTime, lang)}</option>}
                    {TIME_SLOTS.map(slot => <option key={slot} value={slot}>{timeLabel(slot, lang)}</option>)}
                  </select>}
                </td>
                {index === 0 && <td className="cal-day" rowSpan={rows.length} data-label={t("اليوم")}>{(lang === 'en' ? WEEK_EN : WEEK)[weekIndex(date)]}</td>}

                {!piece ? <>
                  <td data-label="المنصات" className="cal-muted">—</td>
                  <td data-label="نوع المحتوى" className="cal-muted">—</td>
                  <td data-label="المحتوى">
                    <PickerMenu label={t('اختر من المكتبة')} icon={<Library size={13} />} disabled={!canEdit}>
                      {close => <>
                        {store.pieces.length === 0
                          ? <p className="muted-note">{t('المكتبة فاضية لسه.')}</p>
                          : store.pieces.map(candidate => <button key={candidate.id} className="cal-lib-item" onClick={() => { store.schedulePiece(candidate.id, key); flash(); close() }}>
                            <span>{candidate.title || candidate.body.slice(0, 40) || 'بدون عنوان'}</span>
                            <Badge tone={statusTone[candidate.status]}>{tr(statusLabel[candidate.status])}</Badge>
                          </button>)}
                        <p className="cal-lib-sep">{t('أو صورة من المكتبة (يوم صورة بس)')}</p>
                        {imagesMenu(close, image => scheduleImageOnly(image, key))}
                      </>}
                    </PickerMenu>
                  </td>
                  <td data-label="الصور / الفيديو" className="cal-muted">—</td>
                  <td data-label="بريف المصمم" className="cal-muted">—</td>
                  <td data-label="الحالة" className="cal-muted">—</td>
                  <td data-label="انشر"><button className="cal-publish" disabled title={t('يُفتح عند تفعيل النشر على المنصات')}><Send size={12} />{t('انشر')}</button></td>
                </> : <>
                  <td data-label="المنصات">
                    <DismissableDetails className="cal-platforms" summary={<>{platformsOf(piece).map(id => {
                        const mark = markOf(id)
                        return <span className="mark" key={id} style={{ background: mark?.color || 'var(--surface-3)' }} title={mark?.label || id}>
                          {mark?.text ? <em style={{ color: mark.ink }}>{mark.text}</em>
                            : mark?.path ? <svg viewBox="0 0 24 24" width="13" height="13" aria-label={tr(mark.label)}><path d={mark.path} fill={mark.ink || '#fff'} /></svg>
                              : <span className="mark-fallback">{id.slice(0, 2)}</span>}
                        </span>
                      })}</>}>
                      <div className="cal-platform-menu">
                        {PLATFORM_MARKS.map(mark => <label key={mark.id} className="cap-choice">
                          <input type="checkbox" disabled={!canEdit} checked={platformsOf(piece).includes(mark.id)} onChange={() => togglePlatform(piece, mark.id)} />
                          <span className="mark sm" style={{ background: mark.color }}>{mark.text ? <em style={{ color: mark.ink }}>{mark.text}</em> : mark.path ? <svg viewBox="0 0 24 24" width="10" height="10"><path d={mark.path} fill={mark.ink || '#fff'} /></svg> : null}</span>
                          {tr(mark.label)}
                        </label>)}
                      </div>
                    </DismissableDetails>
                  </td>
                  <td data-label="نوع المحتوى">
                    <select className="cal-select" disabled={!canEdit} value={piece.typeId} onChange={e => {
                      const next = CONTENT_TYPES.find(t => t.id === e.target.value)
                      save(piece.id, { typeId: e.target.value, typeLabel: next?.label || piece.typeLabel })
                    }}>
                      {CONTENT_TYPES.map(ct => <option key={ct.id} value={ct.id}>{tr(ct.label)}</option>)}
                    </select>
                  </td>
                  <td data-label="المحتوى">
                    <textarea
                      className="cal-text"
                      rows={2}
                      defaultValue={piece.title || piece.body.slice(0, 90)}
                      disabled={!canEdit}
                      onBlur={e => { const value = e.target.value.trim(); if (value !== (piece.title || piece.body.slice(0, 90))) save(piece.id, { title: value }) }}
                    />
                    <div className="cal-lib-row">
                      <PickerMenu label={t('من المكتبة')} icon={<Library size={12} />} disabled={!canEdit}>
                        {close => <>
                          {store.pieces.map(candidate => <button key={candidate.id} className="cal-lib-item" disabled={!canEdit} onClick={() => { save(piece.id, { title: candidate.title || candidate.body.slice(0, 40) }); close() }}>
                            <span>{candidate.title || candidate.body.slice(0, 40) || 'بدون عنوان'}</span>
                            <Badge tone={statusTone[candidate.status]}>{tr(statusLabel[candidate.status])}</Badge>
                          </button>)}
                        </>}
                      </PickerMenu>
                      <PickerMenu label={tr('منشور آخر في نفس اليوم')} icon={<Plus size={12} />} disabled={!canEdit}>
                        {close => store.pieces.filter(candidate => candidate.scheduledAt !== key).length === 0
                          ? <p className="muted-note">{t('لا توجد قطع أخرى في المكتبة.')}</p>
                          : store.pieces.filter(candidate => candidate.scheduledAt !== key).map(candidate => <button key={candidate.id} className="cal-lib-item" disabled={!canEdit} onClick={() => { store.schedulePiece(candidate.id, key); flash(); close() }}>
                            <span>{candidate.title || candidate.body.slice(0, 40) || 'بدون عنوان'}</span>
                            <span className="cal-lib-when">{candidate.scheduledAt ? `${t('مجدول')} ${num(Number(candidate.scheduledAt.slice(8, 10)))} ${(lang === 'en' ? MONTHS_EN : MONTHS)[Number(candidate.scheduledAt.slice(5, 7)) - 1]}` : statusLabel[candidate.status]}</span>
                          </button>)}
                      </PickerMenu>
                    </div>
                  </td>
                  <td data-label="الصور / الفيديو">
                    <div className="cal-media">
                      {(() => {
                        const ids = piece.imageIds?.length ? piece.imageIds : (piece.imageId ? [piece.imageId] : [])
                        if (!ids.length) return <span className="cal-media-empty">{t('مفيش صور')}</span>
                        return <div className="cal-media-thumbs">
                          {ids.map(id => <span className="cal-media-thumb" key={id}>
                            {thumbs[id] ? <img src={thumbs[id]} alt={tr('صورة مصاحبة')} /> : <span className="cal-cell-thumb-ph" />}
                            <button type="button" className="cal-media-remove" title={t('شيل الصورة')} aria-label={t('شيل الصورة')} disabled={!canEdit}
                              onClick={() => save(piece.id, { imageIds: ids.filter(x => x !== id), imageId: ids.filter(x => x !== id)[0] || null })}>×</button>
                          </span>)}
                        </div>
                      })()}
                      <PickerMenu label={t('من المكتبة')} icon={<Library size={12} />} disabled={!canEdit}>
                        {close => imagesMenu(close, image => save(piece.id, { imageId: image.id, imageIds: [...(piece.imageIds || (piece.imageId ? [piece.imageId] : [])), image.id].filter((id, i, all) => all.indexOf(id) === i) }))}
                      </PickerMenu>
                      <span className="cal-media-note">{t('فيديو: مش متاح لسه')}</span>
                    </div>
                  </td>
                  <td data-label="بريف المصمم">
                    <textarea
                      className="cal-text"
                      rows={2}
                      defaultValue={piece.designerBrief || ''}
                      placeholder={t('إيه اللي التصميم محتاجه؟')}
                      disabled={!canEdit}
                      onBlur={e => { const value = e.target.value.trim(); if (value !== (piece.designerBrief || '')) save(piece.id, { designerBrief: value }) }}
                    />
                  </td>
                  <td data-label="الحالة">
                    <select className="cal-select" value={piece.status} disabled={!canEdit} onChange={e => {
                      const next = e.target.value as PieceStatus
                      if (isApproved(next) && !mayApprove) return
                      save(piece.id, { status: next })
                    }}>
                      {PIECE_STATUSES.map(state => <option key={state} value={state} disabled={isApproved(state) && !mayApprove}>{tr(statusLabel[state])}</option>)}
                    </select>
                    <div className="cal-row-actions">
                      <button className="text-button cal-open" onClick={() => navigate(`/content-studio/${piece.id}`)}>{t('افتح')}</button>
                      {removing === piece.id
                        ? <span className="cal-confirm">
                            <button className="text-button" onClick={() => { store.schedulePiece(piece.id, null); setRemoving(''); flash() }}>{t('تأكيد الحذف')}</button>
                            <button className="text-button cal-cancel" onClick={() => setRemoving('')}>{t('إلغاء')}</button>
                          </span>
                        : <button className="text-button cal-remove" title={t('حذف المنشور من اليوم وإرجاعه للمكتبة')} onClick={() => setRemoving(piece.id)}>{t('حذف')}</button>}
                    </div>
                  </td>
                  <td data-label="انشر"><button className="cal-publish" disabled title={t('يُفتح عند تفعيل النشر على المنصات')}><Send size={12} />{t('انشر')}</button></td>
                </>}
              </tr>)
            })}
            </Fragment>)}
          </tbody>
        </table>
      </div>
    </section>

    <section className="panel table-panel">
      <SectionTitle
        title={t('من غير تاريخ نشر')}
        subtitle={unscheduled.length ? tn(unscheduled.length, 'منشور واحد محتاج يوم', '{n} منشورات محتاجة يوم') : t('كل المنشورات ليها تاريخ.')}
      />
      {unscheduled.length === 0
        ? <p className="muted-note" style={{ padding: '12px 0' }}>{t('مفيش منشورات من غير تاريخ.')}</p>
        : <div className="responsive-table">
          <table>
            <thead><tr><th>{t('المنشور')}</th><th>{t('الحالة')}</th><th>{t('تاريخ النشر المخطط')}</th><th></th></tr></thead>
            <tbody>
              {unscheduled.map(piece => <tr key={piece.id}>
                <td><strong>{piece.title || 'بدون عنوان'}</strong><br /><small className="muted-note">{tr(piece.typeLabel)} · {tr(piece.marketName)}</small></td>
                <td><Badge tone={statusTone[piece.status]}>{tr(statusLabel[piece.status])}</Badge></td>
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
                <td><button className="button button-outline button-small" onClick={() => navigate(`/content-studio/${piece.id}`)}>{t('افتح')}</button></td>
              </tr>)}
            </tbody>
          </table>
        </div>}
    </section>
  </div>
}
