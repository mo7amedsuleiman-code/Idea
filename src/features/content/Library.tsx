import { t as tr, num, t, tf, useLang } from '../../i18n'
import { DismissableDetails } from '../calendar/menus'
import { useEffect, useState } from 'react'
import { Modal } from '../brand/parts'
import { Link } from 'react-router-dom'
import { CheckCircle2, FileText, Image as ImageIcon, PenLine, PencilLine, Plus, RotateCcw, Search, Trash2 } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { CONTENT_TYPES, formatWhen, isApproved, statusLabel, statusTone, type PieceStatus, executionStateText } from '../../data/content'
import { arabicDigits } from '../../data/brand'
import { useBrandData } from '../brand/store'
import { useSession } from '../../lib/session'
import { deleteImage, getImage, listImages, type LibraryImage } from '../../lib/images'
import { PLATFORM_MARKS } from '../calendar/platform-marks'
import { foreignLineSnippet, foreignProseLines } from './language'
import './library-images.css'

const filters: { id: 'all' | PieceStatus; label: string }[] = [
  { id: 'all', label: tr('الكل') },
  { id: 'idea', label: statusLabel.idea },
  { id: 'draft', label: statusLabel.draft },
  { id: 'review', label: statusLabel.review },
  { id: 'in_progress', label: statusLabel.in_progress },
  { id: 'published', label: statusLabel.published },
]

export function Library() {
  // تبديل اللغة بيعيد رسم الشاشة كلها.
  useLang()
  const store = useBrandData()
  const { token, activeWorkspace } = useSession()
  // صور المكتبة: بتتخزن في D1، والقايمة بترجع من غير البيانات — الثامبنيل
  // بيتجاب لكل صورة عند الحاجة وبيتكاش في الذاكرة.
  const [tab, setTab] = useState<'text' | 'images'>('text')
  const [images, setImages] = useState<LibraryImage[]>([])
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const [imagesState, setImagesState] = useState<'idle' | 'loading' | 'error'>('idle')
  const [imagesError, setImagesError] = useState('')
  const [openImage, setOpenImage] = useState<{ id: string; data: string } | null>(null)
  const [deleteImageId, setDeleteImageId] = useState<string | null>(null)
  const [imageNote, setImageNote] = useState('')

  const workspaceId = activeWorkspace?.id || ''

  const loadImages = async () => {
    if (!token || !workspaceId) return
    setImagesState('loading')
    setImagesError('')
    try {
      const res = await listImages(token, workspaceId)
      const rows = Array.isArray(res?.images) ? res.images : []
      setImages(rows)
      setImagesState('idle')
      // ثامبنيل أول ٢٤ صورة بس، والباقي عند الطلب.
      for (const row of rows.slice(0, 24)) void loadThumb(row.id)
    } catch (err) {
      setImagesState('error')
      setImagesError(err instanceof Error ? err.message : 'معرفناش نجيب صور المكتبة.')
    }
  }

  const loadThumb = async (id: string) => {
    if (!token || !workspaceId || thumbs[id]) return
    try {
      const res = await getImage(token, workspaceId, id)
      if (res?.image?.data) setThumbs(current => ({ ...current, [id]: res.image!.data }))
    } catch { /* صورة واحدة فشلت مش مشكلة القايمة */ }
  }

  useEffect(() => { if (tab === 'images' && imagesState === 'idle' && images.length === 0) void loadImages() }, [tab])

  const [filter, setFilter] = useState<'all' | PieceStatus>('all')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(false)
  // طلب تعديل على النص: بيتبعت للفريق بملاحظة العميل، وبيفتح في طابور الأدمن.
  const [editRequest, setEditRequest] = useState<string | null>(null)
  const [editNote, setEditNote] = useState('')
  // الحذف بيعدي على خطوة تأكيد واحدة بتسمّي المنشور ونسخته، من الصف ومن الكارت.
  const [deleteId, setDeleteId] = useState<string | null>(null)

  const visible = store.pieces
    .filter(p => filter === 'all' || p.status === filter)
    .filter(p => !query.trim() || p.title.includes(query) || p.body.includes(query) || p.typeLabel.includes(query))

  // فتح صورة كاملة، وحذفها من D1 مع تحديث القايمة.
  const openLibraryImage = async (id: string) => {
    if (!token || !workspaceId) return
    try {
      const res = await getImage(token, workspaceId, id)
      if (res?.image?.data) {
        setOpenImage({ id, data: res.image.data })
        setThumbs(current => ({ ...current, [id]: res.image!.data }))
      } else setImageNote('الصورة دي مش موجودة.')
    } catch (err) {
      setImageNote(err instanceof Error ? err.message : 'معرفناش نفتح الصورة.')
    }
  }

  const removeLibraryImage = async (id: string) => {
    if (!token || !workspaceId) return
    try {
      await deleteImage(token, workspaceId, id)
      setImages(current => current.filter(image => image.id !== id))
      setThumbs(current => { const next = { ...current }; delete next[id]; return next })
      setDeleteImageId(null)
      setImageNote('الصورة اتحذفت من المكتبة.')
    } catch (err) {
      setDeleteImageId(null)
      setImageNote(err instanceof Error ? err.message : 'الصورة ما اتحذفتش.')
    }
  }

  const selected = selectedId ? store.pieceById(selectedId) : undefined
  // صور القطعة المفتوحة: ثامبنيلها بيتجاب عشان تظهر مع النص في نفس الإدخال.
  const selectedPiece = selectedId ? store.pieceById(selectedId) : undefined
  const selectedImageIds = (selectedPiece?.imageIds?.length ? selectedPiece.imageIds : (selectedPiece?.imageId ? [selectedPiece.imageId] : []))
  useEffect(() => { for (const id of selectedImageIds) void loadThumb(id) }, [selectedImageIds.join(',')])

  const deleting = deleteId ? store.pieceById(deleteId) : undefined
  // المنشور المحسوب على باقة الشهر: حذفه بيرجّع مكانه في العداد.
  const inThisMonth = (iso: string) => {
    const then = new Date(iso)
    const now = new Date()
    return then.getFullYear() === now.getFullYear() && then.getMonth() === now.getMonth()
  }
  const counts = {
    all: store.pieces.length,
    idea: store.pieces.filter(p => p.status === 'idea').length,
    draft: store.pieces.filter(p => p.status === 'draft').length,
    review: store.pieces.filter(p => p.status === 'review').length,
    in_progress: store.pieces.filter(p => p.status === 'in_progress').length,
    published: store.pieces.filter(p => p.status === 'published').length,
  }

  return <div className="content-page">
    <div className="welcome-row">
      <div>
        <div className="eyebrow"><FileText size={14} />{t('مكتبة المحتوى')}</div>
        <h1>{t('مكتبة المحتوى')}</h1>
        <p>{counts.all ? tf('{all} منشور · {ready} جاهز · {review} قيد المراجعة', { all: num(counts.all), ready: num(counts.in_progress + counts.published), review: num(counts.review) }) : tr('جميع المنشورات والمسودات المرتبطة بهوية علامتك في مكان واحد.')}</p>
      </div>
      <div className="welcome-actions">
        <button className="button button-outline" onClick={() => { setAdding(true); setEditing(false); setSelectedId(null) }}><Plus size={16} />{t('أضف محتوى من بره')}</button>
        <Link className="button button-primary" to="/content-studio">{t('إنشاء محتوى')}</Link>
      </div>
    </div>

    {adding && <PieceForm
      submitLabel="حفظ في المكتبة"
      allowApproved
      onSubmit={value => {
        const piece = store.addManualPiece({ title: value.title, body: value.body, channels: value.channels, typeId: value.typeId, marketId: value.marketId, formatId: value.formatId, designerBrief: value.designerBrief, status: value.status, approved: value.approved })
        // null = الحد الشهري وقف الإضافة، والرسالة وصلت للمستخدم من الستور.
        if (!piece) return
        setAdding(false)
        setSelectedId(piece.id)
      }}
      onCancel={() => setAdding(false)}
    />}

    <div className="chip-row">
      <button className={`chip ${tab === 'text' ? 'active' : ''}`} onClick={() => setTab('text')}>{t('النصوص')}<span>{store.pieces.length}</span></button>
      <button className={`chip ${tab === 'images' ? 'active' : ''}`} onClick={() => setTab('images')}>{t('الصور')}<span>{images.length}</span></button>
    </div>

    {tab === 'images' && <section className="panel table-panel">
      <SectionTitle title={t('صور المكتبة')} subtitle={t('كل صورة محفوظة من «توليد صور»: JPEG مضغوط، بحد ٤٠٠ ك.ب للصورة.')} />
      {imageNote && <p className="muted-note" style={{ padding: '0 0 10px' }}>{imageNote}</p>}
      {imagesState === 'error' && <p className="inline-warn" role="alert">{imagesError}</p>}
      {imagesState === 'loading' && images.length === 0 && <p className="muted-note">{t('بنجيب الصور…')}</p>}
      {imagesState === 'idle' && images.length === 0 && <p className="muted-note">{t('مفيش صور محفوظة لسه. ولّد صورة من «توليد صور» واضغط «حفظ في المكتبة».')}</p>}
      <div className="lib-images">
        {images.map(image => <article className="lib-image-card" key={image.id}>
          <button type="button" className="lib-image-open" onClick={() => void openLibraryImage(image.id)} onMouseEnter={() => void loadThumb(image.id)} aria-label={`فتح صورة ${image.title || ''}`}>
            {thumbs[image.id]
              ? <img src={thumbs[image.id]} alt={image.title || 'صورة من المكتبة'} loading="lazy" />
              : <span className="lib-image-placeholder"><ImageIcon size={18} /></span>}
          </button>
          <div className="lib-image-meta">
            <strong>{image.title || 'بدون عنوان'}</strong>
            <small>{image.width}×{image.height} · {Math.round(image.bytes / 1024)} ك.ب</small>
          </div>
          <div className="lib-image-actions">
            <button type="button" className="button button-outline button-small" onClick={() => void openLibraryImage(image.id)}>{t('فتح')}</button>
            <button type="button" className="icon-button row-delete" title={t('حذف')} aria-label={`حذف صورة ${image.title || ''}`} onClick={() => setDeleteImageId(image.id)}><Trash2 size={15} /></button>
          </div>
        </article>)}
      </div>
    </section>}

    {deleteImageId && <Modal
      title={t('حذف صورة')}
      onClose={() => setDeleteImageId(null)}
      footer={<>
        <button className="button button-outline" onClick={() => setDeleteImageId(null)}>{t('إلغاء')}</button>
        <button className="button button-danger" onClick={() => void removeLibraryImage(deleteImageId)}>{t('حذف نهائي')}</button>
      </>}
    >
      <p>{t('الصورة هتتشال من مكتبة المساحة نهائيًا. الحذف ما بيترجعش.')}</p>
    </Modal>}

    {openImage && <Modal title={t('صورة من المكتبة')} onClose={() => setOpenImage(null)} footer={<>
      <button className="button button-outline" onClick={() => setOpenImage(null)}>{t('إغلاق')}</button>
      <a className="button button-primary" href={openImage.data} download={`siyaq-${openImage.id}.jpg`}>{t('تنزيل الصورة')}</a>
    </>}>
      <img className="lib-image-full" src={openImage.data} alt={tr('صورة من المكتبة')} />
    </Modal>}

    <div className="chip-row">
      {filters.map(f => <button key={f.id} className={`chip ${filter === f.id ? 'active' : ''}`} onClick={() => setFilter(f.id)}>
        {tr(f.label)} <span>{counts[f.id]}</span>
      </button>)}
    </div>

    {tab === 'text' && (store.pieces.length === 0 ? <section className="panel empty-piece">
      <FileText size={22} />
      <strong>{t('المكتبة فاضية')}</strong>
      <span>{t('أول نص يخرج من الاستوديو ويُعتمد سيظهر هنا.')}</span>
      <Link className="button button-primary" to="/content-studio">{t('ابدأ من الاستوديو')}</Link>
    </section> : <div className="library-grid">
      <section className="panel table-panel">
        <SectionTitle title={t('مكتبة المحتوى')} subtitle={t('جميع المنشورات والمسودات المرتبطة بهوية علامتك في مكان واحد.')} />
        <div className="table-toolbar">
          <div className="search-field"><Search size={16} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder={t('ابحث في العنوان أو النص...')} /></div>
        </div>
        <div className="responsive-table">
          <table className="library-table">
            <thead><tr><th>{t('العنوان')}</th><th>{t('النوع')}</th><th>{t('الحالة')}</th><th>{t('آخر تحديث')}</th><th>{t('إجراءات')}</th></tr></thead>
            <tbody>
              {visible.map(p => <tr key={p.id} className={selectedId === p.id ? 'row-active' : ''} onClick={() => { setSelectedId(p.id); setNote('') }}>
                <td><div className="table-name"><span className="table-file-icon"><FileText size={16} /></span><strong>{p.title || '—'}</strong>{p.origin === 'manual' && <Badge tone="neutral">{t('مضاف يدويًا')}</Badge>}</div></td>
                <td>{tr(p.typeLabel)}</td>
                <td><Badge tone={statusTone[p.status]}>{tr(statusLabel[p.status])}</Badge></td>
                <td>{formatWhen(p.updatedAt)}</td>
                <td className="row-actions">
                  <button
                    type="button"
                    className="icon-button row-delete"
                    aria-label={`حذف «${p.title || 'من غير عنوان'}»`}
                    title={t('حذف')}
                    onClick={event => { event.stopPropagation(); setDeleteId(p.id) }}
                  ><Trash2 size={15} /></button>
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>
        {visible.length === 0 && <p className="muted-note" style={{ padding: '14px 0' }}>{t('لا يوجد منشور يطابق هذا الفلتر.')}</p>}
      </section>

      <section className="panel piece-panel">
        {selected && editing && <PieceForm
          initial={{ title: selected.title, body: selected.body, channels: selected.channels?.length ? selected.channels : [selected.channelId], typeId: selected.typeId, marketId: selected.marketId, formatId: selected.formatId, designerBrief: selected.designerBrief ?? '', status: selected.status }}
          submitLabel="حفظ التعديل"
          onSubmit={value => {
            const type = CONTENT_TYPES.find(t => t.id === value.typeId)
            const market = store.markets.find(m => m.id === value.marketId)
            const format = type?.formats.find(f => f.id === value.formatId)
            store.editRow(selected.id, {
              title: value.title, body: value.body, channels: value.channels,
              typeId: value.typeId, typeLabel: type?.label ?? selected.typeLabel,
              ...(market ? { marketId: market.id, marketName: market.name } : {}),
              formatId: format?.id ?? '', formatLabel: format?.label ?? '',
              designerBrief: value.designerBrief, status: value.status,
            })
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />}
        {!selected ? <div className="empty-piece">
          <FileText size={22} />
          <strong>{t('اختر منشورًا للمعاينة')}</strong>
          <span>{t('سيظهر النص هنا مع مصادره وإجراءاته.')}</span>
        </div> : editing ? null : <>
          <div className="piece-head">
            <div>
              <Badge tone={statusTone[selected.status]}>{tr(statusLabel[selected.status])}</Badge>
              {selected.origin === 'manual' && <Badge tone="neutral">{t('مضاف يدويًا')}</Badge>}
              {selected.title && <h3>{selected.title}</h3>}
              <p>{tr(selected.typeLabel)}{selected.formatLabel ? ` · ${tr(selected.formatLabel)}` : ''} · {tr(selected.objectiveLabel)} · {tr(selected.channelLabel)} · {tr(selected.marketName)}</p>
            </div>
            <span className="piece-version">نسخة {arabicDigits(selected.version)}</span>
          </div>

          <div className="piece-meta">
            <span>{selected.profileName}</span>
            <span>{selected.audienceName}</span>
            <span>هوية {selected.dnaVersionLabel}</span>
          </div>

          {selected.execution && <div className="piece-exec">
            <span>طلب التنفيذ: {executionStateText(selected.execution)}</span>
            {selected.execution.deliverable
              ? <a className="button button-outline button-small" href={selected.execution.deliverable.url} download={selected.execution.deliverable.name}>تنزيل المخرج ({selected.execution.deliverable.name})</a>
              : <span className="muted-note">{t('لم يُرفع مخرج بعد.')}</span>}
          </div>}

          {(() => {
            const foreign = foreignProseLines(selected.body)
            if (!foreign.length) return null
            return <div className="inline-warn lang-guard" role="alert">
              <strong>{t('النص فيه كلام مش عربي — مش هيتعمد قبل ما يتصلّح')}</strong>
              <ul className="lang-guard-lines">
                {foreign.map(line => <li key={line.line}>سطر {arabicDigits(line.line)}: «{foreignLineSnippet(line.text)}»</li>)}
              </ul>
            </div>
          })()}
          {(() => {
            const ids = selected.imageIds?.length ? selected.imageIds : (selected.imageId ? [selected.imageId] : [])
            if (!ids.length) return null
            return <div className="piece-images">
              <span className="piece-images-head">صور القطعة ({arabicDigits(ids.length)})</span>
              <div className="piece-images-grid">
                {ids.map(id => <button type="button" key={id} className="piece-image" onClick={() => void openLibraryImage(id)} title={t('فتح الصورة')}>
                  {thumbs[id] ? <img src={thumbs[id]} alt={tr('صورة القطعة')} /> : <span className="piece-image-ph"><ImageIcon size={16} /></span>}
                </button>)}
              </div>
            </div>
          })()}
          <div className="piece-read">{selected.body}</div>
          {selected.cta && <div className="piece-cta-line">{selected.cta}</div>}

          {selected.warnings.length > 0 && <ul className="warn-list">
            {selected.warnings.map(w => <li key={w}>{w}</li>)}
          </ul>}

          {selected.status === 'review' && <>
            <label className="field"><span>{t('ملاحظة الإرجاع (اختياري)')}</span>
              <input type="text" value={note} onChange={e => setNote(e.target.value)} placeholder={t('ما الذي يحتاج تعديلًا؟')} />
            </label>
            <div className="piece-actions">
              <button className="button button-outline" onClick={() => store.returnPiece(selected.id, note)}><RotateCcw size={15} />{t('إعادة إلى المسودة')}</button>
              <button className="button button-primary" onClick={() => store.approvePiece(selected.id)}><CheckCircle2 size={15} />{t('اعتماد')}</button>
            </div>
          </>}

          {isApproved(selected.status) && <p className="piece-approved">اعتُمد في {formatWhen(selected.approvedAt)} بواسطة {selected.approvedBy}.</p>}
          {selected.status === 'draft' && <div className="piece-actions">
            <Link className="button button-outline" to={`/content-studio/${selected.id}`}>{t('فتح في الاستوديو')}</Link>
          </div>}

          <div className="piece-actions">
            {selected.origin === 'manual' && <button className="button button-outline" onClick={() => setEditing(true)}><PencilLine size={15} />{t('عدّل بنفسك')}</button>}
            {selected.origin === 'manual' && <Link className="button button-outline" to={`/content-studio?retouch=${selected.id}`}>{t('ظبّط على البراند')}</Link>}
            <button className="button button-outline" onClick={() => { setEditNote(''); setEditRequest(selected.id) }}><PenLine size={15} />{t('اطلب تعديل من الفريق')}</button>
            <button className="button button-outline" onClick={() => setDeleteId(selected.id)}><Trash2 size={15} />{t('حذف')}</button>
          </div>

          <div className="piece-foot">
            <span>{tf('أُنشئت {a} · آخر تحديث {b}', { a: formatWhen(selected.createdAt), b: formatWhen(selected.updatedAt) })}</span>
          </div>
          <DismissableDetails className="trace-box" summary={<>{tf('مصادر الصياغة والمراجعة ({n})', { n: num(selected.trace.length) })}</>}>
            <p className="muted-note">الطلب: {selected.brief}</p>
            <ul className="trace">
              {selected.trace.map(t => <li key={t.source + t.detail}><b>{t.source}</b><span>{t.detail}</span></li>)}
            </ul>
          </DismissableDetails>
        </>}
      </section>
    </div>)}

    {editRequest && <Modal title={t('اطلب تعديل من الفريق')} onClose={() => setEditRequest(null)} footer={<>
      <button className="button button-outline" onClick={() => setEditRequest(null)}>{t('إلغاء')}</button>
      <button className="button button-primary" onClick={() => {
        store.requestExecution(editRequest, 'edit', editNote)
        setEditRequest(null)
        setEditNote('')
      }}>{t('ابعت الطلب')}</button>
    </>}>
      <p className="muted-note">{t('الطلب بيوصل للفريق في «طلبات التنفيذ» ومعاه اسم علامتك والقطعة والملاحظة اللي هتكتبها. المحتوى نفسه ما بيتبعتش لحد تاني.')}</p>
      <label className="field full-field"><span>{t('إيه اللي عايز يتظبط؟')}<small className="field-optional">{t('اختياري')}</small></span>
        <textarea rows={3} maxLength={300} value={editNote} onChange={e => setEditNote(e.target.value)}
          placeholder={t('مثال: النص طويل شوية، عايزه أقصر وأقرب للهجة السعودية.')} />
        <small className="field-note">{arabicDigits(editNote.trim().length)} من ٣٠٠ حرفًا.</small>
      </label>
    </Modal>}
    {deleting && <Modal
      title={t('حذف منشور من المكتبة')}
      onClose={() => setDeleteId(null)}
      footer={<>
        <button className="button button-outline" onClick={() => setDeleteId(null)}>{t('إلغاء')}</button>
        <button className="button button-danger" onClick={() => {
          store.deletePiece(deleting.id)
          if (selectedId === deleting.id) setSelectedId(null)
          setDeleteId(null)
        }}>{t('حذف نهائي')}</button>
      </>}
    >
      <p>هيتحذف «{deleting.title || 'من غير عنوان'}» نهائيًا من المكتبة، ونسخته ({deleting.dnaVersionLabel}) تروح معاه. الحذف ما بيترجعش.</p>
    </Modal>}
  </div>
}

/** نموذج موحّد لإضافة محتوى من بره المنصة وتعديله: نفس حقول التقويم. */
function PieceForm({ initial, submitLabel, allowApproved, onSubmit, onCancel }: {
  initial?: { title: string; body: string; channels: string[]; typeId: string; marketId?: string; formatId?: string; designerBrief: string; status: PieceStatus }
  submitLabel: string
  /** «أضف محتوى من بره» بس: العميل عنده محتوى معتمد جاهز يرفعه. */
  allowApproved?: boolean
  onSubmit: (value: { title: string; body: string; channels: string[]; typeId: string; marketId: string; formatId: string; designerBrief: string; status: PieceStatus; approved?: boolean }) => void
  onCancel: () => void
}) {
  const store = useBrandData()
  const [title, setTitle] = useState(initial?.title ?? '')
  const [body, setBody] = useState(initial?.body ?? '')
  const [channels, setChannels] = useState<string[]>(initial?.channels.length ? initial.channels : ['instagram'])
  const [typeId, setTypeId] = useState(initial?.typeId ?? 'social')
  // السوق بيفتح على سوق المساحة، والشكل على أشكال النوع المختار — نفس مصدر
  // الاستوديو بالحرف، فالمستورد ما بياخدش سوقًا ولا شكلًا من دماغه.
  const [marketId, setMarketId] = useState(initial?.marketId ?? store.workspaceMarketId ?? store.markets.find(m => m.id === 'eg')?.id ?? store.markets[0]?.id ?? '')
  const [formatId, setFormatId] = useState(initial?.formatId ?? '')
  const [brief, setBrief] = useState(initial?.designerBrief ?? '')
  const type = CONTENT_TYPES.find(t => t.id === typeId)
  const formats = type?.formats ?? []
  const chosenFormat = formats.length === 1 ? formats[0] : formats.find(f => f.id === formatId)
  // في الإضافة الجديدة الشكل مطلوب لما النوع له أكتر من شكل. في التعديل بنسيب
  // القطعة القديمة تتعدّل من غير ما نوقفها على شكل ما اختارتهوش.
  const formatMissing = !!allowApproved && formats.length > 1 && !chosenFormat
  const [status, setStatus] = useState<PieceStatus | 'approved'>(initial?.status ?? 'draft')
  const toggle = (id: string) => setChannels(current => current.includes(id)
    ? (current.length > 1 ? current.filter(x => x !== id) : current)
    : [...current, id])
  return <section className="panel manual-form">
    <SectionTitle title={t('محتوى من بره المنصة')} subtitle={t('محتوى قديم أو اتعمل بره: اكتبه هنا، ينزل المكتبة زي أي قطعة، وتقدر تحطه في التقويم.')} />
    <div className="form-grid">
      <label className="field full-field"><span>{t('الموضوع / الكابشن')}</span>
        <textarea rows={3} value={title} onChange={e => setTitle(e.target.value)} placeholder={t('اكتب الموضوع أو الكابشن زي ما هو')} />
      </label>
      <label className="field full-field"><span>{t('النص الكامل (اختياري)')}</span>
        <textarea rows={3} value={body} onChange={e => setBody(e.target.value)} placeholder={t('لو فيه نص أطول، حطه هنا')} />
      </label>
      <div className="field full-field"><span>{t('المنصات')}</span>
        <div className="chip-row">
          {PLATFORM_MARKS.map(mark => <button type="button" key={mark.id} className={`chip ${channels.includes(mark.id) ? 'active' : ''}`} onClick={() => toggle(mark.id)}>{mark.label}</button>)}
        </div>
      </div>
      <label className="field"><span>{t('نوع المحتوى')}</span>
        <select value={typeId} onChange={e => {
          const next = CONTENT_TYPES.find(t => t.id === e.target.value)
          setTypeId(e.target.value)
          setFormatId(next && next.formats.length === 1 ? next.formats[0].id : '')
        }}>
          {CONTENT_TYPES.map(ct => <option key={ct.id} value={ct.id}>{tr(ct.label)}</option>)}
        </select>
      </label>
      {formats.length > 0 && <label className="field"><span>الشكل {allowApproved && formats.length > 1 ? <i className="req">*</i> : null}</span>
        <select value={chosenFormat?.id ?? ''} onChange={e => setFormatId(e.target.value)}>
          {formats.length > 1 && !chosenFormat && <option value="">{t('اختر…')}</option>}
          {formats.map(f => <option key={f.id} value={f.id}>{tr(f.label)}</option>)}
        </select>
      </label>}
      <label className="field"><span>{t('السوق')}</span>
        <select value={marketId} onChange={e => setMarketId(e.target.value)}>
          {store.markets.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </label>
      <label className="field"><span>{t('الحالة')}</span>
        <select value={status} onChange={e => setStatus(e.target.value as PieceStatus)}>
          {(['idea', 'draft', 'review'] as PieceStatus[]).map(state => <option key={state} value={state}>{tr(statusLabel[state])}</option>)}
          {allowApproved && <option value="approved">{t('معتمد')}</option>}
        </select>
      </label>
      <label className="field full-field"><span>{t('بريف المصمم')}</span>
        <textarea rows={2} value={brief} onChange={e => setBrief(e.target.value)} placeholder={t('إيه اللي التصميم محتاجه؟')} />
      </label>
    </div>
    <div className="form-actions">
      <button className="button button-primary" disabled={!title.trim() || formatMissing} onClick={() => onSubmit({
        title: title.trim(), body, channels, typeId, marketId, formatId: chosenFormat?.id ?? '', designerBrief: brief,
        status: status === 'approved' ? 'published' : status,
        approved: status === 'approved',
      })}>{submitLabel}</button>
      {formatMissing && <span className="muted-note">{t('اختار الشكل الأول — ريل وكاروسيل ومنشور صورة مش مخرَج واحد.')}</span>}
      {status === 'approved' && <span className="muted-note">{t('هيتحفظ «منشور» بتاريخ اعتماد، وبيدخل أمثلة الأسلوب في التوليد.')}</span>}
      <button className="button button-outline" onClick={onCancel}>{t('إلغاء')}</button>
    </div>
  </section>
}
