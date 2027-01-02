// Brand DNA module — one typed model per entity in the screen spec (M3, SCR-301…305).
// All demo data lives in this file. A backend can replace the seed with API calls
// without touching the screens: they only read these shapes.

import { getLang, t, tf } from '../i18n'
export type Status = 'approved' | 'draft' | 'review'
export type DnaTabId = 'identity' | 'audience' | 'positioning' | 'voice' | 'facts'

export interface Brand {
  id: string
  name: string
  tagline: string
  sector: string
  workspace: string
  description: string
  marketIds: string[]
  activeVersionId: string
  owner: string
}

export interface DnaField {
  id: string
  tab: DnaTabId
  label: string
  value: string
  hint?: string
  source?: string
  status: Status
  // أثر الاعتماد: مين اعتمد الحقل وامتى. التعديل بعد كده ما بيمسحوش — بيضيف
  // عليه وقت آخر تعديل ومين عمله وعدد المرات.
  approvedAt?: string
  approvedBy?: string
  editedAt?: string
  editedBy?: string
  editCount?: number
}

/** اقتراح شريحة من المحرك قبل ما تبقى سطر في الهوية. الاقتراح بيعدّل ويتضاف
 *  أو يتشال، وما بيدخلش الهوية غير لما الشخص يقبله. */
export interface SegmentIdea {
  id: string
  name: string
  detail: string
  at?: string
}

export interface AudienceSegment {
  id: string
  name: string
  age: string
  summary: string
  needs: string[]
  objections: string[]
  channels: string[]
}

export interface ToneRule {
  id: string
  kind: 'do' | 'dont'
  text: string
}

export interface FactRow {
  id: string
  kind: 'fact' | 'source' | 'constraint'
  title: string
  detail: string
  verified: boolean
}

export interface ProfileExample {
  id: string
  text: string
  note: string
}

// How a writing profile shapes a sentence. These are the axes the assembler
// actually reads: each one changes the text, none of them is decoration.
export type StyleOpener = 'statement' | 'question' | 'scene'
export type StyleLength = 'short' | 'medium' | 'long'
export type StyleFormality = 'literary' | 'plain'
export type StyleAddress = 'singular' | 'plural'
export type StyleCloser = 'question' | 'invitation' | 'statement'

export type StyleOrder = 'audience-first' | 'claim-first' | 'proof-first'
export type StyleDepth = 'tight' | 'full'

export interface ProfileStyle {
  opener: StyleOpener
  sentence: StyleLength
  formality: StyleFormality
  address: StyleAddress
  closer: StyleCloser
  // Which middle section leads, and whether one proof or two carry it.
  order: StyleOrder
  depth: StyleDepth
}

export const DEFAULT_STYLE: ProfileStyle = {
  opener: 'statement',
  sentence: 'medium',
  formality: 'plain',
  address: 'singular',
  closer: 'statement',
  order: 'audience-first',
  depth: 'tight',
}

// Who the profile speaks to. The language comes first, the dialect sits under
// it, and how formal the Arabic is is its own setting rather than a property of
// the dialect. The tone is the mood of the speech, not the place it comes from.
export type ProfileLanguage = 'ar' | 'en'
export type SpeechFormality = 'fusha' | 'medium' | 'local'

export const PROFILE_LANGUAGES: { id: ProfileLanguage; label: string }[] = [
  { id: 'ar', label: 'عربي' },
  { id: 'en', label: 'إنجليزي' },
]

// Egypt first: the workspace's own market leads the list.
export const PROFILE_DIALECTS: Record<ProfileLanguage, { id: string; label: string }[]> = {
  ar: [
    { id: 'eg', label: 'مصري' },
    { id: 'sa', label: 'سعودي' },
    { id: 'ae', label: 'إماراتي' },
    { id: 'jo', label: 'أردني' },
    { id: 'other', label: 'لهجة أخرى' },
    // «لهجة عامة» مش خيار في القايمة، لكن مساحات قديمة محفوظة عليها، فبتفضل
    // معروفة عشان الاسم يتحل بدل ما يختفي.
    { id: 'general', label: 'لهجة عامة' },
  ],
  en: [
    // المسار الإنجليزي بيتسمّى بالإنجليزي: American / British / Canadian.
    { id: 'us', label: 'American' },
    { id: 'uk', label: 'British' },
    { id: 'ca', label: 'Canadian' },
  ],
}

/** اللهجات المعروضة في الاختيار: بدون «لهجة عامة» القديمة. */
export const DIALECT_OPTIONS = (language: ProfileLanguage) => (PROFILE_DIALECTS[language] ?? PROFILE_DIALECTS.ar).filter(d => d.id !== 'general')

// مستوى الإنجليزي: Formal / Semi-formal / Slang — بالإنجليزي زي ما محمد طلب.
export type EnRegister = 'formal' | 'semiformal' | 'slang'
export const PROFILE_REGISTERS: { id: EnRegister; label: string }[] = [
  { id: 'formal', label: 'Formal' },
  { id: 'semiformal', label: 'Semi-formal' },
  { id: 'slang', label: 'Slang' },
]

// النبرة قايمة ثابتة: الموديل ما بيخترعهاش، واليوزر بيختار منها.
export const PROFILE_TONES: { id: string; label: string }[] = [
  { id: 'formal', label: 'رسمية' },
  { id: 'corporate', label: 'مؤسسية' },
  { id: 'friendly', label: 'ودّية' },
  { id: 'direct', label: 'مباشرة' },
  { id: 'empathetic', label: 'متعاطفة' },
  { id: 'playful', label: 'مرحة' },
  { id: 'technical', label: 'تقنية' },
  { id: 'newsy', label: 'خبرية' },
]

// شرايح العملاء: قوايم جاهزة، مش نص حر.
export const SEGMENT_AGE = [
  { id: '18-24', label: '١٨–٢٤' },
  { id: '25-34', label: '٢٥–٣٤' },
  { id: '35-44', label: '٣٥–٤٤' },
  { id: '45-54', label: '٤٥–٥٤' },
  { id: '55+', label: '٥٥ وأكثر' },
]
export const SEGMENT_GENDER = [
  { id: 'all', label: 'الكل' },
  { id: 'men', label: 'رجال' },
  { id: 'women', label: 'نساء' },
]
export const SEGMENT_INCOME = [
  { id: 'budget', label: 'اقتصادي' },
  { id: 'mid', label: 'متوسط' },
  { id: 'premium', label: 'مرتفع' },
]
export const SEGMENT_CITY = [
  { id: 'riyadh', label: 'الرياض' },
  { id: 'jeddah', label: 'جدة' },
  { id: 'cairo', label: 'القاهرة' },
  { id: 'alex', label: 'الإسكندرية' },
  { id: 'dubai', label: 'دبي' },
  { id: 'abudhabi', label: 'أبوظبي' },
  { id: 'amman', label: 'عمّان' },
  { id: 'other', label: 'مدينة أخرى' },
]

export const SPEECH_FORMALITY: { id: SpeechFormality; label: string }[] = [
  { id: 'fusha', label: 'فصحى' },
  { id: 'medium', label: 'متوسطة' },
  { id: 'local', label: 'محلية' },
]

// Dialect labels the app stored before the speech band existed.
export const LEGACY_DIALECTS: Record<string, string> = {
  // «الخليجية» مش لهجة واحدة (سعودي/إماراتي/كويتي)، فمش بتتحوّل لسعودي:
  // بتفضل فاضية، والتطبيق يطلب من صاحب العلامة يختار.
  'المصرية': 'eg', 'الخليجية': '', 'الشامية': 'jo', 'المغاربية': 'other',
  // الفصحى مش لهجة: بتروح لمسار «عامة» اللي بيمنع مفردات اللهجات كلها.
  'العربية الفصحى': 'general',
}

// A profile saved before the speech band existed has no language, formality,
// tone or segment, and its dialect is a label rather than an id. It is filled in
// here so the screens and the request line read one shape.
// اسم اللهجة زي ما اتخزن في أي وقت: كود من أي لائحة، أو لابل عربي («مصري»،
// «المصرية»)، أو الاسم القديم اللي في LEGACY_DIALECTS. الشكل بيتوحّد الأول
// (تشكيل، «ال» التعريف، ة/ه، ى/ي) وبعدين بيتقابل مع الجدول.
const foldDialect = (text: string): string =>
  String(text ?? '')
    .trim()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/^ال/, '')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')

// كل الأشكال اللي ليها نفس المعنى. اللي مش هنا بيرجع '' — يعني «لهجة مش
// معروفة»، والتطبيق بيسأل بدل ما يخمّن سوق.
const DIALECT_ALIASES: Record<string, string> = {
  ...LEGACY_DIALECTS,
  'مصري': 'eg', 'مصر': 'eg',
  'سعودي': 'sa', 'السعودية': 'sa',
  'إماراتي': 'ae', 'اماراتي': 'ae', 'الإمارات': 'ae',
  'أردني': 'jo', 'اردني': 'jo', 'الأردن': 'jo',
  'عامة': 'general', 'فصحى': 'general', 'الفصحى': 'general',
  'خليجية': '', 'خليجي': '',
  'شامية': 'jo', 'شامي': 'jo',
  'مغاربية': 'other', 'مغاربي': 'other',
}

const DIALECT_LOOKUP: Record<string, string> = (() => {
  const table: Record<string, string> = {}
  for (const list of Object.values(PROFILE_DIALECTS)) {
    for (const item of list) {
      table[foldDialect(item.id)] = item.id
      table[foldDialect(item.label)] = item.id
    }
  }
  for (const [name, code] of Object.entries(DIALECT_ALIASES)) table[foldDialect(name)] = code
  return table
})()

/** كود اللهجة من أي شكل مخزّن (كود أو لابل)، أو '' لو مش معروفة. */
export const dialectCodeOf = (raw: string | null | undefined): string =>
  DIALECT_LOOKUP[foldDialect(String(raw ?? ''))] ?? ''

// نمط محفوظ قبل اللوائح الجديدة: اللغة واللهجة كانوا لابلز. التحويل بيحصل عند
// كل تحميل، فالأنماط القديمة بتفضل شغالة من غير ما حد يعيد إنشاءها. اللهجة اللي
// مش معروفة بتفضل زي ما هي عشان الشاشة تعرضها وتطلب اختيار بدل ما تخمّن.
export const normaliseProfile = (profile: WritingProfile): WritingProfile => {
  const language: ProfileLanguage = profile.language === 'en' || profile.language === 'ar'
    ? profile.language
    : (PROFILE_LANGUAGES.find(l => foldDialect(l.label) === foldDialect(String(profile.language ?? '')))?.id ?? 'ar')
  const code = dialectCodeOf(profile.dialect)
  return { ...profile, language, dialect: code || String(profile.dialect ?? '') }
}

export const speechOf = (profile: WritingProfile): WritingProfile => {
  const normal = normaliseProfile(profile)
  return {
    ...normal,
    formality: normal.formality ?? 'medium',
    enRegister: normal.enRegister ?? 'semiformal',
    tone: normal.tone ?? '',
    audienceId: normal.audienceId ?? '',
    dialectOther: normal.dialectOther ?? '',
    segment: normal.segment,
  }
}

// The pattern's name is not invented: it is the language and the dialect the
// person chose, in their own words. English keeps its Latin letters even when
// the screen is Arabic.
export const profileTitle = (profile: WritingProfile): string => {
  const spoken = speechOf(profile)
  const language = t(PROFILE_LANGUAGES.find(l => l.id === spoken.language)?.label ?? 'عربي')
  const raw = String(profile.dialect ?? '').trim()
  const dialect = spoken.dialect === 'other' && spoken.dialectOther?.trim()
    ? spoken.dialectOther.trim()
    : (dialectName(spoken.dialect) || raw || t('بدون لهجة'))
  return tf('{language} / {dialect}', { language, dialect })
}

export const dialectLabel = (language: ProfileLanguage, dialectId: string): string =>
  (PROFILE_DIALECTS[language] ?? PROFILE_DIALECTS.ar).find(d => d.id === dialectId)?.label ?? dialectId

// The dialect's own name, wherever it was stored: an id from either language's
// list, or a label written before the lists existed.
export const dialectName = (dialectId: string): string => {
  for (const list of Object.values(PROFILE_DIALECTS)) {
    const hit = list.find(d => d.id === dialectId)
    if (hit) return t(hit.label)
  }
  const legacy = LEGACY_DIALECTS[dialectId]
  return legacy ? dialectName(legacy) : dialectId
}

// Market settings stored before the new lists: the language was an Arabic label
// and the dialect a label too. Both are mapped here, so an old workspace opens
// on the new selects with a real value instead of an empty box.
const LEGACY_LANGUAGES: Record<string, ProfileLanguage> = {
  'العربية': 'ar', 'الإنجليزية': 'en', 'الفرنسية': 'ar',
}

export const marketOf = (market: Market): Market => {
  const language: ProfileLanguage = market.language === 'en' || market.language === 'ar'
    ? market.language
    : (LEGACY_LANGUAGES[market.language] ?? 'ar')
  const code = dialectCodeOf(market.dialect)
  const raw = String(market.dialect ?? '').trim()
  // لهجة معروفة بتتحوّل لكودها. اللي مش معروفة بتفضل فاضية (والشاشة تطلب
  // اختيار) بدل ما تقع على أول لائحة في صمت.
  const dialect = code && PROFILE_DIALECTS[language].some(d => d.id === code)
    ? code
    : (raw ? '' : PROFILE_DIALECTS[language][0].id)
  return { ...market, language, dialect }
}

export interface WritingProfile {
  id: string
  name: string
  marketId: string
  /** Arabic or English; it decides which dialects are offered under it. */
  language: ProfileLanguage
  /** One id from PROFILE_DIALECTS for this language. */
  dialect: string
  /** اللهجة اللي اليوزر كتبها بنفسه لما يختار «لهجة أخرى». */
  dialectOther?: string
  /** الشريحة: موظفين لعلامة مؤسسية، أو شريحة عملاء بقوايم جاهزة للتسويقية. */
  segment?: ProfileSegment
  /** How formal the Arabic is: its own axis, not a property of the dialect. */
  formality: SpeechFormality
  /** مستوى الإنجليزي: Formal / Semi-formal / Slang — محور تاني غير الفصحى. */
  enRegister?: EnRegister
  /** The mood of the speech, written freely: independent of the dialect. */
  tone: string
  /** The audience segment this profile writes for. */
  audienceId: string
  status: Status
  updatedAt: string
  owner: string
  examples: ProfileExample[]
  rules: ToneRule[]
  banned: string[]
  style: ProfileStyle
}

export type SegmentKind = 'employees' | 'customers'

export interface ProfileSegment {
  kind: SegmentKind
  ageId?: string
  genderId?: string
  incomeId?: string
  cityId?: string
}

/** وصف الشريحة زي ما بيتقال في الشاشة وفي البرومبت. */
export const segmentLabel = (segment?: ProfileSegment): string => {
  if (!segment) return ''
  if (segment.kind === 'employees') return 'موظفين'
  const parts = [
    SEGMENT_AGE.find(a => a.id === segment.ageId)?.label,
    SEGMENT_GENDER.find(g => g.id === segment.genderId)?.label,
    SEGMENT_INCOME.find(i => i.id === segment.incomeId)?.label,
    SEGMENT_CITY.find(c => c.id === segment.cityId)?.label,
  ].filter(Boolean)
  return parts.length ? `عملاء: ${parts.join(' · ')}` : ''
}

export interface GlossaryTerm {
  id: string
  term: string
  local: string
  note: string
}

export interface MarketPhrase {
  from: string
  to: string
}

export interface Market {
  id: string
  name: string
  code: string
  /** Arabic or English: it decides which dialects the market can carry. */
  language: ProfileLanguage
  /** One id from PROFILE_DIALECTS for this language. */
  dialect: string
  /** اللهجة اللي اليوزر كتبها بنفسه لما يختار «لهجة أخرى». */
  dialectOther?: string
  /** الشريحة: موظفين لعلامة مؤسسية، أو شريحة عملاء بقوايم جاهزة للتسويقية. */
  segment?: ProfileSegment
  coverage: number
  status: 'complete' | 'partial' | 'missing'
  glossary: GlossaryTerm[]
  /** Set once a seed glossary was offered to this market, so an emptied list stays empty. */
  glossarySeeded?: boolean
  // Whole-phrase replacements approved for this market. Whole phrases, so the
  // swap stays grammatical; a single-word synonym swap is never applied.
  phrases: MarketPhrase[]
  // Vocabulary this market's content must not use.
  avoid: string[]
}

export interface DnaChange {
  field: string
  before: string
  after: string
}

export interface DnaVersion {
  id: string
  label: string
  createdAt: string
  author: string
  reason: string
  status: 'active' | 'archived'
  contentCount: number
  changes: DnaChange[]
}

export interface AuditEntry {
  id: string
  at: string
  actor: string
  action: string
  target: string
  versionId?: string
}

export interface DiscoveryQuestion {
  id: string
  prompt: string
  hint?: string
  options?: string[]
  answer?: string
  state: 'answered' | 'open'
  followUpOf?: string
}

export interface DiscoveryDoc {
  id: string
  name: string
  type: string
  size: string
  status: 'extracted' | 'processing' | 'failed'
  fields: number
  /** سبب الفشل بالجملة اللي المستخدم يقدر يتصرف عليها، مش كود. */
  note?: string
  /** وقت آخر محاولة قراءة، بالساعة والدقيقة. */
  triedAt?: string
  /** الملف لسه فيه أمثلة التمبلت زي ما هي: الحقول الجاية منها أمثلة مش بيانات. */
  examples?: boolean
}

export interface ExtractedField {
  id: string
  /** مفتاح الاستخراج اللي جه من المحرك: هو اللي بيحدد بيت الحقل في الهوية. */
  key?: string
  label: string
  value: string
  confidence: number
  source: string
  /** The sentence in the document this value came from, quoted as it is. */
  quote?: string
  accepted: boolean
  /** القيمة اتعدّلت بإيد المستخدم، فهي مش نص المستند زي ما هو. */
  edited?: boolean
  /** القيمة زي ما طلعت من المستند قبل التعديل، عشان الفرق يفضل باين. */
  original?: string
}

// أقصى طول لكل حقل في هوية العلامة. نفس السقف اللي الطلب بيتبعت بيه للمحرك،
// فاللي المستخدم بيكتبه كامل هو اللي بيوصل: مفيش قص في السر. الحقل بيمنع
// الزيادة من الأول، والعدّاد تحته بيقوله باقي كام.
export const FIELD_MAX_CHARS: Record<string, number> = {
  'f-name': 60,
  'f-sector': 60,
  'f-tone': 120,
  'f-identity': 220,
  'f-vision': 220,
  'f-mission': 220,
  'f-messages': 220,
  'f-facts': 220,
  'f-audience': 220,
  'f-pos': 220,
  'f-promise': 220,
  'f-diff': 220,
}
export const DEFAULT_FIELD_MAX = 220
// حقول القوائم مفتوحة: «كلمات مفضلة» و«كلمات ممنوعة» قوائم بتطول بطبيعتها،
// وسقف صغير بيقطعها في نصها. بتتبعت كاملة، ومفيش عدّاد ولا maxLength عليها.
export const UNCAPPED_FIELDS = new Set(['f-preferred', 'f-banned'])
/** السقف، أو undefined لو الحقل مفتوح بلا سقف. */
export const fieldMax = (fieldId: string): number | undefined =>
  UNCAPPED_FIELDS.has(fieldId) ? undefined : (FIELD_MAX_CHARS[fieldId] ?? DEFAULT_FIELD_MAX)
/** سقف الحقل اللي مستخرج بيتكتب فيه، بالمفتاح أو باللابل. */
export const extractMax = (key?: string, label?: string): number | undefined => {
  const byKey = key ? EXTRACT_FIELDS[key] : undefined
  const byLabel = Object.values(EXTRACT_FIELDS).find(field => field.label === (label ?? '').trim())
  return fieldMax((byKey ?? byLabel)?.id ?? '')
}

// كل مفتاح استخراج وبيته في الهوية: الحقل اللي بيتكتب فيه، والتاب اللي بيظهر
// تحته، واللابل اللي بيتعرض. الجدول صريح بدل تخمين بالكلمات: «حقائق عن العلامة»
// كانت بتقع في «الهوية» لأن الكلمة فيها «حقيقة»، و«الرسائل الأساسية» و«الكلمات
// المفضلة/الممنوعة» مكانش لهم حقل أصلاً.
export const EXTRACT_FIELDS: Record<string, { id: string; tab: DnaTabId; label: string }> = {
  name: { id: 'f-name', tab: 'identity', label: 'اسم العلامة' },
  sector: { id: 'f-sector', tab: 'identity', label: 'القطاع' },
  identity: { id: 'f-identity', tab: 'identity', label: 'وصف العلامة' },
  vision: { id: 'f-vision', tab: 'identity', label: 'الرؤية' },
  mission: { id: 'f-mission', tab: 'identity', label: 'الرسالة' },
  positioning: { id: 'f-pos', tab: 'positioning', label: 'التموضع' },
  promise: { id: 'f-promise', tab: 'positioning', label: 'الوعد' },
  differentiator: { id: 'f-diff', tab: 'positioning', label: 'ما يميّزنا' },
  tone: { id: 'f-tone', tab: 'voice', label: 'نبرة العلامة' },
  messages: { id: 'f-messages', tab: 'voice', label: 'الرسائل الأساسية' },
  preferred: { id: 'f-preferred', tab: 'voice', label: 'كلمات مفضلة' },
  banned: { id: 'f-banned', tab: 'voice', label: 'كلمات ممنوعة' },
  audience: { id: 'f-audience', tab: 'audience', label: 'الجمهور المستهدف' },
  facts: { id: 'f-facts', tab: 'facts', label: 'حقائق عن العلامة' },
}

// No brand is planted. A new workspace starts empty, and the screens invite
// the person to fill their own identity, markets and voice.
export const brand: Brand = {
  id: 'brand-own',
  name: '',
  tagline: '',
  sector: '',
  workspace: 'مساحة العمل',
  description: '',
  marketIds: [],
  activeVersionId: '',
  owner: '',
}

// No fields are planted: the identity file starts empty and says so.
export const dnaFields: DnaField[] = []

// No audience segments are planted: the person writes their own.
export const audienceSegments: AudienceSegment[] = []

// No tone rules are planted.
export const toneRules: ToneRule[] = []

// No facts, sources or constraints are planted.
export const facts: FactRow[] = []

// نمط واحد مزروع: المصري. محمد راجعه قبل الاستخدام، فبيوصل كـ«معتمد» وبيبقى
// الافتراضي في إنشاء المحتوى — الحقول كلها من شيت «نمط الكتابة» في ملف مصر.
// باقي الأنماط مالهاش بذرة: النمط حاجة الشخص بيعملها بنفسه.
export const EGYPT_PROFILE_ID = 'p-eg-default'

export const EGYPT_PROFILE: WritingProfile = {
  id: EGYPT_PROFILE_ID,
  name: 'عربي / مصري، ودّي ومباشر',
  marketId: 'eg',
  language: 'ar',
  dialect: 'eg',
  // «مصري مفهوم» مش فصحى ومش عامية تقيلة.
  formality: 'medium',
  tone: 'ودّي وقريب من الناس، عملي ومقنع من غير مبالغة أو سوقية',
  audienceId: '',
  status: 'approved',
  updatedAt: '٢٤ ديسمبر ٢٠٢٦',
  owner: 'محمد — مولّد وراجعه',
  examples: [
    {
      id: 'p-eg-ex-1',
      text: 'الخلاصة في سطرين.\n\nوفّر وقتك وابدأ صح مع حلول عملية تناسب شغلك اليومي من غير تعقيد ولا مصاريف مخفية.\n\nجرّبها دلوقتي وابعَت لنا في الكومنتات.',
      note: 'مثال كامل بالنمط: Hook، بعده النص، وآخر سطر Call to Action.',
    },
  ],
  rules: [
    { id: 'p-eg-r-1', kind: 'do', text: 'إيموجي من ١ لـ٢ في نهاية الجملة أو الـCall to Action بس، مش في كل سطر.' },
    { id: 'p-eg-r-2', kind: 'do', text: 'هاشتاقات من ٢ لـ٤ بالمصري ومن غير مسافات — الهاشتاق بيتحسب من موضوع المنشور، مش من النمط.' },
    { id: 'p-eg-r-3', kind: 'do', text: 'الـHook سؤال حاد أو مشهد يومي مألوف أو جملة خبر قصيرة، ٨ كلمات كحد أقصى.' },
    { id: 'p-eg-r-4', kind: 'do', text: 'الـCall to Action دعوة واضحة وودّية: «اطلب دلوقتي»، «احجز مكانك»، «قولنا رأيك في الكومنتات».' },
    { id: 'p-eg-r-5', kind: 'do', text: 'جملة قصيرة إلى متوسطة (١٠–١٦ كلمة)، واضحة ومباشرة.' },
    { id: 'p-eg-r-6', kind: 'dont', text: 'مفردات خليجية: شوف، لين، شي، يمديك.' },
    { id: 'p-eg-r-7', kind: 'dont', text: 'فصحى صحف ثقيلة، ومبالغات دعائية («الأقوى على الإطلاق»)، وحشو زائد.' },
  ],
  banned: ['شوف', 'لين', 'شي', 'يمديك'],
  style: {
    opener: 'question',
    sentence: 'medium',
    formality: 'plain',
    address: 'singular',
    closer: 'invitation',
    order: 'audience-first',
    depth: 'tight',
  },
}

// النمط السعودي: بذرة بنفس شكل نمط مصر — نفس الحقول، وكلام سوق حقيقي مش فصحى
// محطوط فيها كلمات سعودية. لسه «مسودة»: محمد ما راجعهوش، فما بياخدش وضع
// «معتمد» من نفسه، وشاشة المراجعة بتقول كده لحد ما يعتمده.
export const SAUDI_PROFILE_ID = 'p-sa-default'

export const SAUDI_PROFILE: WritingProfile = {
  id: SAUDI_PROFILE_ID,
  name: 'عربي / سعودي، واضح وقريب',
  marketId: 'sa',
  language: 'ar',
  dialect: 'sa',
  // سعودي مفهوم: كلام ناس بيتكلموا عادي، مش فصحى إعلانية ومش عامية تقيلة.
  formality: 'medium',
  tone: 'واضح ومباشر، كلام واحد من البلد بيكلمك، من غير مبالغة ولا فصحى إعلانية',
  audienceId: '',
  status: 'draft',
  updatedAt: '٣١ ديسمبر ٢٠٢٦',
  owner: 'بذرة من التطبيق — محتاجة مراجعتك',
  examples: [
    {
      id: 'p-sa-ex-1',
      text: 'تبدأ يومك بخطوة صغيرة، ولا بخطوات كثيرة ما تخلص؟\n\nعندنا طريقة أبسط توفّر عليك وقتك، وتقدر تجربها الحين من غير التزام.\n\nجرّب الحين وقل لنا وش رايك.',
      note: 'مثال بالنمط نفسه بس من غير مجال ولا منتج: سؤال قصير في البداية، بعده معلومة واحدة واضحة، وآخر سطر Call to Action سعودي. المجال بييجي من قطاع العلامة، مش من النمط.',
    },
  ],
  rules: [
    { id: 'p-sa-r-1', kind: 'do', text: 'الـHook سؤال قصير أو جملة خبر من كلام الناس، ٨ كلمات كحد أقصى: «وش رايك…»، «عندك…»، «تعرف إن…».' },
    { id: 'p-sa-r-2', kind: 'do', text: 'كلمات البلد: الحين، عندنا، تقدر، غير كذا، بس، يوصلك، جرّب. ومن غير «دلوقتي» ولا «خالص» ولا «أوي».' },
    { id: 'p-sa-r-3', kind: 'do', text: 'جملة قصيرة (٨–١٤ كلمة)، والمعلومة قبل الوصف: السعر، المدة، الشرط.' },
    { id: 'p-sa-r-4', kind: 'do', text: 'Call to Action واحد واضح: «اطلب الحين»، «احجز موعدك»، «كلّمنا على الواتساب».' },
    { id: 'p-sa-r-5', kind: 'do', text: 'إيموجي واحد أو اثنين في الآخر بس، مش في كل سطر.' },
    { id: 'p-sa-r-6', kind: 'do', text: 'هاشتاقات من ٢ لـ٤، بلهجة البلد ومن غير مسافات — الهاشتاق بيتحسب من موضوع المنشور، مش من النمط.' },
    { id: 'p-sa-r-7', kind: 'dont', text: 'مفردات مصرية أو شامية: دلوقتي، خالص، أوي، بتاع، عايز، مش، هلق، منيح، كتير.' },
    { id: 'p-sa-r-8', kind: 'dont', text: 'فصحى إعلانية: نقدم لكم، يسرنا، نحرص على، بالإضافة إلى، يمكنكم.' },
    { id: 'p-sa-r-9', kind: 'dont', text: 'مبالغات: «الأقوى»، «الأول والوحيد»، «عرض لا يفوتك».' },
  ],
  banned: ['دلوقتي', 'خالص', 'أوي', 'بتاع', 'عايز', 'هلق', 'منيح', 'كتير', 'نقدم لكم', 'يسرنا', 'يمكنكم'],
  style: {
    opener: 'question',
    sentence: 'short',
    formality: 'plain',
    address: 'singular',
    closer: 'invitation',
    order: 'audience-first',
    depth: 'tight',
  },
}

export const writingProfiles: WritingProfile[] = [EGYPT_PROFILE, SAUDI_PROFILE]

const marketSeeds: Omit<Market, 'phrases' | 'avoid'>[] = [
  // The four markets the app speaks are listed by name and dialect only.
  // Nothing is planted inside them: the glossary, the phrase pairs and the
  // forbidden words are what the person adds for their own brand.
  { id: 'sa', name: 'السعودية', code: 'ar-SA', language: 'ar', dialect: 'sa', coverage: 0, status: 'missing', glossary: [] },
  { id: 'ae', name: 'الإمارات', code: 'ar-AE', language: 'ar', dialect: 'ae', coverage: 0, status: 'missing', glossary: [] },
  { id: 'eg', name: 'مصر', code: 'ar-EG', language: 'ar', dialect: 'eg', coverage: 0, status: 'missing', glossary: [] },
  { id: 'jo', name: 'الأردن', code: 'ar-JO', language: 'ar', dialect: 'jo', coverage: 0, status: 'missing', glossary: [] },
]

// No phrase pairs and no forbidden words are planted for any market.
// بذرة معجم لكل سوق: مفردات يومية بديل الفصحى، عشان أول نص يطلع بلهجة.
// كلها موسومة «غير مراجعة»: التطبيق ما بيبدّلهاش آليًا في النص، لكنها بتتبعت
// للمحرك كي يكتب باللهجة، ولحد ما مراجع من نفس البلد يعتمدها تفضل بذرة.
// البذرة ما بترفعش التغطية: التغطية للمصطلحات المعتمدة.
export const seedGlossaries: Record<string, GlossaryTerm[]> = {
  sa: [
    { id: 'seed-sa-1', term: 'نقدم لكم', local: 'عندنا', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-2', term: 'يمكنك', local: 'تقدر', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-3', term: 'يجب عليك', local: 'لازم', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-4', term: 'يرجى', local: 'اكتب', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-5', term: 'يسرنا', local: 'نعلن', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-6', term: 'بالإضافة إلى', local: 'غير كذا', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-7', term: 'أيضاً', local: 'بعد', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-8', term: 'الآن', local: 'الحين', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-9', term: 'مرحباً', local: 'هلا', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-10', term: 'أهلاً وسهلاً', local: 'حياك الله', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-11', term: 'من فضلك', local: 'لو سمحت', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-12', term: 'شكراً', local: 'تسلم', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-13', term: 'آسف', local: 'أعتذر', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-14', term: 'جداً', local: 'مرّة', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-15', term: 'دائماً', local: 'دايم', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-16', term: 'فقط', local: 'بس', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-17', term: 'لكن', local: 'بس', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-18', term: 'ربما', local: 'يمكن', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-19', term: 'كيف حالك؟', local: 'وش لونك؟', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-20', term: 'مع السلامة', local: 'في أمان الله', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-21', term: 'نقود', local: 'فلوس', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-22', term: 'جميل', local: 'زين', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-23', term: 'رائع', local: 'رهيب', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-24', term: 'بسرعة', local: 'قوام', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-25', term: 'غداً', local: 'باكر', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
    { id: 'seed-sa-26', term: 'ماذا', local: 'وش', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع سعودي' },
  ],
  ae: [
    { id: 'seed-ae-1', term: 'الآن', local: 'الحين', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع إماراتي' },
    { id: 'seed-ae-2', term: 'يمكنك', local: 'تقدر', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع إماراتي' },
    { id: 'seed-ae-3', term: 'يجب عليك', local: 'لازم', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع إماراتي' },
    { id: 'seed-ae-4', term: 'يرجى', local: 'لو سمحت', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع إماراتي' },
    { id: 'seed-ae-5', term: 'ماذا', local: 'شو', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع إماراتي' },
    { id: 'seed-ae-6', term: 'لماذا', local: 'ليش', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع إماراتي' },
    { id: 'seed-ae-7', term: 'كيف حالك؟', local: 'شحالك', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع إماراتي' },
    { id: 'seed-ae-8', term: 'مرحباً', local: 'هلا', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع إماراتي' },
    { id: 'seed-ae-9', term: 'أهلاً وسهلاً', local: 'حياك الله', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع إماراتي' },
    { id: 'seed-ae-10', term: 'شكراً', local: 'مشكور', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع إماراتي' },
  ],

  eg: [
    { id: 'seed-eg-1', term: 'يمكنك', local: 'تقدر', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع مصري' },
    { id: 'seed-eg-2', term: 'يجب عليك', local: 'لازم', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع مصري' },
    { id: 'seed-eg-3', term: 'الآن', local: 'دلوقتي', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع مصري' },
    { id: 'seed-eg-4', term: 'أيضاً', local: 'كمان', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع مصري' },
    { id: 'seed-eg-5', term: 'فقط', local: 'بس', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع مصري' },
    { id: 'seed-eg-6', term: 'لكن', local: 'بس', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع مصري' },
    { id: 'seed-eg-7', term: 'ماذا', local: 'إيه', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع مصري' },
    { id: 'seed-eg-8', term: 'لماذا', local: 'ليه', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع مصري' },
    { id: 'seed-eg-9', term: 'كيف حالك؟', local: 'إزيك', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع مصري' },
    { id: 'seed-eg-10', term: 'مرحباً', local: 'أهلاً', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع مصري' },
    { id: 'seed-eg-11', term: 'شكراً', local: 'متشكرين', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع مصري' },
    { id: 'seed-eg-12', term: 'جداً', local: 'خالص', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع مصري' },
  ],

  jo: [
    { id: 'seed-jo-1', term: 'الآن', local: 'هلق', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع أردني' },
    { id: 'seed-jo-2', term: 'يمكنك', local: 'بتقدر', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع أردني' },
    { id: 'seed-jo-3', term: 'يجب عليك', local: 'لازم', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع أردني' },
    { id: 'seed-jo-4', term: 'يرجى', local: 'لو سمحت', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع أردني' },
    { id: 'seed-jo-5', term: 'ماذا', local: 'شو', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع أردني' },
    { id: 'seed-jo-6', term: 'لماذا', local: 'ليش', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع أردني' },
    { id: 'seed-jo-7', term: 'كيف حالك؟', local: 'كيفك', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع أردني' },
    { id: 'seed-jo-8', term: 'مرحباً', local: 'هلا', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع أردني' },
    { id: 'seed-jo-9', term: 'شكراً', local: 'يسلمو', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع أردني' },
    { id: 'seed-jo-10', term: 'جداً', local: 'كتير', note: 'بذرة غير مراجعة — تحتاج اعتماد مراجع أردني' },
  ],

}

// كود لهجة السوق اللي بيتبعت للمحرك: اللهجة المخزّنة لو كانت كود معروف،
// وإلا هوية السوق نفسها (sa/eg/ae/jo) — الأسواق الأربعة مسماة بلهجاتها.
// مساحة عمل قديمة مخزّنة «المصرية» أو «الفصحى» بتخرج من هنا بكود، مش باسم.
const MARKET_IDS = ['sa', 'eg', 'ae', 'jo']
export const marketDialectCode = (market: Market): string => {
  const code = dialectCodeOf(market.dialect)
  if (code) return code
  if (MARKET_IDS.includes(market.id)) return market.id
  return marketOf(market).dialect
}

// السوق بعد التطبيع، ولهجته منسوبة لسوقه: العرض في الشاشات بيستخدم دي،
// فالسوق ما بيعرضش لهجة تناقض اللي بيتبعت للمحرك.
export const marketWithDialect = (market: Market): Market => ({ ...marketOf(market), dialect: marketDialectCode(market) })

// اسم المراجع اللي البذرة بتطلب اعتماده: من نفس سوق المصطلح، مش سعودي للكل.
const SEED_REVIEWERS: Record<string, string> = { sa: 'سعودي', eg: 'مصري', ae: 'إماراتي', jo: 'أردني' }
export const seedReviewer = (market: Market): string => SEED_REVIEWERS[marketDialectCode(market)] ?? 'من نفس السوق'

const SEED_NOTE_START = 'بذرة غير مراجعة — تحتاج اعتماد مراجع '

// مساحة عمل اتزرعت قبل ما البذرة تبقى باسم سوقها: كل ملاحظاتها بتقول «مراجع
// سعودي» حتى في مصر والإمارات والأردن. بنصلّح اسم المراجع في بنود البذرة بس
// (اللي معرّفها seed-)، وملاحظة أي مصطلح كتبه العميل بنسيبها زي ما هي.
export const relabelSeedNotes = (market: Market): Market => {
  const reviewer = seedReviewer(market)
  const isSeed = (note: string) => note.startsWith(SEED_NOTE_START) && note !== SEED_NOTE_START + reviewer
  if (!market.glossary.some(t => t.id.startsWith('seed-') && isSeed(t.note || ''))) return market
  return {
    ...market,
    glossary: market.glossary.map(t =>
      t.id.startsWith('seed-') && isSeed(t.note || '')
        ? { ...t, note: SEED_NOTE_START + reviewer }
        : t),
  }
}

// A market that was never seeded takes its seed the first time it is opened;
// once it is marked, an emptied glossary stays empty, because that is a choice.
// البذرة القديمة كانت بتزرع معجم قهوة تجريبي (قهوة/إبريق/باردة). المساحات اللي
// اتعملت قبل ما البذرة دي تتشال لسه شايلة الصفوف في مستندها، وكانت بتتبعت
// للمحرك كأنها مفردات العلامة المعتمدة — فالنص بيتطالب بكلمات محدش اختارها.
// الصفوف دي بقايا عرض، فبتتشال عند التحميل. أي صف المستخدم كتبه بنفسه بيفضل.
const PLANTED_DEMO_TERMS: { term: string; local: string }[] = [
  { term: 'قهوة', local: 'بُن' },
  { term: 'إبريق', local: 'كنكة' },
  { term: 'باردة', local: 'ساقعة' },
]
const withoutPlantedTerms = (market: Market): Market => {
  const glossary = market.glossary ?? []
  const kept = glossary.filter(row => !PLANTED_DEMO_TERMS.some(demo =>
    (row.term ?? '').trim() === demo.term && (row.local ?? '').trim() === demo.local))
  return kept.length === glossary.length ? market : { ...market, glossary: kept }
}

export const withSeedGlossary = (list: Market[]): Market[] =>
  list.map(market => withoutPlantedTerms(relabelSeedNotes(market.glossarySeeded
    ? market
    : { ...market, glossary: market.glossary.length ? market.glossary : (seedGlossaries[market.id] ?? []), glossarySeeded: true })))

const marketExtras: Record<string, Pick<Market, 'phrases' | 'avoid'>> = {
  sa: { phrases: [], avoid: [] },
  ae: { phrases: [], avoid: [] },
  eg: { phrases: [], avoid: [] },
  jo: { phrases: [], avoid: [] },
}

export const markets: Market[] = marketSeeds.map(market => ({
  ...market,
  glossary: seedGlossaries[market.id] ?? market.glossary,
  phrases: marketExtras[market.id]?.phrases ?? [],
  avoid: marketExtras[market.id]?.avoid ?? [],
}))

// No versions are planted: the first one is the person's own save.
export const dnaVersions: DnaVersion[] = []

// The log starts empty; every entry is something the person did.
export const auditLog: AuditEntry[] = []

export const discoveryQuestions: DiscoveryQuestion[] = [
  { id: 'q1', prompt: 'لماذا بدأت العلامة؟', hint: 'الجملة التي تقولها لأقرب شخص، لا للمستثمر.', state: 'open' },
  { id: 'q2', prompt: 'ما الذي يجب أن يشعر به العميل بعد أول تجربة؟', state: 'open' },
  { id: 'q3', prompt: 'ما الجملة التي لا تقولها العلامة أبدًا؟', state: 'open' },
  { id: 'q4', prompt: 'من هو المنافس الذي تحترمه؟ ولماذا؟', state: 'open' },
  {
    id: 'q5',
    prompt: 'سوق واحد أم أكثر من سوق؟ وهل النبرة تختلف بينهم أم تكون موحدة؟',
    options: ['سوق واحد', 'أكثر من سوق، بنبرة مختلفة لكل سوق', 'أكثر من سوق، بنبرة واحدة موحدة'],
    state: 'open',
  },
  { id: 'q6', prompt: 'ما الحد الذي لا تتجاوزه العلامة في الادعاءات؟', hint: 'صحي؟ سعري؟ منافسة؟', state: 'open' },
  { id: 'q7', prompt: 'لو رفض العميل السعر، ما البديل الذي تقدمه؟', state: 'open' },
]

// No documents are planted.
export const discoveryDocs: DiscoveryDoc[] = []

// Nothing is extracted until a document is uploaded.
export const extractedFields: ExtractedField[] = []

// أسماء النسخ بالترتيب: الأولى، الثانية، الثالثة… بدل أرقام V1.0 اللي
// مالهاش معنى عند العميل.
const VERSION_ORDINALS = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة']

/** ترتيب النسخة بالكلام: «الثالثة» (index يبدأ من صفر = الأقدم). */
export const versionOrdinal = (index: number): string =>
  VERSION_ORDINALS[index] ? t(VERSION_ORDINALS[index]) : `رقم ${arabicDigits(index + 1)}`

export const arabicDigits = (value: number | string) =>
  getLang() === 'en' ? String(value) : String(value).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)])
