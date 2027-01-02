// «توليد صور»: شاشة لوحدها، مش جوه التفريغ.
//
// المصدر إما نص بيكتبه، أو قطعة محفوظة من المكتبة (كاروسيل/بوست/مقال). النداء
// واحد: المحرك بيكتب الست خانات، والوركر يبعتهم لـflux، وبعدها التطبيق بيركّب
// النص العربي على الصورة في المتصفح. الصورة بتفضل في الذاكرة بس.

import { t as tr, t, tf, num } from '../../i18n'
import { useMemo, useState } from 'react'
import { Image as ImageIcon, Sparkles } from 'lucide-react'
import { useSession } from '../../lib/session'
import { useBrandData } from '../brand/store'
import type { ContentPiece } from '../../data/content'
import { ASPECTS, composeImage, downloadImage, generateImage, imageTextFor, type Aspect } from '../transcribe/image'
import { compressForLibrary, saveImage } from '../../lib/images'
import type { DerivedOutput, ShapeId } from '../transcribe/derive'
import './images.css'

type AspectId = 'square' | 'portrait' | 'story' | 'wide'

const ASPECT_CHOICES: { id: AspectId; label: string; hint: string; aspect: Aspect }[] = [
  { id: 'square', label: '1:1', hint: 'بوست', aspect: ASPECTS.posts },
  { id: 'portrait', label: '4:5', hint: 'كاروسيل', aspect: ASPECTS.carousel },
  { id: 'story', label: '9:16', hint: 'ستوري', aspect: ASPECTS.story },
  { id: 'wide', label: '16:9', hint: 'مقال', aspect: ASPECTS.article },
]

/** شكل القطعة المحفوظة من شكل الكتابة بتاعها. */
const shapeOfPiece = (piece: ContentPiece): ShapeId => {
  const format = String(piece.formatId || '').toLowerCase()
  if (format === 'carousel') return 'carousel'
  if (format === 'article') return 'article'
  return 'posts'
}

/** القطعة المحفوظة بشكل الشاشة بتقراه. */
const asOutput = (piece: ContentPiece): DerivedOutput => ({
  shape: shapeOfPiece(piece),
  title: piece.title || '',
  body: piece.body || '',
  cta: piece.cta || '',
  score: 0,
  notes: [],
  at: '',
})

/** أول سطر قوي من نص حر: أول سطر قصير، أو أول جملة. */
function linesFromText(text: string) {
  const clean = String(text || '').replace(/\r/g, '').split('\n').map(line => line.trim()).filter(Boolean)
  const first = clean[0] || ''
  const heading = first.length <= 90 ? first : `${first.slice(0, 87).trim()}…`
  const rest = first.length <= 90 ? clean.slice(1).join(' ') : `${first.slice(90)} ${clean.slice(1).join(' ')}`
  const line = String(rest || '').replace(/\s+/g, ' ').trim()
  return { heading, line: line.length > 150 ? `${line.slice(0, 147).trim()}…` : line }
}

export function ImageStudio() {
  const { token, activeWorkspace } = useSession()
  const workspaceId = activeWorkspace?.id || ''
  const brand = useBrandData()
  const pieces = brand.pieces || []

  const [source, setSource] = useState<'text' | 'piece'>('text')
  const [text, setText] = useState('')
  const [pieceId, setPieceId] = useState('')
  const [aspectId, setAspectId] = useState<AspectId>('portrait')
  const [styleOverride, setStyleOverride] = useState('')
  const [heading, setHeading] = useState('')
  const [line, setLine] = useState('')
  const [photo, setPhoto] = useState('')
  const [composed, setComposed] = useState('')
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [savedNote, setSavedNote] = useState('')
  // ربط الصورة بقطعة: الاعتماد بعد كده بياخد الصورة معاها في نفس الإدخال.
  const [linkPieceId, setLinkPieceId] = useState('')

  const chosen = useMemo(() => pieces.find(piece => piece.id === pieceId) || null, [pieces, pieceId])
  const aspect = ASPECT_CHOICES.find(choice => choice.id === aspectId)?.aspect ?? ASPECTS.carousel

  const pickPiece = (id: string) => {
    setPieceId(id)
    const piece = pieces.find(item => item.id === id)
    if (!piece) return
    const source = asOutput(piece)
    const picked = imageTextFor(source, 0)
    // عنوان القطعة أوضح من أول سطر في متنها، والهاشتاجات مش سطر يتقرا على صورة.
    const firstReal = (value: string) => String(value || '').split('\n').map(text => text.trim()).filter(text => text && !text.startsWith('#')).join(' ')
    setHeading(piece.title?.trim() || picked.heading)
    setLine(firstReal(picked.line) || firstReal(piece.body).slice(0, 150) || '')
    // المقاس الافتراضي يتبع شكل القطعة.
    const shape = shapeOfPiece(piece)
    setAspectId(shape === 'carousel' ? 'portrait' : shape === 'article' ? 'wide' : 'square')
    setText([piece.title, piece.body, piece.cta].map(part => String(part || '').trim()).filter(Boolean).join('\n\n'))
    setNote('')
  }

  const useText = (value: string) => {
    setText(value)
    const picked = linesFromText(value)
    setHeading(picked.heading)
    setLine(picked.line)
  }

  // التركيب من غير نداء جديد: نفس الصورة، والنص اللي عدّله هو.
  const recompose = async (photoUrl = photo, nextHeading = heading, nextLine = line) => {
    if (!photoUrl) return
    const out = await composeImage(photoUrl, { heading: nextHeading, line: nextLine, aspect, brandName: brand.brandName })
    setComposed(out)
  }

  const generate = async () => {
    const body = String(text || '').trim()
    if (!heading && !body) { setError('اكتب نص أو اختار قطعة محفوظة الأول.'); return }
    setBusy(true)
    setError('')
    setNote('')
    try {
      const shape: ShapeId = source === 'piece' && chosen ? shapeOfPiece(chosen) : 'posts'
      const res = await generateImage({
        token,
        title: heading || linesFromText(body).heading,
        line: line || linesFromText(body).line,
        shape,
        aspect,
        style: styleOverride || brand.profile?.imageStyle,
      })
      if (!res.ok) { setError(res.error); return }
      setPhoto(res.photo)
      setPrompt(res.prompt)
      const nextComposed = await composeImage(res.photo, { heading, line, aspect, brandName: brand.brandName })
      setComposed(nextComposed)
      // لو مربوطة بقطعة، بتتحفظ معاها على طول — مش محتاجة ضغطة «حفظ في المكتبة».
      if (linkPieceId) {
        const packed = await compressForLibrary(nextComposed)
        const saved = await saveImage(token, workspaceId, {
          data: packed.data,
          title: heading || line || 'صورة القطعة',
          shape: aspectId,
          width: packed.width,
          height: packed.height,
        })
        if (saved?.id) {
          const target = pieces.find(item => item.id === linkPieceId)
          const ids = [...(target?.imageIds || []), saved.id].filter((id, i, all) => all.indexOf(id) === i)
          brand.editRow(linkPieceId, { imageId: ids[0], imageIds: ids })
          setSavedNote(`الصورة اتولدت واتحفظت مع القطعة على طول (${Math.round(packed.bytes / 1024)} ك.ب). اعتماد القطعة بياخدها معاها.`)
          return
        }
      }
      setNote('الصورة اتولدت واتركّب عليها النص. عدّل النص واضغط «طبّق النص» من غير نداء جديد.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر توليد الصورة.')
    } finally {
      setBusy(false)
    }
  }

  // الحفظ في المكتبة: ضغط ثم رفع. لو الصورة كبيرة بعد الضغط، الرسالة بتقول
  // الحجم والحد بدل ما ترفض من غير سبب.
  const saveToLibrary = async () => {
    if (!composed) return
    setSaving(true)
    setSavedNote('')
    setError('')
    try {
      const packed = await compressForLibrary(composed)
      const res = await saveImage(token, workspaceId, {
        data: packed.data,
        title: heading || line || 'صورة من توليد صور',
        shape: aspectId,
        width: packed.width,
        height: packed.height,
      })
      if (!res?.id) throw new Error('الصورة ما اتحفظتش. جرّب تاني.')
      if (linkPieceId) {
        const target = pieces.find(item => item.id === linkPieceId)
        const ids = [...(target?.imageIds || []), res.id].filter((id, i, all) => all.indexOf(id) === i)
        brand.editRow(linkPieceId, { imageId: ids[0], imageIds: ids })
      }
      setSavedNote(`اتحفظت في المكتبة (${Math.round(packed.bytes / 1024)} ك.ب، ${packed.width}×${packed.height}). هتلاقيها في «مكتبة المحتوى» ← «الصور».`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'الصورة ما اتحفظتش.')
    } finally {
      setSaving(false)
    }
  }

  return <div className="img-page">
    <header className="img-head">
      <span className="tx-eyebrow">{tr('توليد صور')}</span>
      <h1>{tr('صورة من نصك أو من قطعة جاهزة')}</h1>
      <p>{tr('المحرك بيكتب وصف الصورة، وموديل الصور بيرسمها، والتطبيق بيحط النص العربي عليها بخط العلامة — من غير أي حروف جوه الصورة نفسها.')}</p>
    </header>

    <section className="tx-card">
      <div className="tx-card-head"><h2>{tr('المصدر')}</h2><span>{source === 'text' ? t('نص جديد') : chosen ? t('قطعة محفوظة') : t('اختار قطعة')}</span></div>
      <div className="img-source-tabs">
        <button type="button" className={`img-chip ${source === 'text' ? 'is-on' : ''}`} onClick={() => setSource('text')}>{tr('نص جديد')}</button>
        <button type="button" className={`img-chip ${source === 'piece' ? 'is-on' : ''}`} onClick={() => setSource('piece')}>{tr('من قطعة محفوظة')}</button>
      </div>

      {source === 'text'
        ? <label className="img-field">
          <span>{tr('النص')}</span>
          <textarea rows={5} value={text} onChange={event => useText(event.target.value)} placeholder={tr('اكتب الفكرة أو الفقرة اللي عايز صورة عنها')} aria-label={tr('نص الصورة')} />
          <small className="field-note">{tr('أول سطر قوي في النص هو اللي بيتحط على الصورة، وتقدر تعدّله تحت قبل التنزيل.')}</small>
        </label>
        : <>
          <label className="img-field">
            <span>{tr('القطعة')}</span>
            <select value={pieceId} onChange={event => pickPiece(event.target.value)} aria-label={tr('قطعة محفوظة')}>
              <option value="">{tr('اختار قطعة…')}</option>
              {pieces.map(piece => <option key={piece.id} value={piece.id}>
                {`${tr(piece.formatLabel || piece.typeLabel || 'محتوى')} — ${piece.title || t('بدون عنوان')}`}
              </option>)}
            </select>
            {pieces.length === 0 && <small className="field-note">{tr('مفيش قطع محفوظة في المكتبة لسه. اكتب نصك في «نص جديد» أو ولّد قطعة من الاستوديو.')}</small>}
          </label>
          {chosen && <p className="img-piece-preview">{String(chosen.body || '').slice(0, 220)}{String(chosen.body || '').length > 220 ? '…' : ''}</p>}
        </>}

      <div className="img-row">
        <div className="img-field img-field-inline">
          <span>{tr('المقاس')}</span>
          <div className="img-chips">
            {ASPECT_CHOICES.map(choice => <button type="button" key={choice.id} className={`img-chip ${aspectId === choice.id ? 'is-on' : ''}`} onClick={() => setAspectId(choice.id)}>
              {choice.label}<small>{tr(choice.hint)}</small>
            </button>)}
          </div>
        </div>
      </div>

      <label className="img-field">
        <span>{tr('ستايل الصور (اختياري)')}</span>
        <textarea rows={2} value={styleOverride} onChange={event => setStyleOverride(event.target.value)} placeholder={brand.profile?.imageStyle || 'ستايل العلامة الافتراضي'} aria-label={tr('ستايل الصور')} />
        <small className="field-note">{tr('فاضي = ستايل العلامة المحفوظ في البروفايل، ولو هو كمان فاضي بنستخدم الستايل الافتراضي.')}</small>
      </label>

      <label className="img-field">
        <span>{tr('اربط الصورة بقطعة (اختياري)')}</span>
        <select value={linkPieceId} onChange={event => setLinkPieceId(event.target.value)} aria-label={tr('اربط بقطعة')}>
          <option value="">{tr('بدون ربط')}</option>
          {pieces.map(piece => <option key={piece.id} value={piece.id}>{`${tr(piece.formatLabel || piece.typeLabel || 'محتوى')} — ${piece.title || t('بدون عنوان')}`}</option>)}
        </select>
        <small className="field-note">{tr('لو ربطتها، بتظهر مع نص القطعة في نفس إدخال المكتبة، وبتنزل معاها عند الاعتماد.')}</small>
      </label>

      <div className="img-actions">
        <button type="button" className="button button-primary" onClick={() => void generate()} disabled={busy}>
          <Sparkles size={16} />{busy ? t('بيتصوّر…') : composed ? t('ولّد صورة تانية') : t('ولّد الصورة')}
        </button>
      </div>
      {error && <p className="tx-error">{error}</p>}
      {note && <p className="img-note">{note}</p>}
    </section>

    <section className="tx-card">
      <div className="tx-card-head"><h2>{tr('النص على الصورة')}</h2><span>{aspect.w}×{aspect.h}</span></div>
      <div className="img-row">
        <label className="img-field">
          <span>{tr('العنوان على الصورة')}</span>
          <input value={heading} onChange={event => setHeading(event.target.value)} placeholder={tr('عنوان قصير')} aria-label={tr('العنوان على الصورة')} />
        </label>
        <label className="img-field">
          <span>{tr('السطر تحت العنوان')}</span>
          <input value={line} onChange={event => setLine(event.target.value)} placeholder={tr('سطر واحد')} aria-label={tr('السطر على الصورة')} />
        </label>
      </div>
      <div className="img-actions">
        <button type="button" className="button button-outline" onClick={() => void recompose()} disabled={!photo || busy}>{tr('طبّق النص')}</button>
        {composed && <button type="button" className="button button-outline" onClick={() => void saveToLibrary()} disabled={saving}>{saving ? 'بيتحفظ…' : 'حفظ في المكتبة'}</button>}
      </div>
      {savedNote && <p className="img-note">{savedNote}</p>}

      {composed
        ? <figure className="img-result">
          <img src={composed} alt={tr('الصورة بالنص العربي')} />
          <figcaption>
            <span className="img-result-meta">{aspect.w}×{aspect.h} · {brand.brandName}</span>
            <span className="img-result-actions">
              <button type="button" className="button button-outline button-small" onClick={() => downloadImage(composed, 'siyaq-image.jpg')}>{tr('تنزيل الصورة')}</button>
              <button type="button" className="button button-outline button-small" onClick={() => downloadImage(photo, 'siyaq-image-photo.jpg')}>{tr('الصورة الأصلية')}</button>
              <button type="button" className="button button-outline button-small" onClick={() => void generate()} disabled={busy}>{tr('صورة تانية')}</button>
              <button type="button" className="button button-outline button-small" onClick={() => { setPhoto(''); setComposed(''); setPrompt(''); setSavedNote(''); setNote('الصورة اتشالت من الشاشة. تقدر تولّد واحدة تانية.'); }}>{tr('حذف الصورة')}</button>
            </span>
          </figcaption>
        </figure>
        : <p className="tx-empty"><ImageIcon size={16} />{tr('لسه مفيش صورة. اكتب نص أو اختار قطعة، وبعدها اضغط «ولّد الصورة».')}</p>}

      {prompt && <details className="img-prompt"><summary>{tr('البرومبت اللي راح للموديل')}</summary><p dir="ltr">{prompt}</p></details>}
      {composed && !savedNote && <p className="img-note">{tr('الصورة في الشاشة بس لحد ما تحفظها: لو عملت تحديث للصفحة، بتروح وبتتولد تاني. لو ربطتها بقطعة، بتتحفظ معاها على طول.')}</p>}
    </section>
  </div>
}
