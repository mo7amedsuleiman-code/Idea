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
import { lastQuotaSentenceText } from '../content/model'
import { apiCall } from '../../lib/api'

export type ShapeId = 'carousel' | 'posts' | 'article' | 'reel'

export interface DerivedOutput {
  shape: ShapeId
  title: string
  body: string
  cta: string
  /** درجة المراجعة اللي المحرك رجّعها، للعرض بس. */
  score: number
  notes: string[]
  at: string
  /** طول الريل المستهدف اللي الطلب اتبنى عليه (ثواني). بيتعرض جنب المدة المحسوبة. */
  targetSeconds?: number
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

// قواعد المصدر: النص اللي بيتولّد من تفريغ بيتكتب من الكلام اللي اتقال فعلًا،
// مش من معلومات عامة عن الموضوع. دي بتتبعت مع كل شكل، لأن الطلب كله (بما فيه
// النص) هو اللي بيوصل للمحرك — والنص اللي ممكن يتكتب من غير ما حد يتفرج على
// الفيديو مالوش لازمة هنا.
const SOURCE_RULES = `قواعد المصدر (إلزامية):
- كل نقطة في النص لازم تكون من التفريغ نفسه. أي سطر ممكن يتكتب من غير ما حد يتفرج على الفيديو مش مكانه هنا.
- اكتب بصوت العلامة العادي زي أي محتوى: ممنوع «وفقًا لما قال» و«بحسب اللي اتذكر» و«زي ما جه في الكلام» — النقل بصيغة التقارير للمقال بس، مش للكاروسيل ولا البوستات ولا الريل.
- ممنوع رقم أو اسم أو ادعاء مش موجود في التفريغ، وممنوع تعميم من برّه الفيديو.
- في المقال، أي توكيد أو صفة مش في المصدر بتتحذف: «بكثير»، «فعلاً»، «أساسي»، «ملموس»، «فعلي»، «حقيقي». الجملة اللي مش ممكن تتكتب من غير كلمة منهم، تتكتب من غيرها.
- ممنوع تزود وصفًا أو حكمًا أو نتيجة من عندك على اللي اتقال. أمثلة على الزيادة الممنوعة: «أهم بكثير»، «إنجاز فعلاً»، «تقعد تماطل فيه»، «تلاحظ إنجازك»، «تضمن إنك تشوفه»، «بشكل أساسي»، «فعلاً». القاعدة: لو الجملة فيها صفة أو نتيجة أو سبب مش موجود في جملة المصدر، احذفها. انقل الفكرة بقدر ما قاله المصدر بالظبط، ولا كلمة زيادة.
- لو بتكتب بلهجة سعودية، ممنوع المفردات المصرية: عشان، خلاص، كده، بتاع، إحنا، مش، خالص، أوي، عايز، حاجة، كمان (باللهجة المصرية). استخدم بدالها: مو، الحين، وش، كذا، عشان كذا (بالخليجي)، وخلّي المفردات من لهجة السوق اللي في الطلب.
- النقطة لازم تتقري نضيفة زي الجملة اللي جت منها: لو صياغة المصدر مكسورة أو غامضة، أعد صياغتها بلغة سليمة من غير ما تزوّد أو تغيّر معنى. ممنوع تسيب كلمة مكسورة أو غلط في النص.
- ما تجيبش عالم العلامة (منتجاتها، مكانها، أدواتها) في قطعة موضوعها حاجة تانية، إلا لو التفريغ نفسه قالها.
- التزم بترتيب الأفكار في التفريغ، وبالأمثلة اللي اتقالت فيه، وما تسيبش نقطة اتقالت وانت بتكتب عنها.`

export const SHAPES: ShapeSpec[] = [
  {
    id: 'reel',
    label: 'ريل',
    hint: 'سكريبت ريل بجدول مشاهد: الثواني، الكلام، اللي على الشاشة، اللقطة',
    typeId: 'social',
    formatId: 'reel',
    fileLabel: 'ريل',
    instruction: `اكتب سكريبت ريل من التفريغ: أول سطر عنوان الريل، وبعده المدة الكلية بالثواني.
وبعدهم جدول بأربع خانات بالشكل ده بالحرف: «الثواني (من–لـ)» | «الكلام» | «اللي على الشاشة» | «اللقطة/الحركة». الكلام في الجدول بصوت العلامة العادي من غير صيغة نقل.
كل صف لقطة واحدة، والمدد أرقام متصلة من غير فجوات ومن غير تداخل، وآخر صف هو الـCall to Action.
وتحت الجدول: Caption، وبعده ٣–٥ هاشتاجات على سطر واحد.
قواعد اللي على الشاشة: اللي على الشاشة حاجة تانية غير اللي بيتقال. سطر قصير يتقري في لمحة — ٥ كلمات كحد أقصى، وممنوع فقرة أو جملة طويلة. كل لقطة ليها نص واحد بس على الشاشة. النص اللي على الشاشة بيلخّص أو يبرز أهم كلمة في كلام نفس اللقطة — مش بيكرر الكلام بالحرف ومش بيضيف معلومة جديدة. أول لقطة بتشيل الـHook على الشاشة، وآخر لقطة بتشيل الـCall to Action. لو الكلام طويل، الشاشة بتشيل الكلمة المفتاحية بس.`,
  },
  {
    id: 'carousel',
    label: 'كاروسيل',
    hint: '٦–٨ شرائح، كل واحدة عنوان ونصها، وآخرها Call to Action، وتحتها Caption وهاشتاجات',
    typeId: 'social',
    formatId: 'carousel',
    fileLabel: 'كاروسيل',
    instruction: `حوّل الكلام اللي في التفريغ لكاروسيل من ٦ لـ ٨ شرائح.
أول شريحة هي الـHook، ومسموح تكون بصوت العلامة: سؤال قصير أو جملة توقف السكرول.
من الشريحة التانية لحد قبل الأخيرة: كل شريحة نقطة واحدة اتقالت في التفريغ — أول سطر عنوان من ٢ لـ٤ كلمات، والتاني نص من ١٢ لـ١٨ كلمة كحد أقصى، بصوت العلامة العادي ومن غير أي صيغة نقل. الشريحة بتسيب مكان لصورتها: الكلام الزيادة بيحوّلها لزحمة.
آخر شريحة فيها Call to Action واحد.
بعد الشرائح اكتب Caption في سطرين، وبعده ٣–٥ هاشتاجات على سطر واحد.`,
  },
  {
    id: 'posts',
    label: 'بوستات',
    hint: '٣ بوستات، كل واحد Hook ونص وCall to Action',
    typeId: 'social',
    formatId: 'post',
    fileLabel: 'بوستات',
    instruction: `اكتب ٣ بوستات من التفريغ، وكل بوست من جزء مختلف منه.
كل بوست: سطر Hook، وبعده ٢–٤ أسطر فيها نقطة أو نقطتين من التفريغ بصوت العلامة العادي من غير صيغة نقل، وبعده Call to Action في سطر.
ممنوع بوست يكرر نقطة اتقالت في بوست تاني. افصل بين البوستات بسطر فيه --- بس.`,
  },
  {
    id: 'article',
    label: 'مقال',
    hint: 'مقال ٥٠٠–٨٠٠ كلمة بعنوان وعناوين فرعية',
    typeId: 'corporate',
    formatId: 'article',
    fileLabel: 'مقال',
    instruction: `اكتب مقال من ٥٠٠ لـ ٨٠٠ كلمة من التفريغ.
المقدمة بس بصوت العلامة: ٣–٤ أسطر توضّح ليه الكلام ده يهم القارئ.
بعدها ٣–٥ عناوين فرعية، وتحت كل عنوان فقرة أو فقرتين بتنقل نقطة من التفريغ بنفس ترتيبها فيه.
قواعد النقل في المقال: المتن كله نقل عن اللي اتقال — «بيقول…»، «وفقًا للي اتقال…»، «زي ما اتذكر…»، «وبحسب اللي في الفيديو…» — ونوّع الصياغة، وما تكررش نفس التعبير في كل فقرة. لو التفريغ فيه أسماء متحدثين، انسب كل نقطة لصاحبها بالاسم. لو مفيش أسماء، انسبها للكلام نفسه («اتقال في الفيديو») وما تخترعش اسمًا.
اختم بجملة واحدة من غير Call to Action بيعي.`,
  },
]

export const shapeById = (id: ShapeId) => SHAPES.find(shape => shape.id === id) ?? SHAPES[0]

/** أطوال الريل اللي الشخص يقدر يختارها على الشاشة — بالدقايق زي ما بيتكلم.
 *  القيمة نفسها بتفضل بالثواني، لأنها اللي بتتبعت للمحرك وبتتحسب عليها المدة. */
export const REEL_TARGET_CHOICES = [
  { seconds: 60, label: 'دقيقة' },
  { seconds: 120, label: 'دقيقتين' },
  { seconds: 180, label: '٣ دقايق' },
  { seconds: 300, label: '٥ دقايق' },
] as const

/** «دقيقة» و«دقيقتين» و«٣ دقايق»، وأي رقم مش من مضاعفات الدقيقة بيتكتب وقته. */
const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩']
const toArabic = (text: string) => text.replace(/\d/g, digit => AR_DIGITS[Number(digit)])

export const minutesLabel = (seconds: number): string => {
  const value = Math.round(Number(seconds) || 0)
  const known = REEL_TARGET_CHOICES.find(choice => choice.seconds === value)
  if (known) return known.label
  const m = Math.floor(value / 60)
  const s = value % 60
  if (!m) return `${toArabic(String(value))} ثانية`
  if (!s) return m === 1 ? 'دقيقة' : m === 2 ? 'دقيقتين' : `${toArabic(String(m))} دقايق`
  return `${toArabic(String(m))}:${toArabic(String(s).padStart(2, '0'))} دقيقة`
}

/** الطول المستهدف للريل لما مفيش فكرة مختارة بطولها.
 *  مصدره مدة الفيديو نفسها (عُشرها)، وإلا طول النص. الرقم بيتقرّب لاختيار من
 *  اللي على الشاشة لو قريب منه (٣٠ ثانية)، وإلا بيتعرض بقيمته هو كاختيار
 *  إضافي — عشان اللي بيتعرض هو اللي بيتبعت، ومافيش رقم مخفي. */
export const reelTargetFor = (sourceSeconds: number, transcriptChars: number): { seconds: number; basis: 'duration' | 'text' } => {
  const real = Number(sourceSeconds) > 0
  const fromSource = real ? Number(sourceSeconds) : Math.round(Number(transcriptChars || 0) / 14)
  // عُشر المصدر، مقرّب لأقرب نص دقيقة، ومحصور بين ٣٠ ثانية و٥ دقايق. مش
  // بنقرّبه لاختيار من القايمة: الرقم اللي بيتحسب هو اللي بيتعرض، ولو مش من
  // الاختيارات بيظهر بقيمته (زي «1:30 دقيقة») بدل ما يتلوّى لرقم تاني.
  const rounded = Math.round(fromSource / 10 / 30) * 30
  const seconds = Math.min(300, Math.max(30, rounded || 30))
  return { seconds, basis: real ? 'duration' : 'text' }
}

export function briefFor(shape: ShapeSpec, transcript: string, idea?: Idea, dialectLabel?: string, targetSeconds?: number) {
  const source = String(transcript || '').trim().slice(0, MAX_SOURCE)
  const picked = idea && (idea.title || idea.angle)
    ? `الفكرة المختارة: ${idea.title}${idea.angle ? ` — ${idea.angle}` : ''}\n`
      + (idea.hook ? `الـHook المقترح للفكرة: ${idea.hook}\n` : '')
      + 'التزم بالفكرة دي وحدها.\n\n'
    : ''
  const dialect = dialectLabel ? `اكتب بلهجة ${dialectLabel} — نفس لهجة النص، مش لهجة تانية.\n\n` : ''
  // طول الريل قرار مش افتراضي: طول الفكرة المختارة لو موجود، وإلا الطول
  // المستهدف اللي الشاشة حسبته من المصدر. التعليمة بتقول «المدة الكلية تتبع
  // الطول ده بالحرف»، والرقم لازم يكون في الطلب عشان تبقى حقيقية.
  // الرقم الظاهر على الشاشة هو اللي بيتبعت. لو مفيش رقم على الشاشة، طول
  // الفكرة المختارة هو الافتراضي.
  const wanted = shape.id === 'reel' ? (Number(targetSeconds) > 0 ? Number(targetSeconds) : Number(idea?.seconds) > 0 ? Number(idea?.seconds) : 0) : 0
  const length = wanted ? `طول الريل المطلوب: ${wanted} ثانية. المدة الكلية تتبع الرقم ده بالحرف.\n\n` : ''
  return `${picked}${dialect}${length}${shape.instruction}\n\n${SOURCE_RULES}\n\nالنص:\n${source}`
}

type Writer = (input: { typeId: string; formatId: string; brief: string; dialect?: string; ask?: string; source?: string }) => Promise<Journey | null>

export type DeriveResult = { ok: true; output: DerivedOutput } | { ok: false; error: string; quota?: boolean }

// عطلة لحظية من المزوّد (٥٠٣، ازدحام، مهلة): محاولة تانية بعد ٤ ثواني قبل ما
// نقول للشخص إنها فشلت. حصة خلصت (429) مش عطلة — بتظهر على طول.
// «فشل التوطين» هي رسالة الوركر لما المزوّد بيرد 503 أو 500 مؤقت: الرسالة
// نفسها مش بتقول 503، فبنعدّها عطلة لحظية ونحاول تاني بدل ما نقول للشخص إن
// الشكل باظ.
const TRANSIENT = /503|UNAVAILABLE|high demand|overload|overloaded|timeout|aborted|مشغول|تأخر|فشل التوطين|AI HTTP 5\d\d/i
const RETRY_WAIT_MS = 4_000

export async function generateShape(write: Writer, shape: ShapeSpec, transcript: string, idea?: Idea, dialectLabel?: string, dialectCode?: string, targetSeconds?: number): Promise<DeriveResult> {
  if (!String(transcript || '').trim()) return { ok: false, error: 'مفيش نص في التفريغ ده.' }
  let journey: Journey | null = null
  let lastError = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      journey = await write({
        typeId: shape.typeId,
        formatId: shape.formatId,
        brief: briefFor(shape, transcript, idea, dialectLabel, targetSeconds),
        dialect: dialectCode,
        // طلب الشخص وحده: الفكرة اللي اختارها. تعليمات الشكل والتفريغ مش طلب.
        ask: idea ? `${idea.title}${idea.angle ? ` — ${idea.angle}` : ''}` : '',
        // التفريغ نفسه: مرجع فحص الزيادات على المصدر.
        source: String(transcript || '').slice(0, MAX_SOURCE),
      })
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
      error: journey.quota ? lastQuotaSentenceText() : (journey.failure || 'المحرك ما كتبش الشكل ده. جرّب تاني.'),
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
      targetSeconds: shape.id === 'reel' ? (Number(targetSeconds) > 0 ? Number(targetSeconds) : Number(idea?.seconds) > 0 ? Number(idea?.seconds) : undefined) : undefined,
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
  const splitOn = (source: string, mark: RegExp): string[] => {
    const parts: string[] = []
    let from = 0
    for (const match of source.matchAll(mark)) {
      if (match.index && match.index > from) parts.push(source.slice(from, match.index))
      from = (match.index || 0) + match[0].length
    }
    if (from < source.length) parts.push(source.slice(from))
    return parts.map(part => part.trim()).filter(Boolean)
  }
  // المحرك بيكتب الشرائح بثلاث طرق: «الشريحة ٢:»، أو «٢. عنوان»، أو «### عنوان».
  // القارئ كان بيعرف الأولى بس، فكاروسيل بشرائح مرقّمة كان بيتقري شريحة واحدة
  // — وده اللي كان بيخلي صورة واحدة تطلع لكاروسيل من خمس شرائح.
  let segments = splitOn(main, SLIDE_MARK)
  if (segments.length < 2) {
    const numbered = splitOn(main, /(?:^|\n)\s*[٠-٩0-9]+\s*[).\-]\s*/g)
    if (numbered.length >= 2) segments = numbered
  }
  if (segments.length < 2) {
    const headed = splitOn(main, /(?:^|\n)\s*#{2,6}\s*/g)
    if (headed.length >= 2) segments = headed
  }
  // علامة الماركداون مش جزء من العنوان لو الشريحة اتقسمت بعلامة «###».
  segments = segments.map(part => part.replace(/^\s*#{1,6}\s*/, '').trim())
  // الكابشن مش دايمًا مكتوب «Caption»: ساعات بييجي سطر عادي فيه هاشتاجات،
  // وكان بيتحسب شريحة أخيرة. السطر اللي فيه هاشتاجين أو أكتر هو بداية الكابشن،
  // واللي قبله بيفضل شريحة.
  const tail = segments.length ? segments[segments.length - 1] : ''
  if (tail) {
    const lines = tail.split('\n')
    const at = lines.findIndex(line => (line.match(/#[\u0600-\u06FF\w_]+/g) ?? []).length >= 2)
    if (at > 0) {
      segments[segments.length - 1] = lines.slice(0, at).join('\n')
      lines.slice(at).forEach(line => { const clean = line.trim(); if (clean) caption.push(clean) })
    } else if (at === 0) {
      segments.pop()
      lines.forEach(line => { const clean = line.trim(); if (clean) caption.push(clean) })
    }
  }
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
  // المحرك بيكتب عناوين فرعية بعلامات ماركداون («### عنوان»). العلامة مش جزء
  // من العنوان: بتتشال قبل القراءة، والعنوان بيفضل عنوان.
  const lines = String(output.body || '').split('\n').map(line => line.trim().replace(/^#{1,6}\s*/, ''))
  const title = String(output.title || '').trim() || (lines[0] || '')
  const rest = String(output.title || '').trim() && lines[0] === String(output.title || '').trim() ? lines.slice(1) : lines
  const paragraphs: string[] = []
  let buffer: string[] = []
  for (const line of rest) {
    if (!line) { if (buffer.length) { paragraphs.push(buffer.join('\n')); buffer = [] } continue }
    buffer.push(line)
  }
  if (buffer.length) paragraphs.push(buffer.join('\n'))
  // عنوان فرعي وبعده فقرته في نفس البلوك (من غير سطر فاضي بينهم): أول سطر
  // قصير من غير علامة ترقيم هو العنوان، والباقي نصه. غير كده البلوك فقرة.
  const looksHeading = (line: string) => line.length <= 70 && !/[.،؛:!؟]$/.test(line)
  const blocks = paragraphs.flatMap(text => {
    const lines = text.split('\n').map(line => line.trim()).filter(Boolean)
    if (lines.length > 1 && looksHeading(lines[0])) {
      return [{ heading: lines[0], text: lines.slice(1).join(' ') }, ...lines.slice(1).length ? [] : []]
    }
    const flat = text.replace(/\n/g, ' ').trim()
    return looksHeading(flat) ? [{ heading: flat, text: '' }] : [{ heading: '', text: flat }]
  })
  return { title, blocks }
}

// ---- قايمة الأفكار ----
// خطوة أولى رخيصة: قايمة أفكار للشكل (عنوان قصير + زاوية في سطر)، والشخص بيختار
// منها. كل اختيار بيتولّد لوحده، فالفيديو الواحد يطلّع كذا كاروسيل وكذا مقال.

/** فكرة واحدة. تاب «ريل» بيستخدم الحقول الغنية كمان: الـHook وطول الفكرة
 *  والمدى اللي اتقالت فيه جوه الفيديو المصدر. */
export interface Idea {
  title: string
  angle: string
  hook?: string
  seconds?: number
  start?: string
  end?: string
}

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

export const IDEA_PROMPTS: Record<'carousel' | 'posts' | 'article' | 'reel', string> = {
  carousel: `اقترح ٦ أفكار كاروسيل من النص ده.
الشكل إلزامي: كل فكرة سطر واحد يبدأ برقم ثم نقطة، وبعده عنوان قصير (٥ كلمات كحد أقصى)، ثم شرطة (—)، ثم زاوية الفكرة في سطر واحد.
ممنوع فقرة، وممنوع نص طويل، وممنوع مقدمة أو خاتمة. القايمة بس.`,
  posts: `اقترح ٦ أفكار بوستات من النص ده.
الشكل إلزامي: كل فكرة سطر واحد يبدأ برقم ثم نقطة، وبعده عنوان قصير (٥ كلمات كحد أقصى)، ثم شرطة (—)، ثم زاوية الفكرة في سطر واحد.
ممنوع فقرة، وممنوع نص طويل، وممنوع مقدمة أو خاتمة. القايمة بس.`,
  article: `اقترح ٥ أفكار مقالات من النص ده.
الشكل إلزامي: كل فكرة سطر واحد يبدأ برقم ثم نقطة، وبعده عنوان قصير (٥ كلمات كحد أقصى)، ثم شرطة (—)، ثم زاوية الفكرة في سطر واحد.
ممنوع فقرة، وممنوع نص طويل، وممنوع مقدمة أو خاتمة. القايمة بس.`,
  reel: `اقترح ٦ أفكار ريلز من النص ده.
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
