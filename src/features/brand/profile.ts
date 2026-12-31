// The brand's own face in the workspace: one logo and the three account links
// the product supports today.
//
// The logo is downscaled in the browser before it is stored, because the
// workspace document that syncs to the server is capped: a phone photo straight
// off the camera would blow that cap, so a big file is resized, never refused.

export type BrandLinkId = 'facebook' | 'instagram' | 'linkedin'
export type BrandLinks = Partial<Record<BrandLinkId, string>>

/** العلامة تسويقية ولا مؤسسية: ده اللي بيحدد شريحة أنماط الكتابة. */
export type BrandKind = 'marketing' | 'institutional'

/** كل لغة عند العلامة ليها غرض: العملاء، الموظفين، الموقع… */
export type LanguagePurpose = 'customers' | 'employees' | 'web' | 'other'

export const LANGUAGE_PURPOSES: { id: LanguagePurpose; label: string }[] = [
  { id: 'customers', label: 'لغة العملاء' },
  { id: 'employees', label: 'لغة الموظفين' },
  { id: 'web', label: 'لغة الموقع' },
  { id: 'other', label: 'غرض آخر' },
]

export interface BrandLanguage {
  id: string
  language: 'ar' | 'en'
  dialect: string
  /** اللهجة اللي كتبها بنفسه لما يختار «لهجة أخرى». */
  other?: string
  purpose: LanguagePurpose
}

export type BrandProfile = {
  /** The brand's own name, as the person writes it. Empty until they do. */
  name?: string
  /** One or two lines under the name. */
  about?: string
  logo?: string
  links: BrandLinks
  /** تسويقية أو مؤسسية: بيحدد شريحة النمط. */
  kind?: BrandKind
  /** لغات العلامة، كل واحدة بغرضها. */
  languages?: BrandLanguage[]
  /** «ستايل الصور»: برومبت الستايل اللي بيدخل خانة style/mode في كل صورة.
   *  فاضي = الستايل الافتراضي المدمج في الكود. */
  imageStyle?: string
  /** صور العلامة المرجعية: منتجاتها، ناسها، أماكنها. الوصف اللي بيكتبه الشخص
   *  هو اللي بيدخل بريف الصورة — الصورة نفسها متخزنة في D1 ومعاها المعرّف. */
  references?: BrandReference[]
}

export type BrandReference = { id: string; title: string; caption: string }

export const EMPTY_PROFILE: BrandProfile = { links: {}, kind: 'marketing', languages: [] }

/** What the screens say when the brand has no name yet: never a seeded one. */
export const UNNAMED_BRAND = 'علامتك'

/** The only three accounts the profile carries for now, in display order. */
export const SOCIALS: { id: BrandLinkId; label: string; placeholder: string }[] = [
  { id: 'facebook', label: 'فيسبوك', placeholder: 'facebook.com/اسم-صفحتك' },
  { id: 'instagram', label: 'إنستجرام', placeholder: 'instagram.com/اسم-حسابك' },
  { id: 'linkedin', label: 'لينكد إن', placeholder: 'linkedin.com/company/اسم-شركتك' },
]

/** The stored logo never exceeds this box on either side. */
export const LOGO_MAX_PX = 256
/** Roughly 66 KB of base64: small enough to sit inside the 2 MB workspace document. */
export const LOGO_MAX_CHARS = 90_000

/**
 * A link is stored as an absolute http(s) URL. A bare host («instagram.com/x»)
 * is accepted and upgraded, anything that is not a web address is refused so a
 * saved link can never be dead or a javascript: payload.
 */
export function normalizeLink(raw: string): string | null {
  const value = raw.trim()
  if (!value) return null
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value.replace(/^\/+/, '')}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (!url.hostname.includes('.')) return null
    return url.toString()
  } catch {
    return null
  }
}

const loadImage = (file: File): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => { URL.revokeObjectURL(url); resolve(image) }
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable image')) }
    image.src = url
  })

/**
 * Downscale any picked image to fit inside LOGO_MAX_PX and return a data URL.
 * PNG first so a transparent logo keeps its edges; JPEG takes over when the
 * PNG is still too heavy for the workspace document.
 */
export async function compressLogo(file: File): Promise<string> {
  const image = await loadImage(file)
  const widest = Math.max(image.width, image.height) || LOGO_MAX_PX
  const scale = Math.min(1, LOGO_MAX_PX / widest)
  const width = Math.max(1, Math.round(image.width * scale))
  const height = Math.max(1, Math.round(image.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('no canvas')
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, width, height)

  const png = canvas.toDataURL('image/png')
  if (png.length <= LOGO_MAX_CHARS) return png
  const jpeg = canvas.toDataURL('image/jpeg', 0.85)
  if (jpeg.length <= LOGO_MAX_CHARS) return jpeg
  return canvas.toDataURL('image/jpeg', 0.7)
}

/** The profile as stored on this device, for the shell outside the data provider. */
export function readStoredProfile(): BrandProfile {
  try {
    const raw = localStorage.getItem('siyaq.workspace')
    if (!raw) return EMPTY_PROFILE
    const envelope = JSON.parse(raw) as { data?: { profile?: BrandProfile } }
    const profile = envelope?.data?.profile
    if (!profile || typeof profile !== 'object') return EMPTY_PROFILE
    return {
      name: typeof profile.name === 'string' ? profile.name : undefined,
      about: typeof profile.about === 'string' ? profile.about : undefined,
      logo: typeof profile.logo === 'string' ? profile.logo : undefined,
      links: profile.links ?? {},
    }
  } catch {
    return EMPTY_PROFILE
  }
}

/** Tells the shell (the header) that the stored profile changed. */
export const announceProfile = () => {
  try { window.dispatchEvent(new CustomEvent('siyaq:profile')) } catch { /* no window */ }
}
