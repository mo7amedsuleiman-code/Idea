// The brand's profile on the dashboard: its logo and the three account links.
//
// An empty profile says so and offers the action; it never shows a field that
// does nothing. The logo is downscaled here, in the browser, before it is
// stored — the workspace document that syncs to the server has a hard cap.

import { t as tr, t, tf, num } from '../../i18n'
import { useRef, useState } from 'react'
import { Facebook, Instagram, Linkedin, Image as ImageIcon, Trash2, Upload } from 'lucide-react'
import { arabicDigits } from '../../data/brand'
import { useBrandData } from './store'
import { LOGO_MAX_PX, LANGUAGE_PURPOSES, SOCIALS, UNNAMED_BRAND, compressLogo, normalizeLink, type BrandKind, type BrandLanguage, type BrandLinkId, type BrandLinks, type BrandReference } from './profile'
import { compressForLibrary, deleteImage, saveImage } from '../../lib/images'
import { useSession } from '../../lib/session'
import { DIALECT_OPTIONS, PROFILE_LANGUAGES, type ProfileLanguage } from '../../data/brand'

const ICONS = { facebook: Facebook, instagram: Instagram, linkedin: Linkedin }

const EMPTY_DRAFT: Record<BrandLinkId, string> = { facebook: '', instagram: '', linkedin: '' }

export function BrandProfileCard() {
  const store = useBrandData()
  const { profile } = store
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Record<BrandLinkId, string>>(EMPTY_DRAFT)
  const [name, setName] = useState('')
  const [about, setAbout] = useState('')
  const [errors, setErrors] = useState<Partial<Record<BrandLinkId, string>>>({})
  const [kind, setKind] = useState<BrandKind>('marketing')
  const [imageStyle, setImageStyle] = useState('')
  const [languages, setLanguages] = useState<BrandLanguage[]>([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const openEditor = () => {
    setName(profile.name ?? '')
    setAbout(profile.about ?? '')
    setDraft({
      facebook: profile.links.facebook ?? '',
      instagram: profile.links.instagram ?? '',
      linkedin: profile.links.linkedin ?? '',
    })
    setKind(profile.kind ?? 'marketing')
    setImageStyle(profile.imageStyle ?? '')
    setLanguages((profile.languages ?? []).map(l => ({ ...l })))
    setErrors({})
    setNote('')
    setEditing(true)
  }

  const pick = async (file?: File | null) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setNote('الملف ده مش صورة. اختر صورة PNG أو JPG أو SVG.')
      return
    }
    setNote('')
    setBusy(true)
    try {
      const logo = await compressLogo(file)
      store.setLogo(logo)
    } catch {
      setNote('الصورة دي مش مقروءة. جرّب صورة تانية.')
    } finally {
      setBusy(false)
    }
  }

  // صور مرجعية للعلامة: منتجاتها، ناسها، أماكنها. الصورة بتتخزن في D1،
  // ووصفها اللي بيكتبه الشخص هو اللي بيدخل بريف كل صورة بتتولد.
  const session = useSession()
  const token = session.token
  const workspaceId = session.activeWorkspace?.id ?? null
  const [refBusy, setRefBusy] = useState(false)
  const [refNote, setRefNote] = useState('')
  const references: BrandReference[] = profile.references ?? []

  const addReferences = async (files?: FileList | null) => {
    const list = Array.from(files || []).filter(file => file.type.startsWith('image/')).slice(0, 6)
    if (!list.length) return
    if (!token || !workspaceId) { setRefNote('سجّل الدخول الأول عشان الصور تتخزن.'); return }
    setRefBusy(true)
    setRefNote('')
    try {
      const added: BrandReference[] = []
      for (const file of list) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result || ''))
          reader.onerror = () => reject(new Error('read'))
          reader.readAsDataURL(file)
        })
        const packed = await compressForLibrary(dataUrl)
        const saved = await saveImage(token, workspaceId, {
          data: packed.data, title: file.name.slice(0, 80) || 'صورة مرجعية', shape: 'brand_ref', width: packed.width, height: packed.height,
        })
        if (saved?.id) added.push({ id: saved.id, title: file.name.slice(0, 80) || 'صورة مرجعية', caption: '' })
      }
      if (!added.length) { setRefNote('الصور ما اتحفظتش. جرّب تاني.'); return }
      store.saveReferences([...references, ...added])
      setRefNote(`اتضافت ${added.length} صورة. اكتب وصف كل صورة عشان تدخل بريف التوليد.`)
    } catch (err) {
      setRefNote(err instanceof Error && err.message ? err.message : 'الصور ما اتحفظتش.')
    } finally {
      setRefBusy(false)
    }
  }

  const setCaption = (id: string, caption: string) =>
    store.saveReferences(references.map(item => (item.id === id ? { ...item, caption } : item)))

  const removeReference = async (id: string) => {
    store.saveReferences(references.filter(item => item.id !== id))
    if (token && workspaceId) { try { await deleteImage(token, workspaceId, id) } catch { /* الصورة اتشالت من البروفايل */ } }
  }

  const save = () => {
    const next: BrandLinks = {}
    const found: Partial<Record<BrandLinkId, string>> = {}
    for (const social of SOCIALS) {
      const raw = draft[social.id].trim()
      if (!raw) continue
      const url = normalizeLink(raw)
      if (!url) { found[social.id] = 'اكتب لينك صحيح، مثل ' + social.placeholder; continue }
      next[social.id] = url
    }
    setErrors(found)
    if (Object.keys(found).length) return
    store.saveProfileDetails({
      name, about, links: next, kind,
      // اللغة بلا لهجة مش لغة: الصفوف الناقصة بتتشال بدل ما تتحفظ فاضية.
      languages: languages.filter(l => l.dialect).map(l => ({ ...l, other: l.other?.trim() || undefined })),
      imageStyle,
    })
    setEditing(false)
  }

  const linked = SOCIALS.filter(social => profile.links[social.id])
  // The empty card becomes one line of setup that disappears once the brand has
  // a name, a logo and one account. A half-empty card is a lot of space for a
  // task the person already knows they have.
  const setupSteps = [!!profile.name?.trim(), !!profile.logo, linked.length > 0]
  const setupDone = setupSteps.filter(Boolean).length
  const incomplete = setupDone < setupSteps.length

  if (incomplete && !editing) return <section className="panel setup-banner">
    <span className="setup-banner-icon" aria-hidden="true"><ImageIcon size={18} /></span>
    <div className="setup-banner-copy">
      <strong>{tr('أكمل إعداد علامتك')}</strong>
      <small>{tr('الاسم والشعار وحساب واحد على الأقل — تظهر هويتك في كل نص يخرج من المساحة.')}</small>
    </div>
    <span className="setup-banner-count">{tf('{done} من {total}', { done: num(setupDone), total: num(setupSteps.length) })}</span>
    <button className="button button-outline button-small" onClick={openEditor}>{tr('إكمال الإعداد')}</button>
  </section>

  return <section className="panel profile-card">
    <div className="profile-top">
      {profile.logo
        ? <img className="profile-logo" src={profile.logo} alt={tf('شعار {name}', { name: tr(store.brandName) })} />
        : <span className="profile-logo is-empty" aria-hidden="true"><ImageIcon size={20} /></span>}
      <div className="profile-id">
        <strong>{profile.name?.trim() || tr(UNNAMED_BRAND)}</strong>
        <small>{profile.about?.trim() || tr('بروفايل العلامة')}</small>
      </div>
      {!editing && linked.length > 0 && <div className="profile-links">
        {linked.map(social => {
          const Icon = ICONS[social.id]
          return <a key={social.id} className={`profile-link is-${social.id}`} href={profile.links[social.id]} target="_blank" rel="noopener noreferrer" aria-label={social.label} title={social.label}>
            <Icon size={16} />
          </a>
        })}
      </div>}
      <button className="button button-outline button-small" onClick={() => (editing ? setEditing(false) : openEditor())}>
        {editing ? 'إغلاق' : 'تعديل البروفايل'}
      </button>
    </div>

    {!editing && (!profile.logo || linked.length === 0 || !profile.name) && <div className="profile-view">
      {!profile.name && <p className="muted-note">{tr('لم تُضف اسم العلامة بعد.')}</p>}
      {linked.length === 0 && <p className="muted-note">{tr('لم تُضف لينكات حسابات بعد.')}</p>}
      {!profile.logo && <p className="muted-note">{tr('لم تُضف صورة للعلامة بعد — تُضاف من «تعديل البروفايل» وتظهر هنا وفي أعلى المساحة.')}</p>}
    </div>}

    {editing && <div className="profile-edit">
      <div className="profile-info">
        <label className="field">
          <span>{tr('اسم العلامة')}</span>
          <input value={name} onChange={event => setName(event.target.value)} placeholder={tr('اكتب اسم علامتك')} aria-label={tr('اسم العلامة')} />
        </label>
        <label className="field">
          <span>{tr('وصف قصير')}</span>
          <textarea rows={2} value={about} onChange={event => setAbout(event.target.value)} placeholder={tr('سطر أو اتنين تعرّف بعلامتك')} aria-label={tr('وصف قصير للعلامة')} />
        </label>
      </div>

      <div className="profile-fields">
        <label className="field">
          <span>{tr('نوع العلامة')}</span>
          <select value={kind} onChange={event => setKind(event.target.value as BrandKind)} aria-label={tr('نوع العلامة')}>
            <option value="marketing">{tr('تسويقية — بتكلم عملاء')}</option>
            <option value="institutional">{tr('مؤسسية — بتكلم موظفين')}</option>
          </select>
          <small className="field-note">{tr('بيحدد شريحة أنماط الكتابة: موظفين للمؤسسية، أو شريحة عملاء للتسويقية.')}</small>
        </label>
      </div>

      <div className="profile-fields">
        <label className="field">
          <span>{tr('ستايل الصور')}</span>
          <textarea rows={3} value={imageStyle} onChange={event => setImageStyle(event.target.value)} placeholder={tr('مثال: تصوير فوتوغرافي واقعي، إضاءة نهارية طبيعية، ألوان دافية')} aria-label={tr('ستايل الصور')} />
          <small className="field-note">{tr('برومبت الستايل اللي بيتحط في كل صورة بتتولد من القطع. لو سايبه فاضي، بنستخدم ستايل افتراضي موحّد. النص العربي والألوان والمقاسات بتتحدد من الكود.')}</small>
        </label>
      </div>

      <div className="profile-edit-references">
        <div className="bi-subhead"><h3>{tr('صور مرجعية للعلامة')}</h3><span>{tr('منتجاتك، ناسك، أماكنك — والوصف اللي بتكتبه بيدخل بريف كل صورة')}</span></div>
        <div className="profile-edit-logo">
          <label className="button button-outline button-small">
            <Upload size={14} />{refBusy ? 'جارٍ الرفع…' : 'إضافة صور'}
            <input type="file" accept="image/*" multiple hidden onChange={event => { void addReferences(event.target.files); event.target.value = '' }} />
          </label>
          <small className="field-note">{references.length ? `${references.length} صورة مرفوعة` : 'مفيش صور مرجعية بعد'}</small>
        </div>
        {refNote && <p className="muted-note">{refNote}</p>}
        {references.map(item => <div className="brand-language-row" key={item.id}>
          <input aria-label={tr('وصف الصورة المرجعية')} value={item.caption} placeholder={tr('وصف قصير: إيه اللي في الصورة؟')} onChange={event => setCaption(item.id, event.target.value)} />
          <button className="icon-button" aria-label={tr('حذف الصورة المرجعية')} onClick={() => void removeReference(item.id)}><Trash2 size={15} /></button>
        </div>)}
      </div>

      <div className="profile-edit-languages">
        <div className="bi-subhead"><h3>{tr('لغات العلامة')}</h3><span>{tr('كل لغة بغرضها: العملاء، الموظفين، الموقع… والمحتوى بيتكتب بواحدة منهم')}</span>
          <button className="text-button" onClick={() => setLanguages(current => [...current, { id: `bl-${Date.now().toString(36)}-${current.length}`, language: 'ar', dialect: 'eg', purpose: 'customers' }])}>{tr('+ لغة')}</button>
        </div>
        {languages.length === 0 && <p className="muted-note">{tr('مفيش لغات مضافة. أضف لغة واحدة على الأقل عشان أنماط الكتابة تختار منها.')}</p>}
        {languages.map(entry => <div className="brand-language-row" key={entry.id}>
          <select aria-label={tr('اللغة')} value={entry.language} onChange={event => {
            const language = event.target.value as ProfileLanguage
            setLanguages(current => current.map(l => l.id === entry.id ? { ...l, language, dialect: DIALECT_OPTIONS(language)[0].id, other: undefined } : l))
          }}>
            {PROFILE_LANGUAGES.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
          <select aria-label={tr('اللهجة')} value={entry.dialect} onChange={event => setLanguages(current => current.map(l => l.id === entry.id ? { ...l, dialect: event.target.value } : l))}>
            {DIALECT_OPTIONS(entry.language === 'en' ? 'en' : 'ar').map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
          {entry.dialect === 'other' && <input aria-label={tr('اسم اللهجة')} value={entry.other ?? ''} placeholder={tr('اسم اللهجة')} onChange={event => setLanguages(current => current.map(l => l.id === entry.id ? { ...l, other: event.target.value } : l))} />}
          <select aria-label={tr('الغرض')} value={entry.purpose} onChange={event => setLanguages(current => current.map(l => l.id === entry.id ? { ...l, purpose: event.target.value as BrandLanguage['purpose'] } : l))}>
            {LANGUAGE_PURPOSES.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          <button className="icon-button" aria-label={tr('حذف اللغة')} onClick={() => setLanguages(current => current.filter(l => l.id !== entry.id))}><Trash2 size={14} /></button>
        </div>)}
      </div>

      <div className="profile-edit-logo">
        <button className="button button-outline button-small" onClick={() => fileRef.current?.click()} disabled={busy}>
          <Upload size={14} />{busy ? 'جارٍ تصغير الصورة…' : profile.logo ? 'تغيير الصورة' : 'اختيار صورة'}
        </button>
        {profile.logo && <button className="button button-outline button-small" onClick={() => store.setLogo(undefined)}>
          <Trash2 size={14} />{tr('حذف الصورة')}</button>}
        <span className="muted-note">تُصغَّر الصورة تلقائيًا إلى {LOGO_MAX_PX} بكسل قبل الحفظ.</span>
        <input ref={fileRef} className="profile-file" type="file" accept="image/*" onChange={event => { pick(event.target.files?.[0]); event.target.value = '' }} />
      </div>

      <div className="profile-fields">
        {SOCIALS.map(social => <label className="field" key={social.id}>
          <span>{social.label}</span>
          <input
            dir="ltr"
            value={draft[social.id]}
            placeholder={social.placeholder}
            aria-label={social.label}
            onChange={event => setDraft(current => ({ ...current, [social.id]: event.target.value }))}
          />
          {errors[social.id] && <small className="profile-error">{errors[social.id]}</small>}
        </label>)}
      </div>

      {note && <p className="profile-error">{note}</p>}

      <div className="profile-actions">
        <button className="button button-primary button-small" onClick={save}>{tr('حفظ البروفايل')}</button>
        <button className="button button-outline button-small" onClick={() => setEditing(false)}>{tr('إلغاء')}</button>
      </div>
    </div>}
  </section>
}
