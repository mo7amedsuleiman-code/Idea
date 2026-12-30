export function parseIdeas(text: string): Idea[] {
  const raw = String(text || '').replace(/\r/g, '')
  // بنقطع على أرقام الأفكار الأول (١. ٢. أو 1. 2.)، ولو مفيش أرقام بنقطع على السطور.
  const marked = raw.split(/(?:^|\n)\s*(?:[\d٠-٩]+)\s*[).\-]\s*/).map(part => part.trim()).filter(Boolean)
  const chunks = marked.length > 1 ? marked : raw.split('\n').map(line => line.trim()).filter(Boolean)
  const clean = (value: string) => value.replace(/^[-*•]\s*/, '').replace(/\s+/g, ' ').trim()
  const ideas: Idea[] = []
  for (const chunk of chunks) {
    const text = clean(chunk)
    if (!text) continue
    // عنوان — زاوية، أو أول جملة عنوان والباقي زاوية.
    const dash = text.split(/\s+[—–]\s+|\s+-\s+/)
    let title = clean(dash[0] || '')
    let angle = clean(dash.slice(1).join(' — '))
    if (!angle) {
      const sentence = text.match(/^(.{3,70}?)[.،؛!؟]\s*(.*)$/)
      if (sentence) { title = clean(sentence[1]); angle = clean(sentence[2]) }
    }
    if (!title) continue
    // العنوان الطويل بيتقص عند أول جملة قصيرة عشان القايمة تتقري.
    if (title.length > 70) title = `${title.slice(0, 67).trim()}…`
    ideas.push({ title, angle: angle.length > 160 ? `${angle.slice(0, 157).trim()}…` : angle })
    if (ideas.length >= 8) break
  }
  return ideas
}

// أشكال المحتوى اللي بتتولّد من تفريغ: كاروسيل، بوستات، مقال.
//
// كل شكل بيتولّد لما الشخص يطلبه، مش مع التفريغ: كل توليد مكالمة مدفوعة على
// حصة المحرك. والكتابة بتمشي على نفس مسار الاستوديو (runJourney عبر المتجر):
// هوية العلامة، لهجة سوقها، معجمها، وقواعد المراجعة — فالشكل بيطلع بصوت
// العلامة، مش نص عام.
//
// لو المحرك ما كتبش (حصة خلصت أو خطأ)، مفيش نص بديل بيتقال إنه من المحرك:
// الشكل بيرجع فاضي، والشاشة بتقول السبب. مفيش تأليف من عندنا.

import type { Journey } from '../content/shelves'
import { apiCall } from '../../lib/api'

export type ShapeId = 'carousel' | 'posts' | 'article'

export interface DerivedOutput {
  shape: ShapeId
  title: string
  body: string
  cta: string
  /** درجة المراجعة اللي المحرك رجّعها، للعرض بس. */
  score: number
  notes: string[]
  at: string
}

export interface ShapeSpec {
  id: ShapeId
  label: string
  hint: string
  /** النوع والشكل في الاستوديو اللي بيتكتب بيهم — نفس القواعد ونفس المراجعة. */
  typeId: string
  formatId: string
  instruction: string
  /** اسم الملف لو حب ينزّله Word. */
  fileLabel: string
}

/** أطول نص بيتشال للمحرك. التفريغ الكامل ممكن يبقى ساعات؛ أول ١٢ ألف حرف
 *  بيمسك الفكرة كلها وبيسيب الطلب في حدود معقولة. */
const MAX_SOURCE = 12_000

export const SHAPES: ShapeSpec[] = [
  {
    id: 'carousel',
    label: 'كاروسيل',
    hint: '٦–٨ شرائح، كل واحدة عنوان ونصها، وآخرها Call to Action، وتحتها Caption وهاشتاجات',
    typeId: 'social',
    formatId: 'carousel',
    fileLabel: 'كاروسيل',
    instruction: `حوّل النص ده لكاروسيل من ٦ لـ ٨ شرائح.
كل شريحة على سطرين: أول سطر عنوان الشريحة قصير، والتاني نصها في سطر أو سطرين.
أول شريحة هي الـHook، وآخر شريحة فيها Call to Action واحد.
بعد الشرائح اكتب Caption في سطرين، وبعده ٣–٥ هاشتاجات على سطر واحد.`,
  },
  {
    id: 'posts',
    label: 'بوستات',
    hint: '٣ بوستات، كل واحد Hook ونص وCall to Action',
    typeId: 'social',
    formatId: 'post',
    fileLabel: 'بوستات',
    instruction: `اكتب ٣ بوستات من النص ده، وكل بوست ياخد زاوية مختلفة عن التاني.
كل بوست: سطر Hook، وبعده النص في ٣–٥ أسطر، وبعده Call to Action في سطر.
افصل بين البوستات بسطر فيه --- بس.`,
  },
  {
    id: 'article',
    label: 'مقال',
    hint: 'مقال ٥٠٠–٨٠٠ كلمة بعنوان وعناوين فرعية',
    typeId: 'corporate',
    formatId: 'article',
    fileLabel: 'مقال',
    instruction: `اكتب مقال من ٥٠٠ لـ ٨٠٠ كلمة من النص ده.
ابدأ بعنوان، وبعده ٣–٥ عناوين فرعية، وتحت كل عنوان فقرة أو فقرتين قصيرتين.
اختم بجملة ختام واحدة من غير Call to Action بيعي.`,
  },
]

export const shapeById = (id: ShapeId) => SHAPES.find(shape => shape.id === id) ?? SHAPES[0]

/** طلب الكتابة: تعليمات الشكل، وتحتها نص التفريغ نفسه. */
export function briefFor(shape: ShapeSpec, transcript: string, idea?: Idea, dialectLabel?: string) {
  const source = String(transcript || '').trim().slice(0, MAX_SOURCE)
  const picked = idea && (idea.title || idea.angle)
    ? `الفكرة المختارة: ${idea.title}${idea.angle ? ` — ${idea.angle}` : ''}\nالتزم بالفكرة دي وحدها.\n\n`
    : ''
  const dialect = dialectLabel ? `اكتب بلهجة ${dialectLabel} — نفس لهجة النص، مش لهجة تانية.\n\n` : ''
  return `${picked}${dialect}${shape.instruction}\n\nالنص:\n${source}`
}

type Writer = (input: { typeId: string; formatId: string; brief: string; dialect?: string }) => Promise<Journey | null>

export type DeriveResult = { ok: true; output: DerivedOutput } | { ok: false; error: string; quota?: boolean }

// عطلة لحظية من المزوّد (٥٠٣، ازدحام، مهلة): محاولة تانية بعد ٤ ثواني قبل ما
// نقول للشخص إنها فشلت. حصة خلصت (429) مش عطلة — بتظهر على طول.
const TRANSIENT = /503|UNAVAILABLE|high demand|overload|overloaded|timeout|aborted|مشغول|تأخر/i
const RETRY_WAIT_MS = 4_000

export async function generateShape(write: Writer, shape: ShapeSpec, transcript: string, idea?: Idea, dialectLabel?: string, dialectCode?: string): Promise<DeriveResult> {
  if (!String(transcript || '').trim()) return { ok: false, error: 'مفيش نص في التفريغ ده.' }
  let journey: Journey | null = null
  let lastError = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      journey = await write({ typeId: shape.typeId, formatId: shape.formatId, brief: briefFor(shape, transcript, idea, dialectLabel), dialect: dialectCode })
      lastError = ''
    } catch (err) {
      journey = null
      lastError = err instanceof Error && err.message ? err.message : 'تعذّر الوصول للمحرك.'
    }
    const failed = !journey || journey.engine !== 'model' || !journey.body.trim()
    const reason = lastError || (journey && (journey.failure || '') ) || ''
    // نجح، أو فشل لسبب مش لحظي: مفيش محاولة تانية.
    if (!failed || !TRANSIENT.test(reason)) break
    if (attempt === 0) await new Promise<void>(resolve => setTimeout(resolve, RETRY_WAIT_MS))
  }
  if (!journey && lastError) return { ok: false, error: lastError }
  if (!journey) return { ok: false, error: 'مقدرناش نجهّز الطلب. راجع هوية العلامة والسوق.' }
  if (journey.blocked) return { ok: false, error: (journey.warnings || []).join(' ') || 'الطلب اتوقف قبل المحرك.' }
  // المحرك بس هو اللي بيكتب: نص المُجمِّع مش بديل هنا، ومش بيتعرض على إنه من المحرك.
  if (journey.engine !== 'model' || !journey.body.trim()) {
    return {
      ok: false,
      quota: journey.quota === true,
      error: journey.quota ? 'حصة المحرك خلصت لهذا اليوم.' : (journey.failure || 'المحرك ما كتبش الشكل ده. جرّب تاني.'),
    }
  }
  return {
    ok: true,
    output: {
      shape: shape.id,
      title: journey.title || '',
      body: journey.body,
      cta: journey.cta || '',
      score: journey.score || 0,
      notes: (journey.notes || []).slice(0, 5),
      at: new Date().toISOString(),
    },
  }
}

/** النص الكامل للشكل: العنوان، والمتن، وCall to Action لو فيه. */
export const shapeText = (output: DerivedOutput) =>
  [output.title, output.body, output.cta].map(part => String(part || '').trim()).filter(Boolean).join('\n\n')

// ---- قراءة الشكل لعرضه ----
// المحرك بيكتب نص حر. الشاشة بتقراه لعناصره: شرائح للكاروسيل، بوستات للبوستات،
// عنوان وعناوين فرعية وفقرات للمقال — عشان كل شكل يبان بشكل اللي هو فيه.

export interface Slide { index: number; heading: string; body: string }
export interface PostBlock { hook: string; body: string; cta: string }
export interface ArticleBlock { heading: string; text: string }

const SLIDE_MARK = /(?:^|\n)\s*الشريحة\s*(?:[٠-٩0-9]+|الأولى|الاولى|الثانية|الثالثة|الرابعة|الخامسة|السادسة|السابعة|الثامنة|التاسعة|العاشرة)\s*[:：]?\s*/gi
const TAIL_START = /^(الكابشن|كابشن|Caption|الهاشتاج|هاشتاج|Hashtags?)\s*[:：]?/i

// الكاروسيل بيتقري على «الشريحة» أينما ظهرت (بالرقم أو بالترتيب: الثانية، الثالثة…)،
// لأن المحرك بيكتبها مرات في سطر لوحدها ومرات جوه النص.
export function parseCarousel(body: string): { slides: Slide[]; caption: string[] } {
  const text = String(body || '')
  const caption: string[] = []
  const [main, ...tailParts] = text.split(/\n\s*(?:الكابشن|كابشن|Caption)\s*[:：]?\s*\n?/i)
  if (tailParts.length) {
    for (const line of tailParts.join('\n').split('\n')) {
      const clean = line.trim()
      if (clean) caption.push(clean)
    }
  }
  const segments: string[] = []
  let last = 0
  for (const match of main.matchAll(SLIDE_MARK)) {
    if (match.index && match.index > last) segments.push(main.slice(last, match.index))
    last = (match.index || 0) + match[0].length
  }
  if (last < main.length) segments.push(main.slice(last))
  const slides: Slide[] = []
  for (const segment of segments) {
    const lines = segment.split('\n').map(line => line.trim()).filter(Boolean)
    if (!lines.length) continue
    // لو المقطع مش فيه «الشريحة» خالص (نص قبل أول شريحة)، بيتجاهل إلا لو هو كل النص.
    const heading = lines[0]
    const rest = lines.slice(1).join('\n')
    slides.push({ index: slides.length + 1, heading, body: rest })
  }
  return { slides, caption }
}

export function parsePosts(body: string): PostBlock[] {
  const blocks = String(body || '').split(/\n\s*-{3,}\s*\n/).map(part => part.split('\n').map(line => line.trim()).filter(Boolean))
  return blocks.filter(lines => lines.length > 0).map(lines => {
    const hook = lines[0] || ''
    const rest = lines.slice(1)
    // آخر سطر قصير وبيدعو لحركة = Call to Action؛ غير كده كله نص.
    const last = rest[rest.length - 1] || ''
    const isCta = rest.length > 0 && last.length <= 90 && /(اكتب|شارك|جرّب|ابدأ|اطلب|احجز|تواصل|كلمنا|زور|اشترك|حمّل|دوس|علّق|سجّل|سجل)/.test(last)
    return { hook, body: (isCta ? rest.slice(0, -1) : rest).join('\n'), cta: isCta ? last : '' }
  })
}

export function parseArticle(output: DerivedOutput): { title: string; blocks: ArticleBlock[] } {
  const lines = String(output.body || '').split('\n').map(line => line.trim())
  const title = String(output.title || '').trim() || (lines[0] || '')
  const rest = String(output.title || '').trim() && lines[0] === String(output.title || '').trim() ? lines.slice(1) : lines
  const paragraphs: string[] = []
  let buffer: string[] = []
  for (const line of rest) {
    if (!line) { if (buffer.length) { paragraphs.push(buffer.join('\n')); buffer = [] } continue }
    buffer.push(line)
  }
  if (buffer.length) paragraphs.push(buffer.join('\n'))
  const blocks = paragraphs.map(text => {
    const flat = text.replace(/\n/g, ' ').trim()
    const isHeading = flat.length <= 70 && !/[.،؛:!؟]$/.test(flat)
    return isHeading ? { heading: flat, text: '' } : { heading: '', text }
  })
  return { title, blocks }
}

// ---- قايمة الأفكار ----
// خطوة أولى رخيصة: قايمة أفكار للشكل (عنوان قصير + زاوية في سطر)، والشخص بيختار
// منها. كل اختيار بيتولّد لوحده، فالفيديو الواحد يطلّع كذا كاروسيل وكذا مقال.

export interface Idea { title: string; angle: string }

// ---- تنظيف قايمة الأفكار قبل عرضها ----
// المحرك بيرجع أحيانًا JSON ملفوف (fence، أو كلام قبله، أو {"ideas": [...]})،
// وساعات بيرجع كل سطر لوحده — فالقراءة القديمة كانت بتحوّل الأقواس والمفاتيح
// لصفوف أفكار. القاعدة: مفيش JSON خام على الشاشة أبدًا.

/** سطر مش فكرة: قوس، فاصلة، أو مفتاح JSON. */
const isJsonNoise = (value: string) =>
  !value || /^[\s{}\[\],;:]+$/.test(value) || /^```/.test(value) || /"(title|angle|ideas|items|data|list)"\s*:/.test(value)

/** كل عنوان/زاوية من نص فيه JSON، حتى لو متقطّع على سطور. */
function pairsFromText(text: string): Idea[] {
  const out: Idea[] = []
  const pattern = /"title"\s*:\s*"([^"]{2,200})"[\s\S]{0,400}?"angle"\s*:\s*"([^"]{0,400})"/g
  for (const match of text.matchAll(pattern)) {
    const title = match[1].replace(/\\"/g, '"').trim()
    const angle = match[2].replace(/\\"/g, '"').trim()
    if (isJsonNoise(title)) continue
    out.push({ title, angle })
  }
  return out
}

/** أعمق محاولة: نشيل اللفة، ناخد أول كائن/مصفوفة، ونقبل الشكلين. */
function ideasFromJson(text: string): Idea[] {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim()
  const candidates: string[] = [cleaned]
  const firstBrace = cleaned.search(/[[{]/)
  if (firstBrace > 0) candidates.push(cleaned.slice(firstBrace))
  const lastClose = Math.max(cleaned.lastIndexOf('}'), cleaned.lastIndexOf(']'))
  if (firstBrace >= 0 && lastClose > firstBrace) candidates.push(cleaned.slice(firstBrace, lastClose + 1))
  for (const candidate of candidates) {
    let parsed: unknown
    try { parsed = JSON.parse(candidate) } catch { continue }
    const list = Array.isArray(parsed)
      ? parsed
      : (parsed && typeof parsed === 'object'
        ? ['ideas', 'items', 'data', 'list', 'results', 'output'].map(key => (parsed as Record<string, unknown>)[key]).find(Array.isArray) as unknown[] | undefined
        : undefined)
    if (!Array.isArray(list)) continue
    const ideas = list.map(entry => {
      if (typeof entry === 'string') return { title: entry.trim(), angle: '' }
      const row = (entry || {}) as Record<string, unknown>
      const title = String(row.title ?? row.idea ?? row.name ?? '').trim()
      const angle = String(row.angle ?? row.description ?? row.why ?? row.body ?? '').trim()
      return { title, angle }
    }).filter(idea => idea.title && !isJsonNoise(idea.title))
    if (ideas.length) return ideas
  }
  return []
}

/** رد اعتذار أو فشل من المحرك، مش قايمة أفكار. */
const isRefusal = (value: string) => /^\s*(آسف|عذر|للأسف|مش قادر|مش قادر|لا أستطيع|مقدر|تعذّر|تعذر|لم أتمكن)/.test(value)

/** قايمة أفكار من رد المحرك بأي شكل رجع. */
export function cleanIdeas(items: { title?: string; angle?: string }[] | undefined, text?: string): Idea[] {
  const rows = (items || []).map(item => ({ title: String(item?.title || '').trim(), angle: String(item?.angle || '').trim() }))
  const solid = rows.filter(row => row.title && !isJsonNoise(row.title) && !isRefusal(row.title))
  if (solid.length >= 2) return solid.slice(0, 8)
  const joined = [...rows.map(row => `{"title": "${row.title}", "angle": "${row.angle}"}`), String(text || '')].join('\n').trim()
  if (!joined) return []
  const fromJson = ideasFromJson(joined).filter(idea => !isRefusal(idea.title))
  if (fromJson.length >= 2) return fromJson.slice(0, 8)
  const fromPairs = pairsFromText(joined).filter(idea => !isRefusal(idea.title))
  if (fromPairs.length >= 2) return fromPairs.slice(0, 8)
  const fromText = parseIdeas(joined).filter(idea => !isJsonNoise(idea.title) && !isRefusal(idea.title))
  // قايمة من فكرة واحدة مش قايمة: الرد غالبًا كلام مش أفكار، فبنقولها بصراحة.
  return fromText.length >= 2 ? fromText.slice(0, 8) : []
}

export const IDEA_PROMPTS: Record<'carousel' | 'posts' | 'article', string> = {
  carousel: `اقترح ٦ أفكار كاروسيل من النص ده.
الشكل إلزامي: كل فكرة سطر واحد يبدأ برقم ثم نقطة، وبعده عنوان قصير (٥ كلمات كحد أقصى)، ثم شرطة (—)، ثم زاوية الفكرة في سطر واحد.
ممنوع فقرة، وممنوع نص طويل، وممنوع مقدمة أو خاتمة. القايمة بس.`,
  posts: `اقترح ٦ أفكار بوستات من النص ده.
الشكل إلزامي: كل فكرة سطر واحد يبدأ برقم ثم نقطة، وبعده عنوان قصير (٥ كلمات كحد أقصى)، ثم شرطة (—)، ثم زاوية الفكرة في سطر واحد.
ممنوع فقرة، وممنوع نص طويل، وممنوع مقدمة أو خاتمة. القايمة بس.`,
  article: `اقترح ٥ أفكار مقالات من النص ده.
الشكل إلزامي: كل فكرة سطر واحد يبدأ برقم ثم نقطة، وبعده عنوان قصير (٥ كلمات كحد أقصى)، ثم شرطة (—)، ثم زاوية الفكرة في سطر واحد.
ممنوع فقرة، وممنوع نص طويل، وممنوع مقدمة أو خاتمة. القايمة بس.`,
}

export async function generateIdeas(_write: Writer, shape: ShapeSpec, transcript: string, token?: string | null, dialectLabel?: string): Promise<{ ok: true; ideas: Idea[] } | { ok: false; error: string }> {
  const raw = String(transcript || '').trim().slice(0, MAX_SOURCE)
  if (!raw) return { ok: false, error: 'مفيش نص في التفريغ ده.' }
  // الوركر بيبني برومبت الأفكار من النص نفسه، فاللهجة بتتبعت كسطر تعليمات قبله.
  const source = dialectLabel ? `اكتب الأفكار بلهجة ${dialectLabel} (نفس لهجة النص).\n\n${raw}` : raw
  // قايمة الأفكار بتيجي من مسار بيرجّع JSON (زي أفكار الريلز بالظبط)، مش من مسار
  // الكتابة: مسار الكتابة بيصيغ الرد كقطعة واحدة، فالطلب بتاع «قايمة» بيتحوّل فقرة.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await apiCall<{ ideas?: { title?: string; angle?: string }[]; text?: string }>(
        '/api/transcribe',
        { text: source, ideas: shape.id, dialect: dialectLabel || '' },
        { token: token ?? undefined, timeoutMs: 150000 },
      )
      // الرد بيتنضّف قبل العرض: لو رجع JSON ملفوف أو متقطّع، القايمة بتتفكّ منه،
      // ولو ما فيش فكرة مفهومة بنقولها بوضوح بدل ما نعرض نص المحرك.
      const ideas = cleanIdeas(res.ideas, res.text)
      if (ideas.length) return { ok: true, ideas }
      return { ok: false, error: 'الرد رجع مش مفهوم كقايمة أفكار. جرّب تاني.' }
    } catch (err) {
      const message = err instanceof Error && err.message ? err.message : ''
      if (attempt === 0 && TRANSIENT.test(message)) {
        await new Promise<void>(resolve => setTimeout(resolve, RETRY_WAIT_MS))
        continue
      }
      return { ok: false, error: message || 'تعذّر الوصول للمحرك.' }
    }
  }
  return { ok: false, error: 'تعذّر الوصول للمحرك.' }
}
