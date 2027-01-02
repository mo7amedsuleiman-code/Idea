import { getLang } from '../i18n'
// One record per piece of content. Everything else in the app points here: the
// studio writes into it, review moves its status, the library lists it and the
// dashboard counts it. There is no second shape for content anywhere.

// حالات المنشور الخمسة: واحدة بس، مستخدمة في التقويم والمهام والمراجعات
// والمكتبة والاستوديو. مفيش قاموس تاني.
export type PieceStatus = 'idea' | 'draft' | 'review' | 'in_progress' | 'published'

export const PIECE_STATUSES: PieceStatus[] = ['idea', 'draft', 'review', 'in_progress', 'published']

/** اتخطّى المراجعة: في المكتبة، وجاهز للتنفيذ أو النشر. */
export const isApproved = (status: PieceStatus) => status === 'in_progress' || status === 'published'

/** النص لسه بيتكتب: يقدر صاحبه يعدّله. */
export const isEditable = (status: PieceStatus) => status === 'idea' || status === 'draft' || status === 'review'

export interface Choice {
  id: string
  label: string
}

// Every type here is a post shape, not a document shape: a hook, a short body
// and one call to action. `workerType` is the profile name the SIYAQ worker
// expects, so the shape is decided in one place and sent as-is.
/** شكل النص جوه نوع المحتوى: ريل وكاروسيل ومنشور صورة مش مخرَج واحد. */
export interface ContentFormat {
  id: string
  label: string
  /**
   * شكل النص اللي الشكل ده بيطلبه، بالكلام اللي بيتكتب في الطلب نفسه.
   * بياخد مكان شكل النوع لما يكون فيه شكل مختار: الكاروسيل مش «متن قصير بدون
   * عناوين»، والاختيار لازم يبان في الطلب مش في الواجهة بس.
   */
  shape?: string
}

export interface ContentType extends Choice {
  hint: string
  workerType: 'social' | 'ads' | 'support' | 'institutional' | 'ux' | 'explain'
  shape: string
  maxChars: number
  ctaExpected: boolean
  formats: ContentFormat[]
  /** سطر تحت «الشكل» بيقول كل شكل بيطلع إيه — للنوع اللي له أكتر من شكل. */
  formatHint?: string
}

// أشكال كل نوع على كل منصة: ريل مش على واتساب، ومقال مش على إنستغرام.
// الجدول ده بيفلتر اللي بيتعرض في «الشكل» — مش بيمنع حاجة: منصة مالهاش شكل
// للنوع ده بترجع كل أشكال النوع زي الأول (formatsOnChannel تحت).
export const FORMATS_BY_CHANNEL: Record<string, Partial<Record<string, string[]>>> = {
  instagram: { social: ['post', 'carousel', 'reel', 'story'], ad: ['ad_image', 'ad_video'], reply: ['message_reply', 'canned_reply'] },
  facebook: { social: ['post', 'carousel', 'reel', 'story'], ad: ['ad_image', 'ad_video'], reply: ['message_reply', 'canned_reply'] },
  tiktok: { social: ['reel'], ad: ['ad_video'], reply: ['message_reply', 'canned_reply'] },
  snapchat: { social: ['reel', 'story'], ad: ['ad_video', 'ad_image'], reply: ['message_reply', 'canned_reply'] },
  youtube: { social: ['post', 'reel'], ad: ['ad_video'], reply: ['message_reply', 'canned_reply'], explain: ['explainer'] },
  x: { social: ['post'], ad: ['ad_image', 'ad_video'], reply: ['message_reply', 'canned_reply'] },
  linkedin: { social: ['post', 'carousel'], ad: ['ad_image', 'ad_video'], reply: ['message_reply', 'canned_reply'], corporate: ['article'], explain: ['explainer'] },
  whatsapp: { social: ['post', 'story'], ad: ['ad_image'], reply: ['message_reply', 'canned_reply'] },
  search: { ad: ['ad_image'] },
  mail: { reply: ['message_reply', 'canned_reply'], corporate: ['article'] },
  site: { reply: ['message_reply', 'canned_reply'], corporate: ['article'], explain: ['explainer', 'feature_doc', 'step_guide'], ui: ['ui_text', 'error_message'] },
}

/** أشكال النوع على منصة بعينها. منصة بلا شكل لهذا النوع، أو مفيش منصة مختارة
 *  لسه، بترجع كل أشكال النوع — عشان ما يبقاش فيه طريق مسدود. */
export function formatsOnChannel(type: ContentType, channelId: string): ContentFormat[] {
  const allowed = FORMATS_BY_CHANNEL[channelId]?.[type.id]
  const picked = allowed ? type.formats.filter(format => allowed.includes(format.id)) : []
  return picked.length ? picked : type.formats
}

export const CONTENT_TYPES: ContentType[] = [
  { id: 'social', label: 'منشور سوشيال', hint: 'Hook، ثلاثة أسطر، Call to Action', workerType: 'social', shape: 'Hook · متن قصير · Call to Action', maxChars: 620, ctaExpected: true, formats: [
    { id: 'post', label: 'Image Post', shape: 'نص واحد متماسك — بدون شرائح' },
    { id: 'carousel', label: 'Carousel', shape: 'شرائح مرقّمة، أول شريحة هي الـHook' },
    { id: 'reel', label: 'Reel', shape: 'أول سطر Hook، وبعده جدول مشاهد: الثواني | الكلام | اللي على الشاشة | اللقطة، وآخر صف Call to Action. اللي على الشاشة سطر قصير يتقري في لمحة (٥ كلمات كحد أقصى)، غير اللي بيتقال، وبيلخّص أهم كلمة في اللقطة بدل ما يكرر الكلام' },
    { id: 'story', label: 'Story', shape: 'سطر أو سطرين — بدون مقدمات' },
  ], formatHint: 'Reel بيبدأ بهوك ومشاهد مرقّمة، وCarousel بيتقسّم شرائح أولها الـHook، وStory سطر أو سطرين، وImage Post نص واحد متماسك.' },
  { id: 'ad', label: 'إعلان قصير', hint: 'فايدة واحدة، Call to Action', workerType: 'ads', shape: 'وعد محدد · دليل · خطوة', maxChars: 280, ctaExpected: true, formats: [
    { id: 'ad_image', label: 'Image Ad', shape: 'زاوية بيعية واحدة · دعوة واحدة' },
    { id: 'ad_video', label: 'Video Ad', shape: 'نص يتحمّل يتقال في فيديو قصير · دعوة واحدة' },
  ], formatHint: 'Image Ad نص ثابت، وVideo Ad نص يتحمّل يتقال في فيديو قصير — الاتنين بزاوية بيعية واحدة ودعوة واحدة.' },
  { id: 'reply', label: 'رد على عميل', hint: 'تقدير، حل، خطوة', workerType: 'support', shape: 'تقدير · حل · خطوة', maxChars: 420, ctaExpected: true, formats: [
    { id: 'message_reply', label: 'Support Reply', shape: 'رد مباشر قصير — بدون مقدمات' },
    { id: 'canned_reply', label: 'Canned Reply', shape: 'نص قابل لإعادة الاستخدام · علامة مكان للمتغيرات' },
  ], formatHint: 'Support Reply رد مباشر قصير، وCanned Reply نص قابل لإعادة الاستخدام بعلامة مكان للمتغيرات.' },
  { id: 'corporate', label: 'مؤسسي', hint: 'خبر، سبب، أثر', workerType: 'institutional', shape: 'خبر · سبب · أثر', maxChars: 700, ctaExpected: false, formats: [
    { id: 'article', label: 'Article', shape: 'عنوان · عناوين فرعية · فقرات' },
  ] },
  { id: 'explain', label: 'شرح وتعليم', hint: 'فكرة واحدة، وخطوات مرقّمة', workerType: 'explain', shape: 'فكرة · شرح · خطوات', maxChars: 900, ctaExpected: false, formats: [
    { id: 'explainer', label: 'Explainer', shape: 'فكرة واحدة · تشبيه بسيط' },
    { id: 'feature_doc', label: 'Feature Docs', shape: 'عنوان الميزة · بتعمل إيه · إزاي تستخدمها · الشروط' },
    { id: 'step_guide', label: 'How-to Guide', shape: 'خطوات مرقّمة، كل خطوة فعل واحد' },
  ], formatHint: 'Explainer فكرة واحدة بتشبيه بسيط من غير مصطلحات، وFeature Docs عنوان ووظيفة وشروط، وHow-to Guide خطوات مرقّمة كل واحدة فعل واحد.' },
  { id: 'ui', label: 'نص واجهة', hint: 'سطر واحد واضح', workerType: 'ux', shape: 'سطر واحد', maxChars: 90, ctaExpected: false, formats: [
    { id: 'ui_text', label: 'UI Text', shape: 'النص كما يظهر للمستخدم — بس' },
    { id: 'error_message', label: 'Error Message', shape: 'سبب المشكلة · خطوة واحدة للحل' },
  ], formatHint: 'UI Text النص كما يظهر للمستخدم، وError Message سبب المشكلة وخطوة واحدة للحل.' },
]

export const OBJECTIVES: Choice[] = [
  // «عام» sends no goal at all: the writer picks from every framework of the
  // content type. It is first, and it is the default.
  { id: 'auto', label: 'عام' },
  { id: 'awareness', label: 'زيادة الوعي' },
  { id: 'engagement', label: 'التفاعل' },
  { id: 'sales', label: 'زيادة المبيعات' },
  { id: 'educate', label: 'التثقيف' },
  { id: 'trust', label: 'زيادة الثقة' },
]

// The goal the writer receives, in its own vocabulary. «تلقائي» sends none.
export const workerGoalFor = (objectiveId: string): string | undefined => {
  if (objectiveId === 'awareness') return 'awareness'
  if (objectiveId === 'engagement') return 'engagement'
  if (objectiveId === 'sales') return 'sales'
  if (objectiveId === 'educate') return 'education'
  if (objectiveId === 'trust') return 'trust'
  return undefined
}

/** The writer's own reading of the request: what it understood, what it needed
 *  and what worried it. It is the same model call's answer, not a second stage. */
export interface ModelBrief {
  idea: string
  message: string
  objective: string
  points: string[]
  missing: string[]
  risks: string[]
}

/** Where the framework came from: the objective the person picked, their own
 *  choice, or the content type when the goal has no framework of its own. */
export type FrameworkSource = 'goal' | 'explicit' | 'type' | 'auto'

// What the writer says it wrote with. Only the owner and the marketing-trained
// account ever see this: the names are technical and mean nothing to a brand.
export interface PieceFramework {
  id: string
  name: string
  /** The clean technical name the writer shows («Corporate FAQ»). Older workers
   *  send only name, so every screen falls back to it. */
  label?: string
  category?: string
  goals?: string[]
  useWhen?: string
  avoidWhen?: string
  structure?: { start?: string; middle?: string; end?: string }
  /** A worked example of the rhythm, in the writer's own words. */
  example?: string
}

// Technical framework names stay English. The worker sends a clean label; when
// it does not, the name it sends carries an Arabic gloss after a dash, so the
// gloss is cut here. A name that is all Arabic is left as it is.
const ARABIC_ONLY = /^[^A-Za-z]*$/
export const frameworkTitle = (framework: PieceFramework): string => {
  if (framework.label) return framework.label
  const name = framework.name || ''
  const cut = name.replace(/\s*[—–-]\s*[\u0600-\u06FF][\s\S]*$/, '').trim()
  if (!cut || ARABIC_ONLY.test(cut)) return name
  return cut
}

// Ordered by how the Saudi market actually uses them, not alphabetically:
// WhatsApp first for reach, then the social platforms, then the work and
// search channels. The ids stay stable so older pieces keep their channel.
export const CHANNELS: Choice[] = [
  { id: 'whatsapp', label: 'واتساب' },
  { id: 'instagram', label: 'إنستغرام' },
  { id: 'youtube', label: 'يوتيوب' },
  { id: 'tiktok', label: 'تيك توك' },
  { id: 'snapchat', label: 'سناب شات' },
  { id: 'x', label: 'إكس (تويتر)' },
  { id: 'facebook', label: 'فيسبوك' },
  { id: 'linkedin', label: 'لينكدإن' },
  { id: 'search', label: 'إعلان بحث' },
  { id: 'mail', label: 'بريد إلكتروني' },
  { id: 'site', label: 'الموقع أو المدونة' },
]

// One line of provenance: which stored value produced part of the text.
export interface TraceItem {
  source: string
  detail: string
}

// One shelf of the warehouse: what it changed in the text and what it refused.
export type ShelfStatus = 'passed' | 'changed' | 'rejected'

export interface ShelfResult {
  id: string
  name: string
  status: ShelfStatus
  detail: string
  changed: string[]
  rejected: string[]
}

export interface PieceHistory {
  at: string
  action: string
  by: string
  note?: string
}

// سقف «تعليمات أخرى» في الاستوديو: حقل قصير زي باقي الحقول القصيرة،
// ومش مساحة لكتابة بريف تاني.
export const NOTES_MAX_CHARS = 300

export interface ContentPiece {
  id: string
  // what it is
  brandId: string
  brandName: string
  typeId: string
  typeLabel: string
  /** شكل النص اللي اتكتب: ريل، كاروسيل… فاضي لقطعة قديمة قبل الحقل ده. */
  formatId?: string
  formatLabel?: string
  objectiveId: string
  objectiveLabel: string
  channelId: string
  channelLabel: string
  // what produced it
  profileId: string
  profileName: string
  marketId: string
  marketName: string
  /** السوق اتاختار بنفسه (فورم الاستيراد أو الاستوديو) — مش تعبئة افتراضية. */
  marketPicked?: boolean
  audienceId: string
  audienceName: string
  dnaVersionId: string
  dnaVersionLabel: string
  brief: string
  /** «تعليمات أخرى» اللي الشخص كتبها مع الطلب: بتتحفظ مع القطعة زي البريف،
   *  وبتتبعت للمحرك كطلب منه جوه نفس غلاف البيانات. فاضية = مفيش حقل خالص. */
  notes?: string
  /** طبقات اتقفلت بشرايط الاستوديو لهذه القطعة: بتتشال من الطلب خالص. */
  omit?: string[]
  /** تعديلات على قيم الطبقات لهذه القطعة وحدها: مش بتتكتب على هوية العلامة. */
  overrides?: { identity?: string; tone?: string; audience?: string; restrictions?: string; facts?: string }
  /** اختياره اليدوي للأمثلة المرجعية: معرّفات منشورات معتمدة، بترتيبه هو.
   *  الحقل مش موجود = الاختيار التلقائي (الأقرب للطلب). [] = اختار إن الطلب
   *  يمشي بلا أمثلة. الاختيار بيخص الطلب ده وحده، مش المساحة. */
  exampleIds?: string[]
  /** صورة من مكتبة الصور مربوطة بالقطعة (D1). فاضي = مفيش صورة. */
  imageId?: string
  /** كل صور القطعة (غلاف وشرائح) بمعرّفاتها في مكتبة الصور. */
  imageIds?: string[]
  // the text
  title: string
  body: string
  cta: string
  trace: TraceItem[]
  warnings: string[]
  // how it was written, and what each shelf did to it
  engine?: 'model' | 'assembler' | 'stub'
  engineNote?: string
  /** المحرك ما كتبش (حصة خلصت أو خطأ): النص ده من قواعد التطبيق، ومكتوب عليه كده. */
  engineFallback?: boolean
  reviewScore?: number
  /** The framework the writer used, when it names one. Kept with the piece. */
  framework?: PieceFramework | null
  /** From where the framework came: the goal, the person's own pick, or the type. */
  frameworkSource?: FrameworkSource | null
  /** The writer's own review notes, short lines, max 5. Shown under the result. */
  modelNotes?: string[]
  /** How the writer read the request. Shown above the result, compact.
   *  (Not `brief`: that one is the person's own text for the piece.) */
  modelBrief?: ModelBrief | null
  shelves?: ShelfResult[]
  // lifecycle
  /** تاريخ النشر المخطط: يوم واحد بلا وقت، بيتحدد من الاستوديو أو التقويم. */
  scheduledAt?: string
  /** ساعة النشر المخططة: 'HH:mm' بنفس يوم scheduledAt. اليوم بلا ساعة يبقى من غير وقت. */
  scheduledTime?: string
  /** المنصات اللي المنشور بيتنشر عليها: أكتر من منصة للمنشور الواحد. */
  channels?: string[]
  /** بريف المصمم: اللي التصميم محتاجه من المنشور ده. */
  designerBrief?: string
  /** مصدر القطعة: مولّدة في المنصة، أو محتوى قديم/خارجي اتضاف بالإيد، أو
   *  سكريبت ريل اتولد من تفريغ ووصل الاستوديو زي ما هو (من غير إعادة كتابة). */
  origin?: 'generated' | 'manual' | 'transcript'
  /** طول الريل المستهدف (ثواني) لما القطعة جاية من التفريغ: بيتعرض جنب المدة
   *  المحسوبة عشان الفرق يبان. */
  targetSeconds?: number
  status: PieceStatus
  version: number
  createdAt: string
  updatedAt: string
  approvedAt?: string
  approvedBy?: string
  /** An execution request handed to the team, with the approved text it names. */
  execution?: ExecutionRequest
  history: PieceHistory[]
}

export type ExecutionType = 'design' | 'motion' | 'publish' | 'edit'

export type ExecutionState = 'requested' | 'in_progress' | 'delivered'

export interface ExecutionRequest {
  type: ExecutionType
  at: string
  by: string
  state: ExecutionState
  /** ملاحظة العميل مع طلب التعديل: إيه اللي عايز يتظبط. */
  note?: string
  /** The delivered file, as a data URL the workspace carries with the piece. */
  deliverable?: { name: string; url: string; at: string }
}

export const executionStateLabel: Record<ExecutionState, string> = {
  requested: 'بانتظار البدء',
  in_progress: 'قيد التنفيذ',
  delivered: 'تم التسليم',
}

// طلب قديم اتسجل قبل ما الحالة تبقى موجودة: بيتقرأ كأنه «بانتظار البدء»،
// مش خانة فاضية في الشاشة.
export const executionStateOf = (execution?: ExecutionRequest | null): ExecutionState =>
  (execution && execution.state) || 'requested'

export const executionStateText = (execution?: ExecutionRequest | null): string =>
  executionStateLabel[executionStateOf(execution)]

export const EXECUTION_TYPES: { id: ExecutionType; label: string }[] = [
  { id: 'design', label: 'تصميم' },
  { id: 'motion', label: 'تحريك' },
  { id: 'publish', label: 'نشر' },
  // طلب التعديل على النص: بيتبعت من زرار على القطعة بملاحظة، ومش جزء من
  // حدود الباقات — هو الباب اللي العميل بيطلب منه خدمة التنفيذ.
  { id: 'edit', label: 'تعديل من الفريق' },
]

export const executionLabel = (type: ExecutionType): string =>
  EXECUTION_TYPES.find(t => t.id === type)?.label ?? type

export const statusLabel: Record<PieceStatus, string> = {
  idea: 'فكرة',
  draft: 'درافت',
  review: 'قيد المراجعة',
  in_progress: 'قيد التنفيذ',
  published: 'منشور',
}

export const statusTone: Record<PieceStatus, 'neutral' | 'warning' | 'info' | 'success'> = {
  idea: 'neutral',
  draft: 'neutral',
  review: 'warning',
  in_progress: 'info',
  published: 'success',
}

export const formatWhen = (iso?: string) => {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  // التاريخ بيتكتب بلغة الواجهة: عربي بأرقام عربية، وإنجليزي بأسماء وأرقام لاتينية.
  return new Intl.DateTimeFormat(getLang() === 'en' ? 'en-GB' : 'ar-EG-u-nu-arab', {
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
  }).format(date)
}

export const shortWhen = (iso?: string) => {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(getLang() === 'en' ? 'en-GB' : 'ar-EG-u-nu-arab', { day: 'numeric', month: 'long', year: 'numeric' }).format(date)
}
