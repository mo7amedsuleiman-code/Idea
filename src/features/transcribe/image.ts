// توليد الصور من القطعة نفسها: صورة فوتوغرافية من Workers AI، وفوقها نص
// القطعة العربي في المتصفح.
//
// المحرك ما بيعرفش يكتب عربي جوه الصورة، فمفيش نص مطلوب منه أصلًا: البرومبت
// بيطلب صورة من غير أي حرف. والنص العربي بيتحط بعد كده على الصورة بالكانفس
// بخط العلامة (Cairo) ولون المساحة الأساسي، مع تدرّج غامق تحت النص عشان يتقرا
// على أي صورة. التنزيل بينزّل الصورة المركّبة، والصورة الخام ليها زرار لوحدها.

import { apiCall } from '../../lib/api'
import type { DerivedOutput, ShapeId } from './derive'
import { parseArticle, parseCarousel, parsePosts } from './derive'

export type Aspect = { w: number; h: number; label: string }

/** المقاس حسب الشكل: كاروسيل ٤:٥، ستوري ٩:١٦، بوست ١:١، مقال ١٦:٩. */
export const ASPECTS: Record<ShapeId | 'story', Aspect> = {
  carousel: { w: 864, h: 1080, label: '4:5' },
  posts: { w: 1024, h: 1024, label: '1:1' },
  article: { w: 1280, h: 720, label: '16:9' },
  story: { w: 720, h: 1280, label: '9:16' },
  // الريل سكريبت مالوش صورة مولّدة؛ المقاس هنا بس عشان النوع يبقى كامل.
  reel: { w: 720, h: 1280, label: '9:16' },
}

export const aspectFor = (shape: ShapeId): Aspect => ASPECTS[shape] ?? ASPECTS.posts

/** نص الشريحة أو القطعة اللي بيتكتب على الصورة: عنوان قصير + سطر واحد. */
export type ImageText = { heading: string; line: string }

const short = (value: string, max: number) => {
  const text = String(value || '').replace(/\s+/g, ' ').trim()
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trim()}…`
}

/** نص الصورة من القطعة: للكاروسيل شريحة محددة، وغير كده أقوى سطر في القطعة. */
export function imageTextFor(piece: DerivedOutput, slideIndex?: number): ImageText {
  if (piece.shape === 'carousel') {
    const { slides } = parseCarousel(piece.body)
    const slide = slides[Math.min(Math.max(slideIndex ?? 0, 0), Math.max(slides.length - 1, 0))]
    if (slide) return { heading: short(slide.heading || piece.title, 90), line: short(slide.body, 150) }
    return { heading: short(piece.title, 90), line: short(piece.body, 150) }
  }
  if (piece.shape === 'posts') {
    const posts = parsePosts(piece.body)
    const post = posts[Math.min(Math.max(slideIndex ?? 0, 0), Math.max(posts.length - 1, 0))]
    if (post) return { heading: short(post.hook || piece.title, 90), line: short(post.body, 150) }
    return { heading: short(piece.title, 90), line: short(piece.body, 150) }
  }
  const { blocks } = parseArticle(piece)
  const first = blocks.find(block => !block.heading && block.text)
  return { heading: short(piece.title, 90), line: short(first ? first.text : piece.body, 150) }
}

/** عدد شرائح الكاروسيل، عشان «صور كل الشرائح» تعرف تمشي على كام واحدة. */
export const slideCount = (piece: DerivedOutput) =>
  piece.shape === 'carousel' ? Math.max(parseCarousel(piece.body).slides.length, 1) : 1

export type ImageResult =
  | { ok: true; photo: string; prompt: string; fields?: Record<string, string>; ms?: number }
  | { ok: false; error: string }

type Ask = {
  token: string | null | undefined
  title: string
  line: string
  shape: ShapeId
  aspect: Aspect
  /** سطر الستايل الكامل: عالم السوق + ستايل العلامة + جودة التصوير. */
  style?: string
  /** كود السوق: بيتبعت لوحده كمان للوركر اللي بيعرف يقراه. */
  market?: string | null
  /** سطر عالم السوق لما ينطبق بس؛ فاضي معناه إنه اتشال بالكامل. */
  look?: string
}

/** نداء واحد للصورة: المحرك بيكتب الست خانات، والوركر يبعتهم لـflux ويرجّعها. */
export async function generateImage(ask: Ask): Promise<ImageResult> {
  try {
    const res = await apiCall<{ image?: string; prompt?: string; fields?: Record<string, string>; ms?: number }>(
      '/api/image',
      {
        title: ask.title,
        line: ask.line,
        shape: ask.shape,
        aspect: { w: ask.aspect.w, h: ask.aspect.h },
        style: String(ask.style || '').trim(),
        market: String(ask.market || '').trim(),
        look: String(ask.look || '').trim(),
      },
      { token: ask.token ?? undefined, timeoutMs: 150000 },
    )
    const photo = String(res?.image || '')
    if (!photo.startsWith('data:image/')) return { ok: false, error: 'الصورة رجعت فاضية. جرّب تاني.' }
    return { ok: true, photo, prompt: String(res?.prompt || ''), fields: res?.fields, ms: res?.ms }
  } catch (err) {
    return { ok: false, error: err instanceof Error && err.message ? err.message : 'تعذّر توليد الصورة.' }
  }
}

// ---- تركيب النص العربي على الصورة ----

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image()
  img.onload = () => resolve(img)
  img.onerror = () => reject(new Error('الصورة مش مقروءة'))
  img.src = src
})

const cssVar = (name: string, fallback: string) => {
  // لون المساحة الأساسي بيتقرا من جذر التطبيق الأول، لأنه هو اللي بيتغيّر مع
  // الثيم؛ ولو مش موجود، من الصفحة كلها.
  const roots = [document.querySelector('.app-root'), document.documentElement].filter(Boolean) as Element[]
  for (const root of roots) {
    const value = getComputedStyle(root).getPropertyValue(name).trim()
    if (value) return value
  }
  return fallback
}

/** أسطر النص بعد اللف، من غير ما الخط يصغر لحد ما يختفي. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) {
  const words = String(text || '').split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (ctx.measureText(next).width <= maxWidth) { current = next; continue }
    if (current) lines.push(current)
    current = word
    if (lines.length === maxLines) break
  }
  if (current && lines.length < maxLines) lines.push(current)
  if (lines.length === maxLines) {
    const rest = words.slice(lines.join(' ').split(/\s+/).length)
    if (rest.length) {
      let last = lines[maxLines - 1]
      while (ctx.measureText(`${last}…`).width > maxWidth && last.length > 4) last = last.slice(0, -2)
      lines[maxLines - 1] = `${last.trim()}…`
    }
  }
  return lines
}

// سطر أخير فيه كلمة واحدة لوحدها شكلها غلط: بنقسّم الكلام بالتساوي على نفس
// عدد السطور، ولو مش داخل، بننزّل المقاس درجة ونعيد. نفس القاعدة على كل المقاسات.
function splitEven(ctx: CanvasRenderingContext2D, words: string[], maxWidth: number, count: number) {
  if (words.length < count * 2) return null
  const per = Math.ceil(words.length / count)
  const lines: string[] = []
  for (let i = 0; i < words.length; i += per) {
    const line = words.slice(i, i + per).join(' ')
    if (ctx.measureText(line).width > maxWidth) return null
    lines.push(line)
  }
  if (lines.length > 1 && lines[lines.length - 1].split(/\s+/).filter(Boolean).length < 2) return null
  return lines
}

function layoutText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  baseSize: number,
  weight: number,
  maxLines: number,
) {
  let size = baseSize
  for (let attempt = 0; attempt < 4; attempt += 1) {
    ctx.font = `${weight} ${size}px Cairo, system-ui, sans-serif`
    const lines = wrap(ctx, text, maxWidth, maxLines)
    if (lines.length <= 1) return { size, lines }
    const lastWords = lines[lines.length - 1].split(/\s+/).filter(Boolean).length
    if (lastWords > 1) return { size, lines }
    const even = splitEven(ctx, String(text).split(/\s+/).filter(Boolean), maxWidth, lines.length)
    if (even) return { size, lines: even }
    size = Math.max(12, Math.round(size * 0.94))
  }
  ctx.font = `${weight} ${size}px Cairo, system-ui, sans-serif`
  return { size, lines: wrap(ctx, text, maxWidth, maxLines) }
}

// أشرطة سوداء من محرك الصور: بنقيس صف/عمود الحافة، ولو أكتر من ٩٥% منه
// غامق جدًا بنشيله. أقصى قص ١٢% من كل ناحية، عشان ما ناكلش صورة غامقة بطبيعتها.
function trimDarkEdges(img: HTMLImageElement): { x: number; y: number; width: number; height: number } {
  try {
    const sample = document.createElement('canvas')
    const sw = Math.min(160, img.width)
    const sh = Math.max(1, Math.round(sw * (img.height / img.width)))
    sample.width = sw
    sample.height = sh
    const sctx = sample.getContext('2d')
    if (!sctx) return { x: 0, y: 0, width: img.width, height: img.height }
    sctx.drawImage(img, 0, 0, sw, sh)
    const data = sctx.getImageData(0, 0, sw, sh).data
    const darkRow = (y: number) => {
      let dark = 0
      for (let x = 0; x < sw; x += 1) {
        const i = (y * sw + x) * 4
        if (data[i] + data[i + 1] + data[i + 2] < 36) dark += 1
      }
      return dark / sw > 0.95
    }
    const darkCol = (x: number) => {
      let dark = 0
      for (let y = 0; y < sh; y += 1) {
        const i = (y * sw + x) * 4
        if (data[i] + data[i + 1] + data[i + 2] < 36) dark += 1
      }
      return dark / sh > 0.95
    }
    const maxRow = Math.floor(sh * 0.12)
    const maxCol = Math.floor(sw * 0.12)
    let top = 0
    while (top < maxRow && darkRow(top)) top += 1
    let bottom = 0
    while (bottom < maxRow && darkRow(sh - 1 - bottom)) bottom += 1
    let left = 0
    while (left < maxCol && darkCol(left)) left += 1
    let right = 0
    while (right < maxCol && darkCol(sw - 1 - right)) right += 1
    if (!top && !bottom && !left && !right) return { x: 0, y: 0, width: img.width, height: img.height }
    const sx = img.width / sw
    const sy = img.height / sh
    const x = Math.round(left * sx)
    const y = Math.round(top * sy)
    const width = Math.max(1, Math.round(img.width - (left + right) * sx))
    const height = Math.max(1, Math.round(img.height - (top + bottom) * sy))
    return { x, y, width, height }
  } catch {
    return { x: 0, y: 0, width: img.width, height: img.height }
  }
}

export type ComposeInput = {
  heading: string
  line: string
  aspect: Aspect
  brandName?: string
  /** لوجو العلامة كملف (data URL): بيترسم على الصورة نفسها، مش اسم مكتوب. */
  logo?: string
}

/**
 * الصورة المركّبة: الصورة زي ما هي، وتحت تدرّج غامق، وفوقه النص العربي في
 * نص الشاشة السفلية (مش على وش حد)، وفوق النص خط بلون المساحة الأساسي.
 */
export async function composeImage(photo: string, input: ComposeInput): Promise<string> {
  const img = await loadImage(photo)
  const { w, h } = input.aspect
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('الكانفس مش متاح')

  // الصورة بتتغطي بالكامل (cover) من غير تشويه — بس بعد ما نشيل أي شريط أسود
  // جاي مع الصورة نفسها (محرك الصور بيرجّع ساعات صورة فيها بار فوق أو تحت)،
  // لأنه لو اترسم زي ما هو بيطلع شريط أسود في الشريحة وفي ملف Word.
  const trim = trimDarkEdges(img)
  const scale = Math.max(w / trim.width, h / trim.height)
  const dw = trim.width * scale
  const dh = trim.height * scale
  ctx.drawImage(img, trim.x, trim.y, trim.width, trim.height, (w - dw) / 2, (h - dh) / 2, dw, dh)

  const accent = cssVar('--primary', '#2C46E0')
  const margin = Math.round(w * 0.06)
  const bandTop = Math.round(h * 0.42)
  const scrim = ctx.createLinearGradient(0, bandTop, 0, h)
  scrim.addColorStop(0, 'rgba(12,14,20,0)')
  scrim.addColorStop(0.45, 'rgba(12,14,20,0.55)')
  scrim.addColorStop(1, 'rgba(12,14,20,0.88)')
  ctx.fillStyle = scrim
  ctx.fillRect(0, bandTop, w, h - bandTop)

  ctx.direction = 'rtl'
  ctx.textAlign = 'right'
  const x = w - margin
  let y = h - margin

  const lineSize = Math.round(w * (w > 1000 ? 0.030 : 0.040))
  const headSize = Math.round(w * (w > 1000 ? 0.048 : 0.062))

  // السطر: أصغر، تحت.
  if (input.line) {
    const layout = layoutText(ctx, input.line, w - margin * 2, lineSize, 500, 3)
    ctx.font = `500 ${layout.size}px Cairo, system-ui, sans-serif`
    ctx.fillStyle = 'rgba(255,255,255,0.92)'
    for (const text of [...layout.lines].reverse()) {
      ctx.fillText(text, x, y)
      y -= Math.round(layout.size * 1.45)
    }
    y -= Math.round(layout.size * 0.4)
  }

  // العنوان: أكبر، فوقه.
  if (input.heading) {
    const layout = layoutText(ctx, input.heading, w - margin * 2, headSize, 800, 3)
    ctx.font = `800 ${layout.size}px Cairo, system-ui, sans-serif`
    ctx.fillStyle = '#FFFFFF'
    for (const text of [...layout.lines].reverse()) {
      ctx.fillText(text, x, y)
      y -= Math.round(layout.size * 1.35)
    }
    const headUsed = layout.size
    // خط بلون المساحة فوق العنوان.
    const barWidth = Math.round(w * 0.16)
    ctx.fillStyle = accent
    ctx.fillRect(x - barWidth, y - Math.round(headUsed * 0.35), barWidth, Math.max(4, Math.round(h * 0.007)))
    y -= Math.round(headUsed * 0.55)
  }

  // اللوجو: الملف نفسه بيتحط في الركن، مش اسم العلامة مكتوب. لو مفيش لوجو،
  // الاسم بيفضل سطر صغير زي الأول.
  let drewLogo = false
  if (input.logo) {
    try {
      const logo = await loadImage(input.logo)
      const maxW = Math.round(w * 0.22)
      const maxH = Math.round(h * 0.1)
      const scale = Math.min(maxW / logo.width, maxH / logo.height, 1)
      const lw = Math.max(1, Math.round(logo.width * scale))
      const lh = Math.max(1, Math.round(logo.height * scale))
      const pad = margin
      const lx = w - pad - lw
      const ly = pad
      const box = 10
      ctx.save()
      ctx.globalAlpha = 0.32
      ctx.fillStyle = '#0C0E14'
      if (typeof ctx.roundRect === 'function') {
        ctx.beginPath()
        ctx.roundRect(lx - box, ly - box, lw + box * 2, lh + box * 2, Math.min(lw, lh) * 0.2)
        ctx.fill()
      } else {
        ctx.fillRect(lx - box, ly - box, lw + box * 2, lh + box * 2)
      }
      ctx.restore()
      ctx.drawImage(logo, lx, ly, lw, lh)
      drewLogo = true
    } catch { drewLogo = false }
  }

  // اسم العلامة: أصغر سطر فوق الكل، ولو المساحة ليها اسم ومفيش لوجو.
  if (input.brandName && !drewLogo) {
    ctx.font = `600 ${Math.round(lineSize * 0.8)}px Cairo, system-ui, sans-serif`
    ctx.fillStyle = 'rgba(255,255,255,0.78)'
    ctx.fillText(input.brandName, x, y)
  }

  return canvas.toDataURL('image/jpeg', 0.92)
}

/** تنزيل صورة (مركّبة أو خام) بالاسم اللي بيتحدد. */
export function downloadImage(dataUrl: string, filename: string) {
  const link = document.createElement('a')
  link.href = dataUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
}
