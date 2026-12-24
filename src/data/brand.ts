// Brand DNA module — one typed model per entity in the screen spec (M3, SCR-301…305).
// All demo data lives in this file. A backend can replace the seed with API calls
// without touching the screens: they only read these shapes.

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
    { id: 'other', label: 'سوق آخر' },
  ],
  en: [
    { id: 'us', label: 'أمريكان' },
    { id: 'uk', label: 'بريتش' },
  ],
}

export const SPEECH_FORMALITY: { id: SpeechFormality; label: string }[] = [
  { id: 'fusha', label: 'فصحى' },
  { id: 'medium', label: 'متوسطة' },
  { id: 'local', label: 'محلية' },
]

// Dialect labels the app stored before the speech band existed.
export const LEGACY_DIALECTS: Record<string, string> = {
  'المصرية': 'eg', 'الخليجية': 'sa', 'الشامية': 'jo', 'المغاربية': 'other', 'العربية الفصحى': 'sa',
}

// A profile saved before the speech band existed has no language, formality,
// tone or segment, and its dialect is a label rather than an id. It is filled in
// here so the screens and the request line read one shape.
export const speechOf = (profile: WritingProfile): WritingProfile => {
  const language: ProfileLanguage = profile.language === 'en' ? 'en' : 'ar'
  const known = PROFILE_DIALECTS[language].some(d => d.id === profile.dialect)
  return {
    ...profile,
    language,
    dialect: known ? profile.dialect : (LEGACY_DIALECTS[profile.dialect] ?? PROFILE_DIALECTS[language][0].id),
    formality: profile.formality ?? 'medium',
    tone: profile.tone ?? '',
    audienceId: profile.audienceId ?? '',
  }
}

export const dialectLabel = (language: ProfileLanguage, dialectId: string): string =>
  (PROFILE_DIALECTS[language] ?? PROFILE_DIALECTS.ar).find(d => d.id === dialectId)?.label ?? dialectId

// The dialect's own name, wherever it was stored: an id from either language's
// list, or a label written before the lists existed.
export const dialectName = (dialectId: string): string => {
  for (const list of Object.values(PROFILE_DIALECTS)) {
    const hit = list.find(d => d.id === dialectId)
    if (hit) return hit.label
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
  const known = PROFILE_DIALECTS[language].some(d => d.id === market.dialect)
  const mapped = known ? market.dialect : LEGACY_DIALECTS[market.dialect]
  const dialect = mapped && PROFILE_DIALECTS[language].some(d => d.id === mapped) ? mapped : PROFILE_DIALECTS[language][0].id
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
  /** How formal the Arabic is: its own axis, not a property of the dialect. */
  formality: SpeechFormality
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
  coverage: number
  status: 'complete' | 'partial' | 'missing'
  glossary: GlossaryTerm[]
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
}

export interface ExtractedField {
  id: string
  label: string
  value: string
  confidence: number
  source: string
  accepted: boolean
}

export const brand: Brand = {
  id: 'brand-athar',
  name: 'أثر',
  tagline: 'قهوة تُترك أثرًا',
  sector: 'قهوة مختصة',
  workspace: 'مساحة العمل الرئيسية',
  description: 'محمصة قهوة مختصة عربية، تبدأ من الرياض وتوسّع في مصر والخليج.',
  marketIds: ['sa', 'ae', 'eg', 'jo'],
  activeVersionId: 'v1.4',
  owner: 'سارة العتيبي',
}

export const dnaFields: DnaField[] = [
  { id: 'f-vision', tab: 'identity', label: 'الرؤية', value: 'أن يصبح لكل بيت عربي فنجان يعرف صاحبه باسمه.', source: 'جلسة الاكتشاف · ٢١ يوليو', status: 'approved' },
  { id: 'f-mission', tab: 'identity', label: 'الرسالة', value: 'نحمّص القهوة على دفعات صغيرة، ونحكي قصة كل محصول بلغة أهله.', source: 'جلسة الاكتشاف · ٢١ يوليو', status: 'approved' },
  { id: 'f-identity', tab: 'identity', label: 'وصف العلامة', value: 'محمصة مختصة تُباع بقصة محصولها، لا بخصمها. تعمل مع مزارع واحد في كل موسم وتكتب اسمه على الكيس.', source: 'دليل الهوية V1.4', status: 'approved' },
  { id: 'f-name', tab: 'identity', label: 'الاسم والكتابة المعتمدة', value: 'أثر — تُكتب «أثر» منفردة، وبالإنجليزية ATHAR بحروف كبيرة.', hint: 'لا تُكتب «اثر» بهمزة قطع ناقصة.', source: 'دليل الهوية V1.4', status: 'approved' },
  { id: 'f-aud-1', tab: 'audience', label: 'الشريحة الأولى', value: 'شاربو القهوة المختصة · ٢٥–٣٨ · المدن الكبرى', source: 'تحليل ٤٢ منشورًا سابقًا', status: 'approved' },
  { id: 'f-aud-2', tab: 'audience', label: 'الشريحة الثانية', value: 'أصحاب المقاهي والشركاء · ٣٠–٥٠ · قرار شراء بطيء', source: 'ملاحظات فريق المبيعات', status: 'approved' },
  { id: 'f-aud-3', tab: 'audience', label: 'الشريحة الثالثة', value: 'الباحثون عن هدية · ٢٨–٤٥ · يقررون في المناسبات', status: 'draft' },
  { id: 'f-pos', tab: 'positioning', label: 'التموضع', value: 'قهوة مختصة عربية تُحمّص على دفعات صغيرة، وتُباع بقصة محصولها لا بخصمها.', source: 'دليل الهوية V1.4', status: 'approved' },
  { id: 'f-promise', tab: 'positioning', label: 'الوعد', value: 'كل كيس يحمل اسم المزرعة والموسم ودرجة التحميص، مكتوبة بخط واضح.', source: 'دليل الهوية V1.4', status: 'approved' },
  { id: 'f-diff', tab: 'positioning', label: 'ما يميّزنا', value: 'دفعات لا تزيد عن ١٢ كجم، وتحميص أسبوعي، ومقابلة مع المزارع في كل موسم.', status: 'review' },
  { id: 'f-persona', tab: 'voice', label: 'شخصية العلامة', value: 'دافئة، واثقة، قريبة. تعرف ما تقوله ولا ترفع صوتها.', source: 'دليل الهوية V1.4', status: 'approved' },
  { id: 'f-voice', tab: 'voice', label: 'نبرة التواصل', value: 'فصحى مبسطة في المحتوى المكتوب، ولهجة السوق في المحادثات والردود.', source: 'تحديث ١٨ ديسمبر', status: 'review' },
  { id: 'f-say', tab: 'voice', label: 'ما نقوله دائمًا', value: 'نبدأ بفعل، ونصف النكهة بمقارنة مألوفة: تمر، لوز، عسل.', status: 'approved' },
  { id: 'f-notsay', tab: 'voice', label: 'ما لا نقوله', value: 'لا «الأفضل في العالم»، ولا أرقام بلا مصدر، ولا «عزيزي العميل».', status: 'approved' },
  { id: 'f-claim', tab: 'facts', label: 'ادعاء معتمد', value: 'نحمّص في الرياض على دفعات لا تزيد عن ١٢ كجم.', source: 'مقابلة المؤسس · نوفمبر ٢٠٢٦', status: 'approved' },
  { id: 'f-market', tab: 'facts', label: 'حقيقة عن السوق', value: '٦٨٪ من الطلبات تأتي من الرياض وجدة، والباقي من مصر والإمارات.', source: 'تقرير المبيعات · نوفمبر ٢٠٢٦', status: 'approved' },
]

export const audienceSegments: AudienceSegment[] = [
  {
    id: 'seg-1',
    name: 'شاربو القهوة المختصة',
    age: '٢٥–٣٨',
    summary: 'يشترون أسبوعيًا، يقرؤون الكيس قبل أن يفتحوه، ويجرّبون محصولًا جديدًا كل شهر.',
    needs: ['نكهة واضحة ومقارنة مألوفة', 'شفافية المصدر والموسم', 'طقس صباحي بسيط'],
    objections: ['السعر أعلى من المتجر', 'يخافون من تحضير معقّد'],
    channels: ['إنستغرام', 'تيك توك', 'نشرة بريدية'],
  },
  {
    id: 'seg-2',
    name: 'أصحاب المقاهي والشركاء',
    age: '٣٠–٥٠',
    summary: 'قرار شراء بطيء، يهمّهم الانتظام والتدريب أكثر من السعر.',
    needs: ['توريد منتظم بالكميات المتفق عليها', 'تدريب الباريستا', 'هامش ربح واضح'],
    objections: ['تقلّب السعر بين المواسم', 'الالتزام بالكميات في الذروة'],
    channels: ['زيارات ميدانية', 'لينكدإن', 'واتساب'],
  },
  {
    id: 'seg-3',
    name: 'الباحثون عن هدية',
    age: '٢٨–٤٥',
    summary: 'يقررون في المناسبات والأعياد، ويهتمون بالتغليف والرسالة أكثر من النكهة.',
    needs: ['تغليف جاهز للإهداء', 'بطاقة رسالة شخصية', 'توصيل في الموعد'],
    objections: ['لا يعرفون الفرق بين المحاصيل', 'يخافون أن تصل متأخرة'],
    channels: ['إنستغرام', 'بحث جوجل', 'متجر الجملة'],
  },
]

export const toneRules: ToneRule[] = [
  { id: 'r1', kind: 'do', text: 'نبدأ بفعل، وننتهي بسؤال بسيط.' },
  { id: 'r2', kind: 'do', text: 'نصف النكهة بمقارنة مألوفة: تمر، لوز، عسل.' },
  { id: 'r3', kind: 'do', text: 'نكتب اسم المزرعة والموسم في كل مرة.' },
  { id: 'r4', kind: 'dont', text: 'لا «الأفضل في العالم» ولا أرقام بلا مصدر.' },
  { id: 'r5', kind: 'dont', text: 'لا نخاطب القارئ بـ«عزيزي العميل».' },
  { id: 'r6', kind: 'dont', text: 'لا نستخدم أسعارًا في المحتوى التحريري.' },
]

export const facts: FactRow[] = [
  { id: 'fa1', kind: 'fact', title: 'دفعات التحميص', detail: 'لا تزيد عن ١٢ كجم للدفعة الواحدة، تحميص أسبوعي.', verified: true },
  { id: 'fa2', kind: 'fact', title: 'المصدر', detail: 'مزارع واحد لكل موسم، ويُكتب اسمه على الكيس.', verified: true },
  { id: 'fa3', kind: 'fact', title: 'التوزيع', detail: '٦٨٪ من الطلبات من الرياض وجدة، والباقي مصر والإمارات.', verified: true },
  { id: 'fa4', kind: 'source', title: 'دليل الهوية V1.4', detail: 'PDF · ٢.٤ ميجابايت · اعتُمد في ١٨ ديسمبر ٢٠٢٦.', verified: true },
  { id: 'fa5', kind: 'source', title: 'مقابلة المؤسس', detail: 'تسجيل ٣٨ دقيقة · نوفمبر ٢٠٢٦ · استُخرجت منه ٧ حقائق.', verified: true },
  { id: 'fa6', kind: 'source', title: 'تحليل ٤٢ منشورًا سابقًا', detail: 'CSV · استُخرجت منه أنماط النبرة والمواضيع.', verified: true },
  { id: 'fa7', kind: 'constraint', title: 'الأسعار', detail: 'لا تُذكر في المحتوى التحريري؛ تُحدّث شهريًا في المتجر فقط.', verified: true },
  { id: 'fa8', kind: 'constraint', title: 'المحتوى الموجّه لمصر', detail: 'لا تُستخدم مفردات خليجية (دلة، هيل، جلسة) في النص الرئيسي.', verified: false },
  { id: 'fa9', kind: 'constraint', title: 'الادعاءات الصحية', detail: 'لا ادعاء بفوائد صحية أو طبية لأي محصول.', verified: true },
]

const writingProfileSeeds: Omit<WritingProfile, 'style'>[] = [
  {
    id: 'p-msa',
    name: 'فصحى بسيطة',
    marketId: 'all',
    language: 'ar',
    dialect: 'sa',
    formality: 'fusha',
    tone: 'رصين وواضح',
    audienceId: 'seg-1',
    status: 'approved',
    updatedAt: '١٨ ديسمبر ٢٠٢٦',
    owner: 'سارة العتيبي',
    examples: [
      { id: 'e1', text: 'نحمّص هذا المحصول أسبوعيًا على دفعات صغيرة. ستجد في الكوب تمرًا في البداية، ثم عسلًا في النهاية.', note: 'منشور إطلاق محصول نوفمبر' },
      { id: 'e2', text: 'اسأل نفسك: متى آخر مرة شربت قهوة عرفت اسمها؟', note: 'منشور إنستغرام · ٣ ديسمبر' },
    ],
    rules: toneRules.slice(0, 5),
    banned: ['الأفضل في العالم', 'عزيزي العميل', 'روعة', 'مذهل', 'لا يفوتك'],
  },
  {
    id: 'p-gulf',
    name: 'خليجي عامي',
    marketId: 'sa',
    language: 'ar',
    dialect: 'sa',
    formality: 'medium',
    tone: 'ودود وقريب',
    audienceId: 'seg-1',
    status: 'approved',
    updatedAt: '١٥ ديسمبر ٢٠٢٦',
    owner: 'نورة القحطاني',
    examples: [
      { id: 'e3', text: 'قهوتنا تتحمّص كل أسبوع، والدلة تفرق معك من أول فنجان.', note: 'منشور سعودي · ٩ ديسمبر' },
    ],
    rules: [toneRules[0], toneRules[2], toneRules[3], toneRules[5]],
    banned: ['عزيزي العميل', 'الأفضل في العالم', 'كوب', 'ساقعة'],
  },
  {
    id: 'p-eg',
    name: 'مصري عامي',
    marketId: 'eg',
    language: 'ar',
    dialect: 'eg',
    formality: 'local',
    tone: 'خفيف وقريب',
    audienceId: 'seg-1',
    status: 'draft',
    updatedAt: '١٩ ديسمبر ٢٠٢٦',
    owner: 'أحمد فتحي',
    examples: [
      { id: 'e4', text: 'البن عندنا بيتحمّص كل أسبوع، عشان الفنجان يطلع على مزاجك.', note: 'مسودة منشور · ١٩ ديسمبر' },
    ],
    rules: [toneRules[1], toneRules[2], toneRules[4], toneRules[5]],
    banned: ['دلة', 'هيل', 'جلسة', 'عزيزي العميل'],
  },
]

// The executable part of each approach. Different values must produce visibly
// different bodies for the same brand, type and objective.
const profileStyles: Record<string, ProfileStyle> = {
  'p-msa': { opener: 'statement', sentence: 'medium', formality: 'literary', address: 'plural', closer: 'question', order: 'audience-first', depth: 'full' },
  'p-gulf': { opener: 'question', sentence: 'short', formality: 'plain', address: 'singular', closer: 'invitation', order: 'proof-first', depth: 'tight' },
  'p-eg': { opener: 'scene', sentence: 'short', formality: 'plain', address: 'plural', closer: 'question', order: 'claim-first', depth: 'tight' },
}

export const writingProfiles: WritingProfile[] = writingProfileSeeds.map(profile => ({
  ...profile,
  style: profileStyles[profile.id] ?? DEFAULT_STYLE,
}))

const marketSeeds: Omit<Market, 'phrases' | 'avoid'>[] = [
  {
    id: 'sa',
    name: 'السعودية',
    code: 'ar-SA',
    language: 'ar',
    dialect: 'sa',
    coverage: 92,
    status: 'complete',
    glossary: [
      { id: 'g1', term: 'إبريق', local: 'دلة', note: 'الكلمة المعتمدة في كل محتوى سعودي.' },
      { id: 'g2', term: 'كوب', local: 'فنجان', note: 'يُستخدم «كوب» فقط عند الحديث عن أكواب التقطير.' },
      { id: 'g3', term: 'باردة', local: 'ساقعة', note: 'في المحتوى الصيفي فقط.' },
    ],
  },
  {
    id: 'ae',
    name: 'الإمارات',
    code: 'ar-AE',
    language: 'ar',
    dialect: 'ae',
    coverage: 78,
    status: 'partial',
    glossary: [
      { id: 'g4', term: 'إبريق', local: 'دلة', note: 'نفس الاستخدام السعودي.' },
      { id: 'g5', term: 'توصيل', local: 'توصيل نفس اليوم', note: 'يُذكر في دبي وأبوظبي فقط.' },
    ],
  },
  {
    id: 'eg',
    name: 'مصر',
    code: 'ar-EG',
    language: 'ar',
    dialect: 'eg',
    coverage: 64,
    status: 'partial',
    glossary: [
      { id: 'g6', term: 'قهوة', local: 'بُن', note: 'في السياق اليومي: «البن عندنا».' },
      { id: 'g7', term: 'إبريق', local: 'كنكة', note: 'للمحتوى التركي فقط، لا يُستخدم للتحميص.' },
      { id: 'g8', term: 'باردة', local: 'ساقعة', note: 'مقبولة في المحتوى الصيفي.' },
    ],
  },
  {
    id: 'jo',
    name: 'الأردن',
    code: 'ar-JO',
    language: 'ar',
    dialect: 'jo',
    coverage: 41,
    status: 'missing',
    glossary: [{ id: 'g9', term: 'توصيل', local: 'توصيل', note: 'بانتظار مراجعة الشريك المحلي.' }],
  },
]

// Approved phrase pairs and forbidden vocabulary per market. Egypt is the only
// market with authored pairs so far; the rest carry none, which the piece
// reports instead of pretending the text was localised.
const marketExtras: Record<string, Pick<Market, 'phrases' | 'avoid'>> = {
  sa: { phrases: [], avoid: [] },
  ae: { phrases: [], avoid: [] },
  eg: {
    phrases: [
      { from: 'قهوة مختصة عربية تُحمّص على دفعات صغيرة، وتُباع بقصة محصولها لا بخصمها', to: 'بن مختص عربي يُحمّص على دفعات صغيرة، ويُباع بقصة محصوله لا بخصمه' },
      { from: 'قهوة مختصة عربية تُحمّص على دفعات صغيرة', to: 'بن مختص عربي يُحمّص على دفعات صغيرة' },
      { from: 'قهوة مختصة عربية', to: 'بن مختص عربي' },
      { from: 'القهوة المختصة', to: 'البن المختص' },
    ],
    avoid: ['دلة', 'هيل', 'جلسة'],
  },
  jo: { phrases: [], avoid: [] },
}

export const markets: Market[] = marketSeeds.map(market => ({
  ...market,
  phrases: marketExtras[market.id]?.phrases ?? [],
  avoid: marketExtras[market.id]?.avoid ?? [],
}))

export const dnaVersions: DnaVersion[] = [
  {
    id: 'v1.4',
    label: 'V1.4',
    createdAt: '١٨ ديسمبر ٢٠٢٦ · ٢:٤٠ م',
    author: 'سارة العتيبي',
    reason: 'تحديث نبرة التواصل وإضافة سوق مصر.',
    status: 'active',
    contentCount: 42,
    changes: [
      { field: 'نبرة التواصل', before: 'فصحى رسمية في كل القنوات.', after: 'فصحى مبسطة في المكتوب، ولهجة السوق في المحادثات.' },
      { field: 'الأسواق', before: 'السعودية، الإمارات.', after: 'السعودية، الإمارات، مصر.' },
      { field: 'القيود', before: 'لا توجد قيود إقليمية.', after: 'منع المفردات الخليجية في المحتوى الموجّه لمصر.' },
    ],
  },
  {
    id: 'v1.3',
    label: 'V1.3',
    createdAt: '٢ نوفمبر ٢٠٢٦ · ١١:١٠ ص',
    author: 'نورة القحطاني',
    reason: 'إضافة شريحة «الباحثون عن هدية» واعتماد التموضع.',
    status: 'archived',
    contentCount: 27,
    changes: [
      { field: 'التموضع', before: 'قهوة مختصة تُحمّص أسبوعيًا.', after: 'قهوة مختصة عربية تُباع بقصة محصولها لا بخصمها.' },
      { field: 'الجمهور', before: 'شريحتان.', after: 'ثلاث شرائح، بإضافة الباحثين عن هدية.' },
    ],
  },
  {
    id: 'v1.2',
    label: 'V1.2',
    createdAt: '١٤ سبتمبر ٢٠٢٦ · ٩:٢٥ ص',
    author: 'سارة العتيبي',
    reason: 'تعديل الوعد وإضافة المصادر.',
    status: 'archived',
    contentCount: 18,
    changes: [{ field: 'الوعد', before: 'قهوة طازجة كل أسبوع.', after: 'كل كيس يحمل اسم المزرعة والموسم ودرجة التحميص.' }],
  },
  {
    id: 'v1.1',
    label: 'V1.1',
    createdAt: '٣ أغسطس ٢٠٢٦ · ٤:٥٥ م',
    author: 'أحمد فتحي',
    reason: 'مراجعة ما لا نقوله بعد ملاحظات الفريق.',
    status: 'archived',
    contentCount: 9,
    changes: [{ field: 'ما لا نقوله', before: 'تجنّب المبالغة.', after: 'منع «الأفضل في العالم» والأرقام بلا مصدر و«عزيزي العميل».' }],
  },
  {
    id: 'v1.0',
    label: 'V1.0',
    createdAt: '٢١ يوليو ٢٠٢٦ · ١٢:٠٠ م',
    author: 'سارة العتيبي',
    reason: 'الإصدار الأول بعد جلسة الاكتشاف.',
    status: 'archived',
    contentCount: 0,
    changes: [
      { field: 'الرؤية', before: '—', after: 'أن يصبح لكل بيت عربي فنجان يعرف صاحبه باسمه.' },
      { field: 'الرسالة', before: '—', after: 'نحمّص القهوة على دفعات صغيرة، ونحكي قصة كل محصول بلغة أهله.' },
    ],
  },
]

export const auditLog: AuditEntry[] = [
  { id: 'a1', at: '١٩ ديسمبر ٢٠٢٦ · ٥:١٢ م', actor: 'أحمد فتحي', action: 'أنشأ مسودة نمط كتابة', target: 'أثر مصر — لهجة مصرية' },
  { id: 'a2', at: '١٨ ديسمبر ٢٠٢٦ · ٢:٤٠ م', actor: 'سارة العتيبي', action: 'اعتمد إصدارًا جديدًا من الـDNA', target: 'V1.4', versionId: 'v1.4' },
  { id: 'a3', at: '١٨ ديسمبر ٢٠٢٦ · ٢:١٨ م', actor: 'سارة العتيبي', action: 'عدّل نبرة التواصل', target: 'تبويب النبرة', versionId: 'v1.4' },
  { id: 'a4', at: '١٧ ديسمبر ٢٠٢٦ · ١٠:٠٥ ص', actor: 'نورة القحطاني', action: 'أضاف معجم مصطلحات', target: 'السعودية · ٣ مصطلحات' },
  { id: 'a5', at: '١٥ ديسمبر ٢٠٢٦ · ٣:٣٠ م', actor: 'نورة القحطاني', action: 'اعتمد نمط كتابة', target: 'أثر الخليج — لهجة خليجية' },
  { id: 'a6', at: '٢ نوفمبر ٢٠٢٦ · ١١:١٠ ص', actor: 'نورة القحطاني', action: 'اعتمد إصدارًا جديدًا من الـDNA', target: 'V1.3', versionId: 'v1.3' },
  { id: 'a7', at: '٣٠ أكتوبر ٢٠٢٦ · ٩:٤٠ ص', actor: 'سارة العتيبي', action: 'رفعت مستندًا', target: 'دليل الهوية V1.3.pdf' },
  { id: 'a8', at: '٢١ يوليو ٢٠٢٦ · ١٢:٠٠ م', actor: 'سارة العتيبي', action: 'أنشأ ملف العلامة', target: 'V1.0', versionId: 'v1.0' },
]

export const discoveryQuestions: DiscoveryQuestion[] = [
  { id: 'q1', prompt: 'لماذا بدأت العلامة؟', hint: 'نريد الجملة التي تقولها للمزارع، لا للمستثمر.', answer: 'بدأنا لأن القهوة العربية تُباع بلا اسم مزرعتها. أردنا أن يعرف الشارب من زرع ما يشربه.', state: 'answered' },
  { id: 'q2', prompt: 'ما الذي يجب أن يشعر به العميل بعد أول فنجان؟', answer: 'أنه عرف شيئًا جديدًا، وأنه يستطيع أن يحكيه لصديق.', state: 'answered' },
  { id: 'q3', prompt: 'ما الجملة التي لا تقولها العلامة أبدًا؟', answer: '«الأفضل في العالم». لا نستخدم المبالغة، ولا الأرقام بلا مصدر.', state: 'answered' },
  { id: 'q4', prompt: 'من هو المنافس الذي تحترمه؟ ولماذا؟', answer: 'المحمصات الصغيرة التي تكتب اسم المزرعة. نحترم وضوحها لا حجمها.', state: 'answered' },
  {
    id: 'q5',
    prompt: 'هل تختلف النبرة بين السوق السعودي والمصري؟',
    options: ['نعم، تختلف في المفردات فقط', 'نعم، تختلف في المفردات والنبرة', 'لا، نبرة واحدة في كل الأسواق'],
    answer: 'نعم، تختلف في المفردات فقط',
    state: 'answered',
  },
  { id: 'q6', prompt: 'ما الحد الذي لا تتجاوزه العلامة في الادعاءات؟', hint: 'صحي؟ سعري؟ منافسة؟', state: 'open' },
  { id: 'q7', prompt: 'لو رفض العميل السعر، ما البديل الذي تقدمه؟', state: 'open', followUpOf: 'q5' },
]

export const discoveryDocs: DiscoveryDoc[] = [
  { id: 'd1', name: 'دليل الهوية V1.4.pdf', type: 'PDF', size: '٢.٤ ميجابايت', status: 'extracted', fields: 11 },
  { id: 'd2', name: 'تحليل ٤٢ منشورًا سابقًا.csv', type: 'CSV', size: '٣١٢ كيلوبايت', status: 'extracted', fields: 6 },
  { id: 'd3', name: 'مقابلة المؤسس.docx', type: 'DOCX', size: '٨٩ كيلوبايت', status: 'extracted', fields: 7 },
]

export const extractedFields: ExtractedField[] = [
  { id: 'x1', label: 'الرؤية', value: 'أن يصبح لكل بيت عربي فنجان يعرف صاحبه باسمه.', confidence: 91, source: 'دليل الهوية V1.4.pdf', accepted: true },
  { id: 'x2', label: 'الرسالة', value: 'نحمّص القهوة على دفعات صغيرة، ونحكي قصة كل محصول بلغة أهله.', confidence: 88, source: 'دليل الهوية V1.4.pdf', accepted: true },
  { id: 'x3', label: 'التموضع', value: 'قهوة مختصة عربية تُباع بقصة محصولها لا بخصمها.', confidence: 84, source: 'تحليل ٤٢ منشورًا سابقًا.csv', accepted: true },
  { id: 'x4', label: 'نبرة التواصل', value: 'فصحى مبسطة، وجُمل قصيرة، بلا مبالغة.', confidence: 76, source: 'تحليل ٤٢ منشورًا سابقًا.csv', accepted: false },
  { id: 'x5', label: 'حقيقة قابلة للاستخدام', value: 'الدفعة لا تزيد عن ١٢ كجم، وتحميص أسبوعي.', confidence: 93, source: 'مقابلة المؤسس.docx', accepted: true },
  { id: 'x6', label: 'قيد إقليمي', value: 'منع المفردات الخليجية في المحتوى الموجّه لمصر.', confidence: 62, source: 'مقابلة المؤسس.docx', accepted: false },
]

export const arabicDigits = (value: number | string) =>
  String(value).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)])
