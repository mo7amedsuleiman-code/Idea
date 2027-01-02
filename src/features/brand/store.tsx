// The workspace store. One provider holds the brand entities and every content
// piece, and persists both to localStorage through ./content/persist.
//
// The seeded brand is the first-run state only: once something is stored, the
// stored values win and the seed only fills gaps (new fields, new markets).
// A backend can later replace this file with API calls and the screens keep
// their shapes.

import { t as tr, tf } from '../../i18n'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  auditLog as seedAudit,
  audienceSegments,
  brand,
  discoveryDocs as seedDocs,
  discoveryQuestions as seedQuestions,
  dnaFields as seedFields,
  dnaVersions as seedVersions,
  versionOrdinal,
  extractedFields as seedExtracts,
  markets as seedMarkets,
  withSeedGlossary,
  writingProfiles as seedProfiles,
  EGYPT_PROFILE,
  SAUDI_PROFILE,
  EXTRACT_FIELDS,
  type AuditEntry,
  type DiscoveryDoc,
  type DiscoveryQuestion,
  type DnaField,
  type DnaTabId,
  type DnaVersion,
  type ExtractedField,
  type GlossaryTerm,
  type Market,
  type SegmentIdea,
  type WritingProfile, arabicDigits, extractMax, fieldMax, profileTitle, speechOf, DEFAULT_FIELD_MAX,
  DEFAULT_STYLE, dialectName, marketDialectCode } from '../../data/brand'
import { CHANNELS, CONTENT_TYPES, OBJECTIVES, isApproved, isEditable, type ContentPiece, type ContentType, executionLabel } from '../../data/content'
import { examplesForRequest, runJourney } from '../content/shelves'
import { foreignLineSnippet, foreignProseLines } from '../content/language'
import { readDocument } from './extract'
import { extractFields } from '../../lib/api'
import { deriveMarketId, loadStore, saveStore, setCacheOwner, writeActivePlan, type StoredShape } from '../content/persist'
import { useSession } from '../../lib/session'
import { useWorkspaceSync, type SyncInfo } from '../../lib/sync'
import { ALL_PLANS, DEFAULT_PLAN_ID, executionLeft, planById, usageOf, type AppPlan, type ExecutionKind, type ExecutionLeft, type PlanUsage } from '../plan'
import { EMPTY_PROFILE, UNNAMED_BRAND, announceProfile, type BrandLinks, type BrandProfile } from './profile'

// بذور الأنماط: النمط المصري لمساحة جديدة أو مساحة سوقها مصر (زي الأول)،
// والنمط السعودي لأي مساحة مالهاش نمط باللهجة السعودية — عشان طلب سعودي ما
// يركبش على نمط مصري ويسرّب كلماته. بتتنادى على النسخة الجاية من السيرفر كمان،
// مش على الحالة الأولية بس، وإلا مساحة قديمة ما كانتش هتشوف النمط الجديد.
const withSeededProfiles = (list: WritingProfile[], marketId: string): WritingProfile[] => {
  let next = list
  if (!marketId || marketId === 'eg') {
    const hasEgypt = next.some(p => p.status === 'approved' && p.dialect === 'eg')
    if (!hasEgypt && !next.some(p => p.id === EGYPT_PROFILE.id)) next = [...next, EGYPT_PROFILE]
  }
  const hasSaudi = next.some(p => p.id === SAUDI_PROFILE.id) || next.some(p => speechOf(p).dialect === 'sa')
  if (!hasSaudi) next = [...next, SAUDI_PROFILE]
  return next
}

type FieldValues = Record<string, string>

const valuesOf = (fields: DnaField[]): FieldValues =>
  Object.fromEntries(fields.map(f => [f.id, f.value]))

// الاقتراح بيدخل من نفس رد الاستخراج: حقل الجمهور بمفتاحه أو بمسمّاه.
const isAudienceRow = (row: { key?: string; label?: string }) => {
  const key = String(row.key ?? '').toLowerCase()
  const label = String(row.label ?? '')
  return key === 'audience' || key === 'segments' || /جمهور|شرائح|شريحة/.test(label)
}

// مطابقة أسماء الشرائح: تشكيل وهمزات و«ال» التعريف ما بيفرقوش.
const foldArabic = (value: string) => String(value || '')
  .replace(/[\u064B-\u0652\u0640]/g, '')
  .replace(/[أإآ]/g, 'ا')
  .replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase()

// رد المحرك بيوصف الجمهور في فقرة أو قايمة. التقسيم هنا حتمي (مش مكالمة
// تانية): أسطر، نقاط، فواصل منقوطة، أو جمل. الاسم والوصف قابلين للتعديل في
// الشاشة قبل الإضافة، فالتقسيم مش لازم يكون مثالي.
const splitSegments = (value: string): { name: string; detail: string }[] => {
  const raw = String(value || '').replace(/\r/g, '').trim()
  if (!raw) return []
  let parts = raw.split(/\n+|•|·|؛|\u061B/).map(part => part.trim()).filter(Boolean)
  if (parts.length < 2) {
    parts = raw.split(/(?<=[.!؟])\s+/).map(part => part.trim()).filter(Boolean)
  }
  return parts.slice(0, 3).map(part => {
    const clean = part.replace(/^[\s•·\-–—٠-٩0-9.)]+/, '').trim()
    const split = clean.match(/^(.{3,40}?)\s*[:—–]\s*(.+)$/)
    if (split) return { name: split[1].trim().slice(0, 60), detail: split[2].trim() }
    const words = clean.split(/\s+/)
    const name = words.length > 6 ? words.slice(0, 5).join(' ') : clean
    return { name: name.slice(0, 60), detail: clean }
  }).filter(part => part.name && part.detail)
}

// «القطاع» حقل حقيقي في الهوية، مش سطر جوّه الوصف: هو اللي بيروح للمحرك domain
// وبيفلتر معجم السوق. بيضاف مرة واحدة لأي مساحة فيها حقول، ومساحة فاضية تمامًا
// بتفضل فاضية زي ما هي.
const SECTOR_FIELD: DnaField = { id: 'f-sector', tab: 'identity', label: 'القطاع', value: '', status: 'draft' }
const withSector = (fields: DnaField[]): DnaField[] => {
  if (!fields.length || fields.some(field => field.id === 'f-sector')) return fields
  // مكانه بعد الاسم: القطاع أول حاجة بتتعرف عن العلامة، ومكانه مش آخر الشاشة.
  const after = fields.findIndex(field => field.id === 'f-name')
  const next = [...fields]
  next.splice(after < 0 ? fields.length : after + 1, 0, { ...SECTOR_FIELD })
  return next
}

// اسم النسخة بالكلام بدل رقم: النسخة الأولى، الثانية… الترتيب من الأقدم.
// النسخ المحفوظة قبل التغيير ده لسه شايلة أسماء V1.x، وبتتعرض بالاسم الجديد
// من ترتيبها في القائمة (versionName تحت)، فمفيش V في أي شاشة.
const nextLabel = (versions: DnaVersion[]) => `النسخة ${versionOrdinal(versions.length)}`

// وقت المحاولة، بالساعة والدقيقة: بيبان تحت سبب الفشل عشان الضغط على «جرّب تاني»
// يبان إنه عمل حاجة حتى لو رجع نفس الخطأ.
const clockStamp = () =>
  new Intl.DateTimeFormat('ar-EG-u-nu-arab', { hour: 'numeric', minute: '2-digit' }).format(new Date())

const nowStamp = () =>
  new Intl.DateTimeFormat('ar-EG-u-nu-arab', {
    day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(new Date())

const marketStatus = (coverage: number): Market['status'] =>
  coverage >= 85 ? 'complete' : coverage >= 60 ? 'partial' : 'missing'

/** محتوى اتعمل بره المنصة: الحقول اللي شاشة المكتبة بتسألها. */
export interface ManualPieceInput {
  title: string
  /** سوق القطعة. فاضي = سوق المساحة (مش أول سوق في القايمة). */
  marketId?: string
  /** شكل النص: ريل، كاروسيل… فاضي = النوع مالوش شكل متعدد. */
  formatId?: string
  body?: string
  channels: string[]
  typeId: string
  designerBrief?: string
  status: import('../../data/content').PieceStatus
  /** اتضاف وهو معتمد: بيتحفظ «منشور» بتاريخ اعتماد، زي الاعتماد من جوه التطبيق. */
  approved?: boolean
}

/** سكريبت ريل جاي من التفريغ: بيتحوّل قطعة مسودة زي ما هو، من غير أي نداء
 *  للمحرك. الاستوديو بيفتح عليه، وصاحبه يراجع ويعتمد — الاعتماد هو اللي
 *  بيحطه في المكتبة. */
export interface CarryReelInput {
  title: string
  /** السكريبت كامل: الجدول والـCaption والهاشتاجات، من غير أي قص. */
  body: string
  typeId: string
  formatId: string
  objectiveId?: string
  channelId?: string
  /** الطول المستهدف بالثواني: بيتعرض جنب المدة المحسوبة. */
  targetSeconds?: number
  /** عنوان التفريغ اللي السكريبت اتولد منه، للسجل على القطعة. */
  sourceTitle?: string
}

export interface NewPieceInput {
  typeId: string
  /** شكل النص جوه النوع (ريل، كاروسيل…). فاضي = النوع مالوش أشكال. */
  formatId?: string
  objectiveId: string
  channelId: string
  profileId: string
  marketId: string
  /** Kept for older stored forms. The segment is not part of the request for
   *  now: the studio does not ask for it, and nothing is sent when it is empty. */
  audienceName?: string
  brief: string
  /** طول الريل المطلوب (ثواني) لما الطلب جاي من شاشة التفريغ. حقل مستقل،
   *  والمعاينة والتوليد لازم يبعتوه بنفس القيمة عشان ما يختلفوش. */
  targetSeconds?: number
  /** «تعليمات أخرى»: نص حر اختياري من الشخص، بيتحفظ مع القطعة وبيتبعت كطلب
   *  جوه غلاف البيانات — مش تعليمات نظام. */
  notes?: string
  /** A framework the person picked by name, or null to let the code choose. */
  frameworkId?: string | null
  /** الأمثلة المرجعية باختياره هو: معرّفات منشورات معتمدة بترتيبه. مش موجود =
   *  الاختيار التلقائي (الأقرب للطلب). [] = طلب بلا أمثلة. */
  exampleIds?: string[]
  /** طبقات مقفولة بشرايط «ما يُرسل للمحرك». فاضية = كل حاجة شغالة. */
  omit?: string[]
  /** تعديلات على قيم الطبقات للطلب ده وحده. */
  overrides?: { identity?: string; tone?: string; audience?: string; restrictions?: string; facts?: string }
  /** وضع التظبيط: نص جاهز بيتعاد كتابته بصوت العلامة بدل التأليف من بريف. */
  mode?: 'brief' | 'retouch'
  draft?: string
}

interface BrandStore {
  brandName: string
  /** The plan this workspace works under, from the pricing catalogue. */
  plan: AppPlan
  /** هل في باقة مفعّلة على الحساب فعلًا (الأدمن فعّلها على السيرفر)؟ لو لأ،
   *  الشاشات بتقول الحقيقة بدل ما تعرض باقة البداية كأنها باقته. */
  planAssigned: boolean
  /** Whether this person works in marketing. Off by default, and the only
   *  thing that decides whether framework names reach the screen. */
  marketingExpert: boolean
  setMarketingExpert: (value: boolean) => void
  /** What this month has used of that plan, counted from the pieces themselves. */
  usage: PlanUsage
  /** طلبات التنفيذ: اللي الباقة بتسمح بيه، والمستخدم منه هذا الشهر. */
  executionLeft: (kind: ExecutionKind) => ExecutionLeft
  /** The brand's logo and account links. */
  profile: BrandProfile
  /** سوق المساحة: السوق اللي الاستوديو بيفتح عليه ونمط الكتابة الافتراضي بيتبعه. */
  workspaceMarketId: string
  setWorkspaceMarket: (id: string) => void
  setLogo: (logo: string | undefined) => void
  /** صور العلامة المرجعية (منتجات/ناس/أماكن) بوصفها. */
  saveReferences: (list: import('./profile').BrandReference[]) => void
  saveProfileDetails: (details: { name: string; about: string; links: BrandLinks; kind?: import('./profile').BrandKind; languages?: import('./profile').BrandLanguage[]; imageStyle?: string }) => void
  setPlan: (id: string) => void
  fields: DnaField[]
  versions: DnaVersion[]
  audit: AuditEntry[]
  profiles: WritingProfile[]
  markets: Market[]
  questions: DiscoveryQuestion[]
  docs: DiscoveryDoc[]
  extracts: ExtractedField[]
  pieces: ContentPiece[]
  notice: string
  completion: number
  activeVersion: DnaVersion
  pendingFields: DnaField[]
  setField: (id: string, value: string) => void
  /** تعديل حقل معتمد: القيمة بتتحدث، والأثر (مين وامتى) بيفضل معاه. */
  editField: (id: string, value: string, label?: string) => void
  /** سطر جديد في الهوية: شريحة جمهور أو حقيقة/قيد. */
  addEntry: (tab: 'audience' | 'facts', label: string, value: string) => void
  removeEntry: (id: string) => void
  /** اقتراحات شرائح من المحرك لسه ما دخلتش الهوية. */
  segmentIdeas: SegmentIdea[]
  /** مكالمة اقتراح شغالة دلوقتي: الزرار بيتقفل لحد ما ترد. */
  suggesting: boolean
  /** اقتراح شرائح الجمهور من الهوية اللي موجودة. ضغطة = مكالمة واحدة. */
  suggestSegments: () => Promise<void>
  /** تعديل اقتراح قبل ما يتضاف. */
  editIdea: (id: string, patch: { name?: string; detail?: string }) => void
  /** الاقتراح بقى سطر في الهوية. */
  acceptIdea: (id: string) => void
  /** الاقتراح اتشال من غير ما يدخل الهوية. */
  dropIdea: (id: string) => void
  saveDraft: () => void
  approve: (reason: string) => DnaVersion
  revertTo: (versionId: string) => void
  saveProfile: (profile: WritingProfile) => void
  approveProfile: (id: string) => void
  /** حذف نمط كتابة: بيختفي من التوليد ومن أي اختيار قديم. */
  deleteProfile: (id: string) => void
  updateMarket: (id: string, patch: Partial<Market>) => void
  addTerm: (marketId: string, term: Omit<GlossaryTerm, 'id'>) => void
  addTerms: (marketId: string, terms: Omit<GlossaryTerm, 'id'>[]) => void
  removeTerm: (marketId: string, termId: string) => void
  answerQuestion: (id: string, answer: string) => void
  addDoc: (file: File) => Promise<void>
  retryDoc: (id: string) => Promise<void>
  /** الملف الأصلي لسه في الصفحة: «جرّب تاني» ينفع. بعد إعادة تحميل الصفحة ما ينفعش. */
  canRetry: (id: string) => boolean
  removeDoc: (id: string) => void
  toggleExtract: (id: string) => void
  /** تعديل قيمة حقل مستخرج في مكانه، من غير الرجوع للمستند. */
  editExtract: (id: string, value: string) => void
  acceptAllExtracts: () => void
  approveDiscovery: (reason: string) => DnaVersion | null
  /** اسم النسخة بالكلام: «النسخة الثالثة» — بالترتيب، مش بالرقم المحفوظ. */
  versionName: (versionId?: string | null) => string
  /** ترتيب النسخة لوحده: «الثالثة». */
  versionOrdinalOf: (versionId?: string | null) => string
  /** اسم النسخة من الاسم المحفوظ (المنشورات بتشيل الاسم وقت ما اتكتبت). */
  versionNameByLabel: (label: string) => string
  notify: (message: string) => void
  saveNow: (label?: string) => void
  createPiece: (input: NewPieceInput) => Promise<{ piece: ContentPiece | null; warnings: string[]; quota?: boolean; failure?: string; capped?: boolean }>
  /** سكريبت الريل من التفريغ: قطعة مسودة بالنص كله، بلا توليد ولا إعادة كتابة. */
  carryReel: (input: CarryReelInput) => ContentPiece | null
  /** تبديل البراند: بيفضّي أي حفظ معلّق الأول، وبعدها يحوّل الكاش والجلسة. */
  switchBrand: (id: string) => Promise<void>
  /** براند جديد للحساب نفسه: مساحة عمل جديدة بمستند فاضي. */
  createBrand: (name: string) => Promise<{ id: string } | { error: string }>
  /** الأمثلة المرجعية لمسودة مفتوحة: بترتيبها، أو null للرجوع للتلقائي. */
  setPieceExamples: (id: string, ids: string[] | null) => void
  /** شرايط «ما يُرسل للمحرك» للطلب: بتتحفظ مع المسودة زي الأمثلة. */
  setPieceOmit: (id: string, omit: string[]) => void
  /** تعديل قيمة طبقة لهذا الطلب وحده (مش على الهوية). */
  setPieceOverride: (id: string, key: string, value: string | null) => void
  /** معاينة اللي هيتبعت للمحرك من غير مكالمة ولا كتابة. */
  previewPrompt: (input: NewPieceInput) => Promise<{ preview?: import('../content/shelves').PromptPreview; warnings: string[] }>
  addManualPiece: (input: ManualPieceInput) => ContentPiece | null
  deletePiece: (id: string) => void
  regeneratePiece: (id: string, frameworkId?: string | null) => Promise<{ piece: ContentPiece | null; warnings: string[]; quota?: boolean; failure?: string; capped?: boolean }>
  /** أشكال مولّدة من تفريغ بعينه (كاروسيل/بوستات/مقال). */
  derivedFor: (transcriptId: string) => Record<string, unknown>
  /** كل الأشكال المولّدة، مفتاحها معرّف التفريغ: شاشة الترحيب بتعدّ منها الأفكار اللي لسه ما اتكتبتش. */
  derivedAll: Record<string, Record<string, unknown>>
  saveDerived: (transcriptId: string, shape: string, value: Record<string, unknown>) => void
  dropDerived: (transcriptId: string) => void
  /** كتابة شكل واحد من نص جاهز (شاشة التفريغ): نفس مسار الكتابة، من غير ما تتسجّل قطعة. */
  writeRequest: (input: { typeId: string; formatId: string; brief: string; dialect?: string; ask?: string; source?: string; targetSeconds?: number }) => Promise<import('../content/shelves').Journey | null>
  updatePiece: (id: string, patch: { title?: string; body?: string; cta?: string }) => void
  submitPiece: (id: string) => void
  requestExecution: (id: string, type: import('../../data/content').ExecutionType, note?: string) => void
  setExecutionState: (id: string, state: import('../../data/content').ExecutionState) => void
  attachDeliverable: (id: string, file: File) => Promise<void>
  approvePiece: (id: string) => void
  returnPiece: (id: string, note: string) => void
  schedulePiece: (id: string, day: string | null) => void
  editRow: (id: string, patch: {
    title?: string; body?: string; channels?: string[]; typeId?: string; typeLabel?: string
    marketId?: string; marketName?: string; formatId?: string; formatLabel?: string
    status?: import('../../data/content').PieceStatus; designerBrief?: string; scheduledAt?: string | null
    scheduledTime?: string | null
    imageId?: string | null
    imageIds?: string[]
  }) => void
  pieceById: (id: string) => ContentPiece | undefined
  // The server copy of this workspace: its state, and the decisions the person
  // can still make about it.
  sync: SyncInfo
  syncRetry: () => void
  syncAcceptImport: () => void
  syncDeclineImport: () => void
  syncTakeServer: () => void
  syncKeepMine: () => void
}

// الاستبيان اتغيّر بعد ما ناس ردّت عليه: بنقرا نسخة البذرة الجديدة، وبنحافظ على
// إجابة قديمة بس لو سؤالها ما اتغيرش وخياراته لسه فيها. إجابة على سؤال اتغير
// ما بتنفعش تتساب، لأنها هتفضل معلّقة على سؤال مش موجود.
const mergeQuestions = (stored: DiscoveryQuestion[]): DiscoveryQuestion[] =>
  seedQuestions.map(seed => {
    const old = stored.find(q => q.id === seed.id)
    if (!old) return seed
    const sameOptions = (old.options ?? []).join('|') === (seed.options ?? []).join('|')
    const answerStillValid = !seed.options || seed.options.includes(old.answer ?? '')
    const keep = old.state === 'answered' && sameOptions && answerStillValid && !!old.answer
    return keep ? { ...seed, state: 'answered' as const, answer: old.answer } : seed
  })

const Ctx = createContext<BrandStore | null>(null)

export function BrandDataProvider({ children }: { children: ReactNode }) {
  const session = useSession()
  const workspaceId = session.activeWorkspace?.id ?? null
  // الكاش بيتقرا تحت مفتاح البراند المفتوح، فالتبديل بيجيب مستنده هو.
  const persisted = useMemo(() => { setCacheOwner(workspaceId); return loadStore() }, [workspaceId])

  const [fields, setFields] = useState<DnaField[]>(persisted?.fields ?? seedFields)
  const [baseline, setBaseline] = useState<FieldValues>(persisted?.baseline ?? valuesOf(seedFields))
  const [versions, setVersions] = useState<DnaVersion[]>(persisted?.versions ?? seedVersions)
  const [audit, setAudit] = useState<AuditEntry[]>(persisted?.audit ?? seedAudit)
  // مساحة عمل قديمة اتعملت قبل نمط مصر: بنضيف النمط المصري من غير ما نلمس
  // أنماطها. لو عندها نمط مصري معتمد أصلاً، ما بنضيفش حاجة.
  const [profiles, setProfiles] = useState<WritingProfile[]>(() => {
    const base = persisted?.profiles ?? seedProfiles
    const marketId = persisted?.marketId ?? (persisted ? deriveMarketId(persisted) : '')
    return withSeededProfiles(base, marketId)
  })
  const [markets, setMarkets] = useState<Market[]>(withSeedGlossary(persisted?.markets ?? seedMarkets))
  const [questions, setQuestions] = useState<DiscoveryQuestion[]>(() => mergeQuestions(persisted?.questions ?? seedQuestions))
  const [docs, setDocs] = useState<DiscoveryDoc[]>(persisted?.docs ?? seedDocs)
  const [extracts, setExtracts] = useState<ExtractedField[]>(persisted?.extracts ?? seedExtracts)
  const [segmentIdeas, setSegmentIdeas] = useState<SegmentIdea[]>(persisted?.segmentIdeas ?? [])
  const [suggesting, setSuggesting] = useState(false)
  const [pieces, setPieces] = useState<ContentPiece[]>(persisted?.pieces ?? [])
  const [planId, setPlanId] = useState<string>(persisted?.planId ?? DEFAULT_PLAN_ID)
  // الباقة المفعّلة بتيجي من السيرفر بس. اللي في المستند هو طلب، مش تفعيل.
  const [planAssigned, setPlanAssigned] = useState(false)
  // معرّف الباقة اللي السيرفر قالها، منفصل عن اللي في المستند: تحميل المستند
  // بيكتب planId، وما ينفعش يمسح تفعيل الأدمن.
  const [serverPlanId, setServerPlanId] = useState<string | null>(null)
  // استثناء حد الشهر اللي الأدمن بيحطه لمساحة بعينها (تعويض، تمديد تجربة، ديمو).
  // null = مفيش استثناء، والمساحة ماشية على حد باقتها.
  const [postLimit, setPostLimit] = useState<number | null>(null)
  const [postResetAt, setPostResetAt] = useState<string | null>(null)
  const [marketingExpert, setMarketingExpert] = useState<boolean>(persisted?.marketingExpert === true)
  // Named apart from the writing-profile locals below: `profile` inside build()
  // is a WritingProfile, and this is the brand's own face.
  const [brandProfile, setBrandProfile] = useState<BrandProfile>(persisted?.profile ?? EMPTY_PROFILE)
  // سوق المساحة: بيبدأ من اللي متخزّن، ومساحة قديمة اتحدّد لها سوقها في التحميل
  // (persist.deriveMarketId)، فمفيش مساحة بتفضل على مصر من غير ما تختار.
  const [workspaceMarketId, setWorkspaceMarketId] = useState<string>(persisted?.marketId ?? '')
  // الأشكال المولّدة من التفريغات (كاروسيل/بوستات/مقال): مفتاحها الأول رقم
  // التفريغ، وجوّاه الشكل. بتتحفظ مع مساحة العمل، فما تتولّدش تاني لما يرجع.
  const [derived, setDerived] = useState<Record<string, Record<string, unknown>>>(persisted?.derived ?? {})
  const [notice, setNotice] = useState('')

  // الحقل بيتضاف بعد أول تحميل، ولو اتحذف بيرجع: الهوية من غيره ناقصة.
  useEffect(() => {
    setFields(current => withSector(current))
    setBaseline(current => ('f-sector' in current ? current : { ...current, 'f-sector': '' }))
  }, [fields.length])

  const notify = (message: string) => {
    setNotice(message)
    window.setTimeout(() => setNotice(current => (current === message ? '' : current)), 4200)
  }

  // True for the commit that applies a copy that came from the server, so that
  // commit is not mistaken for an edit worth pushing straight back.
  const hydrating = useRef(false)
  const mounted = useRef(false)

  const applyShape = useCallback((next: StoredShape, savedAt: string | null) => {
    hydrating.current = true
    setPlanId(next.planId ?? DEFAULT_PLAN_ID)
    setMarketingExpert(next.marketingExpert === true)
    setBrandProfile(next.profile ?? EMPTY_PROFILE)
    setWorkspaceMarketId(next.marketId ?? '')
    setFields(next.fields)
    setBaseline(next.baseline)
    setVersions(next.versions)
    setAudit(next.audit)
    setProfiles(withSeededProfiles(next.profiles, next.marketId ?? ''))
    setMarkets(next.markets)
    setQuestions(next.questions)
    setDocs(next.docs)
    setExtracts(next.extracts)
    setSegmentIdeas(next.segmentIdeas ?? [])
    setPieces(next.pieces)
    // أشكال التفريغات بتيجي مع المستند: من غير السطر ده، فتح التفريغ على جهاز
    // تاني كان هيبان كأن الأشكال ما اتولدتش.
    setDerived(next.derived ?? {})
    saveStore(next, savedAt ?? undefined)
  }, [])

  const sync = useWorkspaceSync({
    signedIn: session.signedIn,
    token: session.token,
    workspaceId,
    applyShape,
    // الباقة اللي الأدمن فعّلها على السيرفر هي اللي بتشتغل في التطبيق: من غير كده
    // حساب «تنفيذ كامل» بيفضل شايف باقة المنصة القديمة.
    onPlan: (plan: string | null) => {
      const known = !!plan && ALL_PLANS.some(candidate => candidate.id === plan)
      // السيرفر قال «مفيش باقة»: دي حالة حقيقية، مش سبب نكمّل على الافتراضية.
      setPlanAssigned(known)
      setServerPlanId(known && plan ? plan : null)
      // الهيدر بيقرا الباقة من هنا، عشان ما يعرضش باقة المستند كأنها مفعّلة.
      writeActivePlan(known && plan ? plan : null)
      window.dispatchEvent(new Event('siyaq:plan'))
    },
    onLimits: (limit: number | null, resetAt: string | null) => {
      setPostLimit(typeof limit === 'number' ? limit : null)
      setPostResetAt(resetAt || null)
    },
  })
  const syncRef = useRef(sync)
  syncRef.current = sync

  // Everything worth keeping goes to storage on any change, as before. When
  // there is a session the same envelope is handed to the sync layer, which
  // uploads it once the work settles.
  useEffect(() => {
    if (hydrating.current) return
    // The first commit is the load itself: the cache on disk is already this.
    // Writing it back would restamp it, and work from before an account must
    // stay byte-for-byte as it was until the person decides what happens to it.
    if (!mounted.current) { mounted.current = true; return }
    const envelope = saveStore({ planId, marketingExpert, profile: brandProfile, marketId: workspaceMarketId, fields, baseline, versions, audit, profiles, markets, questions, docs, extracts, segmentIdeas, pieces, derived })
    syncRef.current.markDirty(envelope)
  }, [planId, marketingExpert, brandProfile, workspaceMarketId, fields, baseline, versions, audit, profiles, markets, questions, docs, extracts, segmentIdeas, pieces, derived])

  useEffect(() => { hydrating.current = false })

  // The header is outside this provider. Tell it once the profile has been
  // written to storage, which the effect above does first.
  useEffect(() => { announceProfile() }, [brandProfile])

  // الشاشات بتمنع الزيادة عن السقف (maxLength وعدّاد)، والسطر ده شبكة أمان
  // لو حقل اتكتب من مسار تاني: القيمة ما بتتخزنش أطول من اللي بيتبعت.
  // تعديل الهوية بيتحفظ فورًا: مفيش حالة «بانتظار الاعتماد» ومفيش حقل بيتحجب
  // عن التوليد. الأساس بيتحرك مع القيمة، فمفيش فرق بين المحفوظ والمعتمد.
  const setField = (id: string, value: string) => {
    const capped = value.slice(0, fieldMax(id))
    setFields(current => current.map(f => (f.id === id ? { ...f, value: capped, status: 'approved' as const } : f)))
    setBaseline(current => (current[id] === capped ? current : { ...current, [id]: capped }))
  }

  // التعديل بعد الاعتماد: القيمة الجديدة بتحل محل القديمة، والقديمة لسه محفوظة
  // في نسخ الهوية وسجل النشاط. الحقل بيفضل معتمد، ومعاه أثر بيقول مين عدّل وامتى
  // — عشان التعديل ما يمسحش تاريخ الاعتماد في السر.
  const editField = (id: string, value: string, label?: string) => {
    const field = fields.find(f => f.id === id)
    const capped = value.slice(0, fieldMax(id))
    const at = nowStamp()
    const named = (label ?? '').trim()
    setFields(current => current.map(f => (f.id === id
      ? {
          ...f,
          ...(named ? { label: named } : {}),
          value: capped,
          status: 'approved' as const,
          approvedAt: f.approvedAt ?? at,
          approvedBy: f.approvedBy ?? 'أنت',
          editedAt: at,
          editedBy: 'أنت',
          editCount: (f.editCount ?? 0) + 1,
        }
      : f)))
    setBaseline(current => ({ ...current, [id]: capped }))
    if (field) {
      setAudit(current => [
        { id: `a-${Date.now()}`, at, actor: 'أنت', action: 'عدّل حقلًا معتمدًا في الهوية', target: named || field.label },
        ...current,
      ])
    }
    notify(`اتحفظ تعديل «${named || field?.label || ''}» واعتُمد من جديد.`)
  }

  // سطر جديد في الهوية بيتخزن كحقل في تابّه، فبيروح مع الطلب زي أي حقل تاني:
  // مفيش نموذج بيانات تاني بيتجمع في الشاشة وما بيوصلش للمحرك.
  const addEntry = (tab: 'audience' | 'facts', label: string, value: string) => {
    const at = nowStamp()
    const id = `${tab === 'audience' ? 'f-aud-seg-' : 'f-fact-row-'}${Date.now()}`
    const field: DnaField = {
      id,
      tab,
      label: label.trim(),
      value: value.trim().slice(0, DEFAULT_FIELD_MAX),
      status: 'approved',
      source: 'أُضيف يدويًا',
      approvedAt: at,
      approvedBy: 'أنت',
    }
    setFields(current => [...current, field])
    setBaseline(current => ({ ...current, [id]: field.value }))
    setAudit(current => [
      { id: `a-${Date.now()}`, at, actor: 'أنت', action: tab === 'audience' ? 'أضاف شريحة جمهور' : 'أضاف حقيقة أو قيدًا', target: field.label },
      ...current,
    ])
    notify(tab === 'audience' ? `اتضافت شريحة «${field.label}».` : `اتضاف «${field.label}» للهوية.`)
  }

  const removeEntry = (id: string) => {
    const field = fields.find(f => f.id === id)
    setFields(current => current.filter(f => f.id !== id))
    setBaseline(current => {
      const next = { ...current }
      delete next[id]
      return next
    })
    setAudit(current => [
      { id: `a-${Date.now()}`, at: nowStamp(), actor: 'أنت', action: 'حذف سطرًا من الهوية', target: field?.label ?? id },
      ...current,
    ])
    notify(field ? `اتشال «${field.label}» من الهوية.` : 'اتشال السطر من الهوية.')
  }

  // ---------------- اقتراح شرائح الجمهور ----------------
  //
  // مسار الاستخراج نفسه هو اللي بيقرا الهوية: بنبعت نص الهوية كأنه مستند،
  // والمحرك بيرجّع حقل الجمهور، وإحنا بنقسّمه شرائح. مفيش مسار جديد على
  // السيرفر ومفيش ملف worker جديد — نفس /api/extract ونفس الرد.
  // ضغطة واحدة على الزرار = مكالمة واحدة، وما بتبقاش تلقائية أبدًا: حصة
  // المحرك مشتركة والمكالمة الفاشلة بتتحسب.
  const acceptIdea = (id: string) => {
    const idea = segmentIdeas.find(item => item.id === id)
    if (!idea) return
    addEntry('audience', idea.name, idea.detail)
    setSegmentIdeas(current => current.filter(item => item.id !== id))
  }

  const dropIdea = (id: string) => {
    const idea = segmentIdeas.find(item => item.id === id)
    setSegmentIdeas(current => current.filter(item => item.id !== id))
    if (idea) notify(`اتشال اقتراح «${idea.name.trim() || 'شريحة'}». ما اتضافش للهوية.`)
  }

  const editIdea = (id: string, patch: { name?: string; detail?: string }) => {
    setSegmentIdeas(current => current.map(item => (item.id === id
      ? { ...item, ...(patch.name === undefined ? {} : { name: patch.name.slice(0, 60) }), ...(patch.detail === undefined ? {} : { detail: patch.detail.slice(0, DEFAULT_FIELD_MAX) }) }
      : item)))
  }

  const suggestSegments = async () => {
    if (suggesting) return
    const valueOfField = (id: string) => fields.find(field => field.id === id)?.value.trim() ?? ''
    const sector = valueOfField('f-sector')
    const identity = valueOfField('f-identity')
    // الهوية الرقيقة ما بتبعتش مكالمة: الاقتراح من غير وصف وقطاع بيبقى تخمين،
    // والمكالمة بتتحسب على حصته.
    if (!identity || !sector) {
      notify(!identity
        ? 'الاقتراح محتاج «وصف العلامة» الأول. املأه في الأساسية · الهوية، وبعدها اطلب الاقتراح.'
        : 'الاقتراح محتاج «القطاع» الأول. املأه في الأساسية · الهوية، وبعدها اطلب الاقتراح.')
      return
    }
    if (!session.token) { notify('الاقتراح محتاج تسجيل دخول. سجّل دخول وجرّب تاني.'); return }
    const market = markets.find(item => item.id === workspaceMarketId)
    const existing = fields.filter(field => field.id.startsWith('f-aud-seg-')).map(field => field.label.trim()).filter(Boolean)
    const text = [
      'هوية العلامة الحالية',
      `اسم العلامة: ${valueOfField('f-name') || brandProfile.name?.trim() || ''}`,
      `القطاع: ${sector}`,
      `وصف العلامة: ${identity}`,
      market?.name ? `السوق: ${market.name}` : '',
      valueOfField('f-tone') ? `نبرة العلامة: ${valueOfField('f-tone')}` : '',
      existing.length ? `شرائح مسجّلة عندنا بالفعل: ${existing.join(' · ')}` : '',
      '',
      'اقترح من الهوية دي شرائح جمهور جديدة (٢–٣ شرائح). كل شريحة: اسم قصير، ووصف فيه مين العميل واحتياجه والاعتراض اللي بيمنعه. ما تكررش الشرائح المسجلة، وما تخترعش معلومة مش في الهوية.',
    ].filter(Boolean).join('\n')
    setSuggesting(true)
    try {
      const result = await extractFields(session.token, text, 'هوية العلامة')
      const rows = result.fields ?? []
      const audienceRows = rows.filter(row => isAudienceRow(row))
      const taken = new Set(existing.map(foldArabic))
      const ideas: SegmentIdea[] = []
      audienceRows.forEach(row => {
        splitSegments(row.value).forEach(part => {
          const key = foldArabic(part.name)
          if (!key || taken.has(key) || ideas.some(idea => foldArabic(idea.name) === key)) return
          taken.add(key)
          ideas.push({ id: `s-${Date.now()}-${ideas.length}`, name: part.name, detail: part.detail })
        })
      })
      if (!ideas.length) {
        notify('المحرك ما رجّعش شرائح جديدة من الهوية دي. زوّد تفاصيل في «وصف العلامة» وجرّب تاني.')
        return
      }
      setSegmentIdeas(ideas.slice(0, 3))
      setAudit(current => [
        { id: `a-${Date.now()}`, at: nowStamp(), actor: 'المحرك', action: 'اقترح شرائح جمهور من الهوية', target: `${ideas.length} اقتراح` },
        ...current,
      ])
      notify(`وصلوا ${arabicDigits(ideas.length)} اقتراح. عدّل اللي تحبه وضيف اللي يعجبك — مفيش حاجة بتتضاف لوحدها.`)
    } catch (err) {
      const api = err as { message?: string; code?: string }
      notify(api && api.code === 'quota_exhausted'
        ? 'المحرك مشغول أو حصته خلصت. استنى دقيقة وجرّب تاني.'
        : api && api.message ? api.message : 'تعذّر جلب الاقتراحات. جرّب تاني.')
    } finally {
      setSuggesting(false)
    }
  }

  // The screens that say «حفظ» write the whole workspace right now and say
  // when, instead of only showing a toast over work that was already saved.
  const saveNow = (label?: string) => {
    const envelope = saveStore({ planId, marketingExpert, profile: brandProfile, marketId: workspaceMarketId, fields, baseline, versions, audit, profiles, markets, questions, docs, extracts, segmentIdeas, pieces })
    syncRef.current.markDirty(envelope)
    const at = new Intl.DateTimeFormat('ar-EG-u-nu-arab', { hour: 'numeric', minute: '2-digit' }).format(new Date())
    notify(label ? `اتحفظ ${label} في مساحة العمل · ${at}.` : `اتحفظت مساحة العمل · ${at}.`)
  }

  const saveDraft = () => {
    const changed = fields.filter(f => f.value !== baseline[f.id])
    setFields(current => current.map(f => (f.value !== baseline[f.id] ? { ...f, status: 'draft' } : f)))
    notify(changed.length
      ? `اتحفظ ${changed.length} تعديلًا كمسودة. ما بيظهرش في الهوية المعتمدة قبل الاعتماد.`
      : 'مفيش تعديلات جديدة تحفظها. الهوية المعتمدة زي ما هو.')
  }

  const approve = (reason: string) => {
    const changed = fields.filter(f => f.value !== baseline[f.id])
    const version: DnaVersion = {
      id: `v-${Date.now()}`,
      label: nextLabel(versions),
      createdAt: nowStamp(),
      author: 'أنت',
      reason: reason || 'تحديث من إدارة هوية علامتك التجارية.',
      status: 'active',
      contentCount: 0,
      changes: changed.map(f => ({ field: f.label, before: baseline[f.id] || '—', after: f.value })),
    }
    setVersions(current => [version, ...current.map(v => ({ ...v, status: 'archived' as const }))])
    setFields(current => current.map(f => ({
      ...f,
      status: 'approved' as const,
      approvedAt: f.approvedAt ?? nowStamp(),
      approvedBy: f.approvedBy ?? 'أنت',
    })))
    setBaseline(valuesOf(fields))
    setAudit(current => [
      { id: `a-${Date.now()}`, at: nowStamp(), actor: 'أنت', action: 'اعتمد نسخة جديدة من الهوية', target: version.label, versionId: version.id },
      ...current,
    ])
    notify(`حُفظت ${version.label} واعتُمدت. المحتوى الجديد سيستخدمها.`)
    return version
  }

  const revertTo = (versionId: string) => {
    const target = versions.find(v => v.id === versionId)
    if (!target) return
    const version: DnaVersion = {
      id: `v-${Date.now()}`,
      label: nextLabel(versions),
      createdAt: nowStamp(),
      author: 'أنت',
      reason: `رجوع إلى ${target.label}: ${target.reason}`,
      status: 'active',
      contentCount: 0,
      changes: target.changes.map(c => ({ field: c.field, before: c.after, after: c.before })),
    }
    setVersions(current => [version, ...current.map(v => ({ ...v, status: 'archived' as const }))])
    setAudit(current => [
      { id: `a-${Date.now()}`, at: nowStamp(), actor: 'أنت', action: `عاد إلى نسخة قديمة (${target.label})`, target: version.label, versionId: version.id },
      ...current,
    ])
    notify(`حُفظت ${version.label} رجوعًا إلى ${target.label}. النسخ القديمة بقيت في السجل.`)
  }

  const saveProfile = (profile: WritingProfile) => {
    // A pattern the person just made is added; one that already exists is
    // updated in place. Saving never leaves the list unchanged.
    setProfiles(current => current.some(p => p.id === profile.id)
      ? current.map(p => (p.id === profile.id ? { ...profile, status: 'approved' } : p))
      : [...current, profile])
    notify('تم حفظ نمط الكتابة. متاح في توليد المحتوى زي أي نمط تاني.')
  }

  const approveProfile = (id: string) => {
    setProfiles(current => current.map(p => (p.id === id ? { ...p, status: 'approved' } : p)))
    const profile = profiles.find(p => p.id === id)
    setAudit(current => [
      { id: `a-${Date.now()}`, at: nowStamp(), actor: 'أنت', action: 'اعتمد نمط كتابة', target: profile?.name ?? id },
      ...current,
    ])
    notify('تم اعتماد النمط. أصبح متاحًا لمحرر المحتوى.')
  }

  const deleteProfile = (id: string) => {
    const profile = profiles.find(p => p.id === id)
    setProfiles(current => current.filter(p => p.id !== id))
    setAudit(current => [
      { id: `a-${Date.now()}`, at: nowStamp(), actor: 'أنت', action: 'حذف نمط كتابة', target: profile?.name ?? id },
      ...current,
    ])
    notify('تم حذف نمط الكتابة. مش هيظهر تاني في توليد المحتوى.')
  }

  const updateMarket = (id: string, patch: Partial<Market>) =>
    setMarkets(current => current.map(m => (m.id === id ? { ...m, ...patch } : m)))

  // نمط الكتابة اللي بيكتب لسوق: المربوط بالسوق الأول، وبعده اللي لهجته لهجته.
  const styleForMarket = (market?: Market) => {
    if (!market) return profiles[0]
    const dialect = marketDialectCode(market)
    return profiles.find(profile => profile.marketId === market.id)
      ?? (dialect ? profiles.find(profile => speechOf(profile).dialect === dialect) : undefined)
      ?? profiles[0]
  }

  // اختيار سوق المساحة: ده اللي الاستوديو بيفتح عليه، ونمط الكتابة الافتراضي
  // بيتبع لهجته. بيتحفظ مع مساحة العمل، فما بيرجعش لمصر بعد إعادة التحميل.
  // لو مفيش نمط بيتكلم لهجة السوق، بيتعمل نمط باللهجة دي — من غير كده الاستوديو
  // كان بيفضل ماسك نمط مصري والنص يطلع مصري وسوقه سعودي.
  const setWorkspaceMarket = (id: string) => {
    const market = markets.find(m => m.id === id)
    if (!market) return
    const dialect = marketDialectCode(market)
    setWorkspaceMarketId(id)
    const hasDialect = profiles.some(profile => speechOf(profile).dialect === dialect)
    let madeProfile = ''
    if (dialect && !hasDialect) {
      const label = dialectName(dialect)
      const profile: WritingProfile = {
        id: `p-${dialect}-${Date.now()}`,
        name: tf('عربي / {dialect}', { dialect: label }),
        marketId: id,
        language: 'ar',
        dialect,
        dialectOther: '',
        formality: 'medium',
        tone: '',
        audienceId: '',
        status: 'approved',
        updatedAt: nowStamp(),
        owner: 'أنت',
        examples: [],
        rules: [],
        banned: [],
        style: DEFAULT_STYLE,
      }
      setProfiles(current => [...current, profile])
      madeProfile = label
    }
    setAudit(current => [
      { id: `a-${Date.now()}`, at: nowStamp(), actor: 'أنت', action: 'اختار سوق المساحة', target: market.name },
      ...(madeProfile ? [{ id: `a-${Date.now() + 1}`, at: nowStamp(), actor: 'أنت', action: 'أنشأ نمط كتابة بلهجة السوق', target: madeProfile }] : []),
      ...current,
    ])
    notify(madeProfile
      ? `سوق المساحة بقى «${market.name}»، واتعمل نمط كتابة بلهجة ${madeProfile} — الاستوديو بيفتح عليهم.`
      : `سوق المساحة بقى «${market.name}» — الاستوديو بيفتح عليه، ونمط الكتابة الافتراضي بيتبع لهجته.`)
  }

  const addTerm = (marketId: string, term: Omit<GlossaryTerm, 'id'>) => {
    setMarkets(current =>
      current.map(m => {
        if (m.id !== marketId) return m
        const coverage = Math.min(100, m.coverage + 6)
        return { ...m, glossary: [...m.glossary, { ...term, id: `g-${Date.now()}` }], coverage, status: marketStatus(coverage) }
      }),
    )
    notify('أُضيف المصطلح إلى معجم السوق.')
  }

  // A whole file at once: the glossary is one save, and the coverage moves by
  // the size of the batch instead of one term at a time.
  const addTerms = (marketId: string, terms: Omit<GlossaryTerm, 'id'>[]) => {
    if (!terms.length) return
    const stamp = Date.now()
    setMarkets(current =>
      current.map(m => {
        if (m.id !== marketId) return m
        const added = terms.map((term, i) => ({ ...term, id: `g-${stamp}-${i}` }))
        const coverage = Math.min(100, m.coverage + Math.min(40, terms.length * 2))
        return { ...m, glossary: [...m.glossary, ...added], coverage, status: marketStatus(coverage) }
      }),
    )
    notify(`أُضيف ${terms.length} مصطلحًا إلى معجم السوق دفعة واحدة.`)
  }

  const removeTerm = (marketId: string, termId: string) => {
    setMarkets(current =>
      current.map(m => {
        if (m.id !== marketId) return m
        const coverage = Math.max(0, m.coverage - 6)
        return { ...m, glossary: m.glossary.filter(t => t.id !== termId), coverage, status: marketStatus(coverage) }
      }),
    )
    notify('حُذف المصطلح من المعجم.')
  }

  const answerQuestion = (id: string, answer: string) =>
    setQuestions(current => current.map(q => (q.id === id ? { ...q, answer, state: 'answered' } : q)))

  // One document, one extraction call. The file is read here in the browser,
  // the text goes to the worker, and what comes back is fields with the quote
  // each one came from. Nothing is retried behind the person's back.
  // الملفات نفسها بتفضل في الذاكرة عشان «جرّب تاني» يعيد القراءة من غير ما
  // المستخدم يختار الملف من جديد. مش بتتحفظ مع مساحة العمل: الملف مش بيانات،
  // واللي بيتحفظ هو نتيجة قراءته.
  const docFiles = useRef<Record<string, File>>({})

  // حقول المستند بتتشال معاه. حقل معلّق على ملف اتشال بيبقى حقل من غير مصدر،
  // والمستخدم مش هيلاحظ إنه فضل ورا.
  const dropExtractsOf = (name: string) => setExtracts(current => current.filter(field => field.source !== name))

  // قراءة ملف واستخراج حقوله. نفس المسار بيستخدمه الرفع والـ«جرّب تاني»، عشان
  // التاني ما يبقاش طريق تاني بنتيجة تانية.
  const processDoc = async (id: string, file: File) => {
    const fail = (message: string) => {
      setDocs(current => current.map(doc => (doc.id === id ? { ...doc, status: 'failed', fields: 0, note: message } : doc)))
      notify(message)
    }

    const read = await readDocument(file)
    if (!read.ok) { fail(read.error); return }
    // تمبلت مستند العلامة فيه أمثلة جاهزة تحت كل حقل. لو المستخدم رفعه زي ما
    // هو، الأمثلة دي هتتقرا كأنها محتواه — ما بنمنعوش، بس بنقول له.
    const templateExamples = /التمبلت اللي ترفعه في استوديو اكتشاف العلامة/.test(read.text) || (read.text.match(/مثال:/g) || []).length >= 3
    if (!session.token) { fail('الاستخراج محتاج تسجيل دخول. سجّل دخول وجرّب تاني.'); return }

    try {
      const result = await extractFields(session.token, read.text, file.name)
      const rows = result.fields ?? []
      if (!rows.length) { fail('المحرك مرجّعش حقول من المستند ده. جرّب مستند فيه تفاصيل أكتر.'); return }
      // حقول المستند بتحلّ محل حقوله القديمة: الملف الواحد ليه قراءة واحدة،
      // واللي اتقرا قبل كده منه بقى نسخة قديمة من نفس المصدر.
      // الحقل اللي ثقته ٧٥٪ أو أكتر بيتقبل تلقائيًا: المستند اللي بيقول حاجة
      // صريحة ما ينفعش يفضل مقفول عند ١٪ لحد ما المستخدم يدوس «مقبول» على كل
      // حقل. اللي ثقته أقل بيتساب للمراجعة.
      const autoAccepted = rows.filter(row => row.confidence >= 75).length
      setExtracts(current => [
        ...rows.map((row, index) => ({
          id: `x-${Date.now()}-${index}`,
          key: row.key,
          label: row.label,
          value: row.value,
          confidence: row.confidence,
          source: file.name,
          quote: row.quote,
          accepted: row.confidence >= 75,
        })),
        ...current.filter(field => field.source !== file.name),
      ])
      setDocs(current => current.map(doc => (doc.id === id ? { ...doc, status: 'extracted', fields: rows.length, note: undefined, examples: templateExamples } : doc)))
      notify(autoAccepted === rows.length
        ? `اتقرأ ${file.name}: ${rows.length} حقل، وكلهم مقبولين — راجعهم واعتمدهم في الاستوديو.`
        : `اتقرأ ${file.name}: ${rows.length} حقل، ${autoAccepted} مقبول تلقائيًا والباقي محتاج مراجعتك قبل الاعتماد.`)
    } catch (err) {
      const api = err as { message?: string; code?: string }
      // ٤٢٩ من المحرك مش بالضرورة معناها إن الحصة خلصت للنهار: ممكن تكون
      // مكالمتين ورا بعض بسرعة. الرسالة بتقول الاستنى، مش إن اليوم خالص.
      if (api && api.code === 'quota_exhausted') {
        fail('المحرك مشغول أو حصته خلصت. استنى دقيقة وجرّب تاني.')
        return
      }
      fail(api && api.message ? api.message : 'تعذّر استخراج الحقول من المستند.')
    }
  }

  const addDoc = async (file: File) => {
    const id = `d-${Date.now()}`
    const type = (file.name.split('.').pop() || '').toUpperCase()
    const size = file.size > 1024 * 1024 ? `${(file.size / (1024 * 1024)).toFixed(1)} ميجابايت` : `${Math.max(1, Math.round(file.size / 1024))} كيلوبايت`
    // رفع ملف بنفس الاسم بيستبدل القديم: المستخدم بيغيّر ملفه، مش بيجمّع نسخ.
    // حقول القديم بتتشال معاه قبل ما الجديد يتحلّل.
    const sameName = docs.some(doc => doc.name === file.name)
    if (sameName) dropExtractsOf(file.name)
    docFiles.current[id] = file
    setDocs(current => [
      { id, name: file.name, type, size, status: 'processing', fields: 0 },
      ...current.filter(doc => doc.name !== file.name),
    ])
    await processDoc(id, file)
  }

  const retryDoc = async (id: string) => {
    const file = docFiles.current[id]
    if (!file) {
      notify('الملف الأصلي مش محفوظ في الصفحة. احذفه بالـ× وارفعه تاني.')
      return
    }
    setDocs(current => current.map(doc => (doc.id === id ? { ...doc, status: 'processing', fields: 0, note: undefined, triedAt: clockStamp() } : doc)))
    await processDoc(id, file)
  }

  const canRetry = (id: string) => !!docFiles.current[id]

  const removeDoc = (id: string) => {
    const doc = docs.find(item => item.id === id)
    if (!doc) return
    delete docFiles.current[id]
    setDocs(current => current.filter(item => item.id !== id))
    dropExtractsOf(doc.name)
    notify(`اتشال ${doc.name}. تقدر ترفع غيره.`)
  }

  // تعديل القيمة في مكانها. القيمة الأصلية بتتحفظ أول مرة بس، فلو عدّل ورجع
  // لصيغة المستند، الحقل بيرجع «من المستند» تاني بدل ما يفضل معلّم إنه معدّل.
  const editExtract = (id: string, value: string) =>
    setExtracts(current => current.map(field => {
      if (field.id !== id) return field
      const original = field.original ?? field.value
      const next = value.trim().slice(0, extractMax(field.key, field.label) ?? undefined)
      const edited = next !== original.trim()
      return { ...field, value: next, original: edited ? original : undefined, edited }
    }))

  const toggleExtract = (id: string) => {
    const target = extracts.find(x => x.id === id)
    if (target && !target.accepted) {
      const max = extractMax(target.key, target.label)
      if (max !== undefined && target.value.trim().length > max) {
        notify(`«${target.label}» أطول من سقف الحقل: ${arabicDigits(target.value.trim().length)} حرفًا من ${arabicDigits(max)}. اختصر القيمة من «تعديل» الأول، وبعدها اقبلها.`)
        return
      }
    }
    setExtracts(current => current.map(x => (x.id === id ? { ...x, accepted: !x.accepted } : x)))
  }

  const acceptAllExtracts = () => {
    const isOver = (x: typeof extracts[number]) => {
      const max = extractMax(x.key, x.label)
      return max !== undefined && x.value.trim().length > max
    }
    const over = extracts.filter(isOver)
    setExtracts(current => current.map(x => (isOver(x) ? x : { ...x, accepted: true })))
    notify(over.length === 0
      ? 'قُبلت كل الحقول المستخرجة. يمكنك اعتمادها في الخطوة الأخيرة.'
      : over.length === 1
        ? `قُبلت الحقول اللي في الحد. «${over[0].label}» أطول من سقفه (${arabicDigits(over[0].value.trim().length)} من ${arabicDigits(extractMax(over[0].key, over[0].label) ?? 0)}) فما اتقبلش — اختصر القيمة من «تعديل» الأول.`
        : `قُبلت الحقول اللي في الحد. ${arabicDigits(over.length)} حقول أطول من سقفها فما اتقبلتش: ${over.map(x => `«${x.label}»`).join('، ')} — اختصرها من «تعديل» الأول.`)
  }

  // Accepting an extract is only a promise until it lands in the DNA: this
  // writes the accepted ones into the file and opens a new version, so the
  // approval in the discovery studio is a real change and not a toast.
  const approveDiscovery = (reason: string) => {
    const accepted = extracts.filter(extract => extract.accepted && extract.value.trim())
    if (!accepted.length) {
      notify('مفيش حقول مقبولة تتضاف للهوية. اقبل حقلًا واحدًا على الأقل الأول.')
      return null
    }
    // بيت الحقل معروف بالجدول: بالمفتاح الأول، وباللابل لو المفتاح مش موجود
    // (استخراج محفوظ من قبل ما الجدول يتعمل).
    const homeOf = (extract: ExtractedField) =>
      EXTRACT_FIELDS[extract.key ?? ''] ??
      Object.values(EXTRACT_FIELDS).find(f => f.label === extract.label.trim())
    // المصدر بيفضل اسم الملف، ومعاه إن القيمة دي اتعدّلت بإيده: الحقل جه من
    // المستند، بس النص اللي في الهوية مش نص المستند.
    const sourceOf = (extract: ExtractedField) =>
      extract.source ? (extract.edited ? `${extract.source} · عدّلته بنفسك` : extract.source) : 'استوديو الاكتشاف'
    const merged = fields.map(field => ({ ...field }))
    // المستند بيملا الفراغ بس: الحقل اللي فيه كلام المستخدم ما بيتكتبش عليه،
    // فرفع المستند تاني بيكمّل الناقص وما بيمسحش اللي اتكتب بإيده.
    let filled = 0
    let kept = 0
    accepted.forEach(extract => {
      const home = homeOf(extract)
      const same = merged.find(field => (home ? field.id === home.id : field.label.trim() === extract.label.trim()))
      if (same) {
        if (!same.value.trim()) {
          same.value = extract.value
          same.status = 'approved'
          same.source = sourceOf(extract)
          filled += 1
        } else if (same.value.trim() === extract.value.trim()) {
          same.status = 'approved'
        } else {
          kept += 1
        }
      } else {
        merged.push({
          id: home?.id ?? `f-${extract.id}`,
          tab: home?.tab ?? 'identity',
          label: home?.label ?? extract.label,
          value: extract.value,
          status: 'approved',
          source: sourceOf(extract),
        })
        filled += 1
      }
    })
    const changed = merged.filter(field => field.value !== (baseline[field.id] ?? ''))
    const version: DnaVersion = {
      id: `v-${Date.now()}`,
      label: nextLabel(versions),
      createdAt: nowStamp(),
      author: 'أنت',
      reason: reason || 'اعتماد من استوديو الاكتشاف',
      status: 'active',
      contentCount: 0,
      changes: changed.map(field => ({ field: field.label, before: baseline[field.id] || '—', after: field.value })),
    }
    setFields(merged)
    setBaseline(valuesOf(merged))
    setVersions(current => [version, ...current.map(v => ({ ...v, status: 'archived' as const }))])
    setAudit(current => [
      { id: `a-${Date.now()}`, at: nowStamp(), actor: 'أنت', action: 'اعتمد نسخة جديدة من الهوية', target: version.label, versionId: version.id },
      ...current,
    ])
    setExtracts(current => current.map(extract => ({ ...extract, accepted: true })))
    notify(kept
      ? `تم اعتماد ${version.label}: ${filled} حقلًا اتضاف من الاكتشاف، و${kept} حقل عندك اتساب زي ما هو.`
      : `تم اعتماد ${version.label} ونشره، وفيه ${filled} حقلًا من الاكتشاف.`)
    return version
  }

  // The circle counts the fields the DNA actually carries: a field that was
  // filled but never approved is not part of the approved identity, and a
  // circle that said 100% over lists reading 14 من 17 contradicted itself.
  const approvedFieldCount = fields.filter(f => f.status === 'approved' && f.value.trim().length > 0).length
  const completion = fields.length ? Math.round((approvedFieldCount / fields.length) * 100) : 0
  const activeVersion = versions.find(v => v.status === 'active') ?? versions[0]
  const pendingFields = fields.filter(f => f.value !== baseline[f.id])

  // ---- content -------------------------------------------------------------

  const resolve = (input: NewPieceInput) => {
    const type = CONTENT_TYPES.find(t => t.id === input.typeId)
    const objective = OBJECTIVES.find(o => o.id === input.objectiveId)
    const channel = CHANNELS.find(c => c.id === input.channelId)
    const profile = profiles.find(p => p.id === input.profileId)
    const market = markets.find(m => m.id === input.marketId)
    // The segment is not asked for in the studio right now, so nothing is built
    // from it. A value left in an older form is ignored, not rejected.
    return { type, objective, channel, profile, market, audience: undefined }
  }

  const build = async (input: NewPieceInput, base?: ContentPiece) => {
    const { type, objective, channel, profile, market, audience } = resolve(input)
    const missing: string[] = []
    if (!type) missing.push('نوع المحتوى')
    if (!objective) missing.push('الهدف')
    if (!channel) missing.push('القناة')
    if (!profile) missing.push('نمط الكتابة')
    if (!market) missing.push('السوق')
    if (missing.length || !type || !objective || !channel || !profile || !market) {
      return { piece: null, warnings: [`اختر أولًا: ${missing.join('، ')}.`] }
    }

    // الشكل لازم يبقى من أشكال النوع ده: قيمة قديمة من نوع تاني ما بتتبعتش.
    const format = type.formats.find(f => f.id === input.formatId)
      ?? (type.formats.length === 1 ? type.formats[0] : undefined)

    const result = await runJourney({
      brandName: brandProfile.name?.trim() || UNNAMED_BRAND,
      sector: (fields.find(field => field.id === 'f-sector')?.value ?? '').trim(),
      // أمثلة الأسلوب: منشورات المساحة المعتمدة بس (قيد التنفيذ أو منشور).
      // اختياره اليدوي بيمشي بترتيبه هو؛ ولو ما اختارش، الأقرب للطلب الأول:
      // النوع والشكل والسوق واللهجة وكلام الشخص. السقف واحد في الحالتين.
      examples: examplesForRequest(pieces, {
        typeId: type.id,
        formatId: format?.id,
        marketId: market.id,
        profileId: profile.id,
        profiles,
        brief: input.brief,
        notes: input.notes ?? '',
      }, input.exampleIds),
      omit: input.omit,
      overrides: input.overrides,
      tagline: brand.tagline,
      dnaVersionLabel: activeVersion?.label ?? '—',
      fields,
      profile,
      market,
      audience,
      type: type as ContentType,
      formatId: format?.id ?? '',
      objective,
      brief: input.brief,
      notes: input.notes ?? '',
      mode: input.mode,
      draft: input.draft,
      channelLabel: channel.label,
      objectiveLabel: objective.label,
      token: session.token,
      frameworkId: input.frameworkId ?? null,
    })
    // المحرك فشل أو حصته خلصت: النص اللي جه من قواعد التطبيق بيتسجّل مسودة،
    // والحالة بتوصل للشاشة معاه عشان تقول إنه مش من المحرك وتقترح إعادة توليد.
    if (result.blocked === 'dialect') {
      return { piece: null, warnings: result.warnings }
    }
    if (!result.body.trim()) {
      return { piece: null, warnings: ['ملف العلامة لا يحتوي ما يكفي لتوليد نص. أضف التموضع أو الوعد أو الوصف أولًا.', ...result.warnings], quota: result.quota, failure: result.failure }
    }

    const now = new Date().toISOString()
    const piece: ContentPiece = {
      id: base?.id ?? `c-${Date.now()}`,
      brandId: brand.id,
      brandName: brandProfile.name?.trim() || UNNAMED_BRAND,
      typeId: type.id,
      typeLabel: type.label,
      ...(format ? { formatId: format.id, formatLabel: format.label } : {}),
      objectiveId: objective.id,
      objectiveLabel: objective.label,
      channelId: channel.id,
      channelLabel: channel.label,
      profileId: profile.id,
      profileName: profileTitle(speechOf(profile)),
      marketId: market.id,
      marketName: market.name,
      audienceId: '',
      audienceName: '',
      dnaVersionId: activeVersion?.id ?? '—',
      dnaVersionLabel: activeVersion?.label ?? '—',
      brief: input.brief,
      notes: (input.notes ?? '').trim() || undefined,
      // الاختيار اليدوي بيتحفظ مع القطعة، فإعادة التوليد وفتح المسودة تاني
      // بيمشوا على نفس الأمثلة. مش موجود = تلقائي، وده حال الطلب الجديد.
      ...(input.exampleIds ? { exampleIds: input.exampleIds } : {}),
      ...(input.omit && input.omit.length ? { omit: [...input.omit] } : {}),
      ...(input.overrides ? { overrides: { ...input.overrides } } : {}),
      title: result.title,
      body: result.body,
      cta: result.cta,
      trace: result.trace,
      warnings: result.warnings,
      engine: result.engine,
      engineNote: result.engineNote,
      engineFallback: result.quota || result.failure ? true : undefined,
      reviewScore: result.score,
      framework: result.framework ?? null,
      frameworkSource: (result.frameworkSource as ContentPiece['frameworkSource']) ?? null,
      modelNotes: result.notes.length ? result.notes : undefined,
      modelBrief: result.brief ?? null,
      shelves: result.shelves,
      status: 'draft',
      version: (base?.version ?? 0) + 1,
      createdAt: base?.createdAt ?? now,
      updatedAt: now,
      history: [
        { at: now, action: base ? 'أُعيد توليد النص' : 'أُنشئ النص', by: result.engine === 'model' ? 'المحرك' : 'قواعد التطبيق' },
        ...(base?.history ?? []),
      ],
    }
    return { piece, warnings: result.warnings, quota: result.quota, failure: result.failure }
  }

  // The plan is the workspace's own state, so it syncs with everything else.
  // Its allowance is read from the pricing catalogue, and what has been used is
  // counted from the pieces this month: no stored counter to drift.
  // الباقة جزء من الشاشات اللي بره المزوّد (شارة الحساب في الهيدر): بنعلن
  // التغيير بعد ما المستند يتكتب، عشان اللي بيقرا من التخزين يلاقي القيمة الجديدة.
  useEffect(() => { window.dispatchEvent(new Event('siyaq:plan')) }, [planId])

  const plan = planById(planAssigned && serverPlanId ? serverPlanId : planId)
  // الحد الأعلى رقم بيخص باقة مفعّلة. حساب من غير باقة مفعّلة مفيش عليه حد،
  // فما ينفعش نطبّق عليه حد باقة البداية كأنه باقته.
  const usage = usageOf(pieces, { ...plan, limit: null }, { limit: null, resetAt: postResetAt })

  // The logo and the links are workspace state like anything else: they save
  // with the document and sync to the server. The header lives outside this
  // provider, so it is told when they change.
  const setLogo = (logo: string | undefined) => {
    setBrandProfile(current => ({ ...current, logo }))
    notify(logo ? 'تم حفظ صورة العلامة.' : 'حُذفت صورة العلامة.')
  }

  const saveReferences = (list: import('./profile').BrandReference[]) => {
    setBrandProfile(current => ({ ...current, references: list }))
    notify(list.length ? `اتحفظ ${list.length} صورة مرجعية للعلامة.` : 'اتشالت الصور المرجعية.')
  }

  const saveProfileDetails = (details: { name: string; about: string; links: BrandLinks; kind?: import('./profile').BrandKind; languages?: import('./profile').BrandLanguage[]; imageStyle?: string }) => {
    const name = details.name.trim()
    const about = details.about.trim()
    const imageStyle = String(details.imageStyle ?? '').trim()
    setBrandProfile(current => ({
      ...current,
      name: name || undefined,
      about: about || undefined,
      links: details.links,
      kind: details.kind ?? current.kind ?? 'marketing',
      languages: details.languages ?? current.languages ?? [],
      imageStyle: imageStyle || undefined,
    }))
    notify('تم حفظ بروفايل العلامة.')
  }

  const changePlan = (id: string) => {
    const next = planById(id)
    setPlanId(next.id)
    notify(`الباقة الآن: ${next.label}${next.limit === null ? '، بلا حد أعلى للمنشورات.' : `، ${next.limit} منشور في الشهر.`}`)
  }

  const createPiece = async (input: NewPieceInput) => {
    if (usage.reached) {
      return {
        piece: null,
        capped: true,
        warnings: [`وصلت إلى حد ${plan.label}: ${arabicDigits(usage.used ?? 0)} من ${arabicDigits(usage.limit ?? 0)} منشور هذا الشهر. غيّر الباقة من صفحة الاشتراك أو انتظر الشهر القادم.`],
      }
    }
    const built = await build(input)
    if (!built.piece) return { piece: null, capped: false, warnings: built.warnings, quota: built.quota, failure: built.failure }
    const piece = built.piece
    setPieces(current => [piece, ...current])
    notify(`أُنشئت مسودة «${piece.title}». راجع النص قبل اعتماده.`)
    return { piece, capped: false, warnings: built.warnings, quota: built.quota, failure: built.failure }
  }

  // سكريبت الريل اللي اتولد من تفريغ: بيتحفظ زي ما هو — نفس الجدول ونفس
  // الـCaption والهاشتاجات — وبيفتح في الاستوديو مسودة. مفيش نداء للمحرك هنا
  // خالص: النص اللي الشخص شافه هو النص اللي بيعتمده، مش إعادة كتابة ليه.
  const carryReel = (input: CarryReelInput) => {
    const body = String(input.body || '').trim()
    if (!body) return null
    const type = CONTENT_TYPES.find(t => t.id === input.typeId) ?? CONTENT_TYPES[0]
    const format = type.formats.find(f => f.id === input.formatId)
      ?? type.formats.find(f => f.id === 'reel')
      ?? (type.formats.length === 1 ? type.formats[0] : undefined)
    const objective = OBJECTIVES.find(o => o.id === input.objectiveId) ?? OBJECTIVES.find(o => o.id === 'engage') ?? OBJECTIVES[0]
    const channel = CHANNELS.find(c => c.id === input.channelId) ?? CHANNELS[0]
    const market = markets.find(m => m.id === workspaceMarketId) ?? markets[0]
    const profile = styleForMarket(market)
    const now = new Date().toISOString()
    const source = String(input.sourceTitle || '').trim()
    const piece: ContentPiece = {
      id: `c-${Date.now()}`,
      brandId: brand.id,
      brandName: brandProfile.name?.trim() || UNNAMED_BRAND,
      typeId: type.id,
      typeLabel: type.label,
      ...(format ? { formatId: format.id, formatLabel: format.label } : {}),
      objectiveId: objective.id,
      objectiveLabel: objective.label,
      channelId: channel.id,
      channelLabel: channel.label,
      profileId: profile?.id ?? '—',
      profileName: profile ? profileTitle(speechOf(profile)) : '—',
      marketId: market?.id ?? '—',
      marketName: market?.name ?? '—',
      audienceId: '',
      audienceName: '',
      dnaVersionId: activeVersion?.id ?? '—',
      dnaVersionLabel: activeVersion?.label ?? '—',
      // الطلب اللي كتب السكريبت ده: عنوان الفكرة. إعادة التوليد لسه باب مفتوح
      // لو حب، بس هي إعادة كتابة — والافتراضي إنه يعتمد اللي قدامه.
      brief: `اكتب سكريبت ريل من الفكرة دي: ${String(input.title || '').trim()}`.trim(),
      title: String(input.title || '').trim(),
      body,
      // الـCaption جوّه النص نفسه، فمفيش سطر بيتكرر في حقله.
      cta: '',
      trace: [{ source: 'التفريغ', detail: source ? `السكريبت اتولد من تفريغ «${source}» ووصل الاستوديو زي ما هو.` : 'السكريبت اتولد من التفريغ ووصل الاستوديو زي ما هو.' }],
      warnings: [],
      origin: 'transcript',
      ...(Number(input.targetSeconds) > 0 ? { targetSeconds: Number(input.targetSeconds) } : {}),
      status: 'draft',
      version: 1,
      createdAt: now,
      updatedAt: now,
      history: [{ at: now, action: 'أُضيف سكريبت الريل من التفريغ — من غير إعادة كتابة', by: 'التفريغ' }],
    }
    setPieces(current => [piece, ...current])
    notify('السكريبت فتح في الاستوديو زي ما اتولّد. راجعه واعتمده.')
    return piece
  }

  // محتوى قديم أو اتعمل بره المنصة: بيتسجّل قطعة عادية في المكتبة، ومكتوب
  // عليها إنها مضافة بالإيد، فبتظهر في التقويم وتُعامل زي أي قطعة.
  const addManualPiece = (input: ManualPieceInput) => {
    // القطعة المضافة بالإيد بتتحسب في الشهر زي المولّدة، فالحد بيقف قصادها كمان:
    // قبل كده كان باب خلفي يعدّي من غير ما يتحاكم.
    if (usage.reached) {
      notify(`وصلت إلى حد ${plan.label}: ${arabicDigits(usage.used ?? 0)} من ${arabicDigits(usage.limit ?? 0)} منشور هذا الشهر. الإضافة من برّه بتتحسب في نفس الحد.`)
      return null
    }
    const now = new Date().toISOString()
    const type = CONTENT_TYPES.find(t => t.id === input.typeId) ?? CONTENT_TYPES[0]
    const channels = input.channels.length ? input.channels : ['instagram']
    const channel = CHANNELS.find(c => c.id === channels[0])
    // السوق الافتراضي هو سوق المساحة، مش أول سوق في القايمة: كان بيحط «مصر» على
    // كل محتوى مستورد في مساحة سعودية.
    const market = markets.find(m => m.id === input.marketId)
      ?? markets.find(m => m.id === workspaceMarketId)
      ?? markets.find(m => m.id === 'eg')
      ?? markets[0]
    const profile = styleForMarket(market)
    // الشكل لازم يبقى من أشكال النوع ده، والقطعة بتشيل اسمه معاها.
    const format = type.formats.find(f => f.id === input.formatId)
      ?? (type.formats.length === 1 ? type.formats[0] : undefined)
    const piece: ContentPiece = {
      id: `m-${Date.now()}`,
      brandId: brand.id,
      brandName: brandProfile.name?.trim() || UNNAMED_BRAND,
      typeId: type.id,
      typeLabel: type.label,
      ...(format ? { formatId: format.id, formatLabel: format.label } : {}),
      objectiveId: 'auto',
      objectiveLabel: 'عام',
      channelId: channels[0],
      channelLabel: channel?.label ?? channels[0],
      profileId: profile?.id ?? '—',
      profileName: profile ? profileTitle(speechOf(profile)) : '—',
      marketId: market?.id ?? '—',
      marketName: market?.name ?? '—',
      // الفورم بيعرض السوق ويبدأ على سوق المساحة، فاللي بيتحفظ اختيار ظاهر.
      marketPicked: true,
      audienceId: '',
      audienceName: '',
      dnaVersionId: activeVersion?.id ?? '—',
      dnaVersionLabel: activeVersion?.label ?? '—',
      brief: input.title,
      title: input.title,
      body: input.body?.trim() ?? '',
      cta: '',
      trace: [],
      warnings: [],
      origin: 'manual',
      channels,
      designerBrief: input.designerBrief?.trim() || undefined,
      // «معتمد» من الفورم معناها إن العميل نشرها فعلًا: بتتحفظ «منشور» بتاريخ
      // اعتماد زي ما الاعتماد من جوه التطبيق بيعمل.
      status: input.approved ? 'published' : input.status,
      ...(input.approved ? { approvedAt: now, approvedBy: 'أنت' } : {}),
      version: 1,
      createdAt: now,
      updatedAt: now,
      history: [
        { at: now, action: input.approved ? 'أُضيف من بره المنصة — معتمد' : 'أُضيف من بره المنصة', by: 'أنت' },
      ],
    }
    setPieces(current => [piece, ...current])
    setAudit(current => [{ id: `a-${Date.now()}`, at: nowStamp(), actor: 'أنت', action: 'إضافة محتوى من بره المنصة', target: piece.title, versionId: piece.dnaVersionId }, ...current])
    notify('اتضاف المحتوى للمكتبة.')
    return piece
  }

  const deletePiece = (id: string) => {
    const piece = pieces.find(p => p.id === id)
    setPieces(current => current.filter(p => p.id !== id))
    setAudit(current => [{ id: `a-${Date.now()}`, at: nowStamp(), actor: 'أنت', action: 'حذف منشور من المكتبة', target: piece?.title ?? id, versionId: piece?.dnaVersionId }, ...current])
    notify('اتحذف المنشور من المكتبة.')
  }

  // أشكال التفريغ: القراءة والكتابة والحذف. مربوطة برقم التفريغ في السيرفر،
  // فحذف التفريغ بيشيل أشكاله معاه.
  const derivedFor = (transcriptId: string) => (derived[transcriptId] ?? {}) as Record<string, unknown>
  const derivedAll = derived
  const saveDerived = (transcriptId: string, shape: string, value: Record<string, unknown>) =>
    setDerived(current => ({ ...current, [transcriptId]: { ...(current[transcriptId] ?? {}), [shape]: value } }))
  const dropDerived = (transcriptId: string) =>
    setDerived(current => {
      if (!current[transcriptId]) return current
      const next = { ...current }
      delete next[transcriptId]
      return next
    })

  // شاشة التفريغ بتطلب شكل واحد (كاروسيل/بوستات/مقال) من نص جاهز. الكتابة بتمشي
  // على نفس مسار الاستوديو بالحرف — هوية العلامة، لهجة سوقها، معجمها، والمراجعة —
  // بس من غير ما تتسجّل قطعة في المكتبة: دي مسودة على التفريغ، مش محتوى معتمد.
  const writeRequest = async (input: { typeId: string; formatId: string; brief: string; dialect?: string; ask?: string; source?: string; targetSeconds?: number }) => {
    const type = CONTENT_TYPES.find(t => t.id === input.typeId)
    if (!type) return null
    const format = type.formats.find(f => f.id === input.formatId) ?? type.formats[0]
    const objective = OBJECTIVES.find(o => o.id === 'engage') ?? OBJECTIVES[0]
    const channel = CHANNELS.find(c => c.id === 'instagram') ?? CHANNELS[0]
    const market = markets.find(m => m.id === workspaceMarketId) ?? markets[0]
    // لهجة الطلب بتغلب لهجة سوق المساحة: بنختار نمط كتابة بنفس اللهجة لو موجود،
    // عشان نص التفريغ السعودي ما يطلعش مصري لمجرد إن السوق الافتراضي مصري.
    const wanted = String(input.dialect || '').trim()
    const profile = (wanted ? profiles.find(item => speechOf(item).dialect === wanted) : undefined) ?? styleForMarket(market)
    if (!objective || !channel || !market || !profile) return null
    return runJourney({
      brandName: brandProfile.name?.trim() || UNNAMED_BRAND,
      sector: (fields.find(field => field.id === 'f-sector')?.value ?? '').trim(),
      examples: [],
      tagline: brand.tagline,
      dnaVersionLabel: activeVersion?.label ?? '—',
      fields,
      profile,
      market,
      audience: undefined,
      type: type as ContentType,
      formatId: format?.id ?? '',
      objective,
      brief: input.brief,
      ask: input.ask ?? '',
      source: input.source ?? '',
      targetSeconds: input.targetSeconds,
      notes: '',
      channelLabel: channel.label,
      objectiveLabel: objective.label,
      token: session.token,
      frameworkId: null,
    })
  }

  const regeneratePiece = async (id: string, frameworkId?: string | null) => {
    const existing = pieces.find(p => p.id === id)
    if (!existing) return { piece: null, capped: false, warnings: ['المنشور غير موجود.'] }
    const built = await build({
      typeId: existing.typeId,
      formatId: existing.formatId,
      objectiveId: existing.objectiveId,
      channelId: existing.channelId,
      profileId: existing.profileId,
      marketId: existing.marketId,
      audienceName: '',
      brief: existing.brief,
      notes: existing.notes ?? '',
      frameworkId: frameworkId ?? null,
      // الأمثلة المحفوظة مع المسودة هي اللي بتتبعت تاني، مش اختيار جديد.
      exampleIds: existing.exampleIds,
      omit: existing.omit,
      overrides: existing.overrides,
    }, existing)
    if (!built.piece) return { piece: null, capped: false, warnings: built.warnings, quota: built.quota, failure: built.failure }
    const piece = built.piece
    setPieces(current => current.map(p => (p.id === id ? piece : p)))
    return { piece, capped: false, warnings: built.warnings, quota: built.quota, failure: built.failure }
  }

  // الأمثلة المرجعية بتخص الطلب ده: بتتحفظ مع المسودة، ومسودة تانية بتبدأ
  // من التلقائي. مش تعديل على النص، فـ updatedAt ما بيتلمسش.
  const setPieceExamples = (id: string, ids: string[] | null) => {
    setPieces(current => current.map(p => {
      if (p.id !== id) return p
      const next = { ...p }
      if (ids) next.exampleIds = [...ids]
      else delete next.exampleIds
      return next
    }))
  }

  const setPieceOmit = (id: string, omit: string[]) => {
    setPieces(current => current.map(p => {
      if (p.id !== id) return p
      const next = { ...p }
      if (omit.length) next.omit = [...omit]
      else delete next.omit
      return next
    }))
  }

  const setPieceOverride = (id: string, key: string, value: string | null) => {
    setPieces(current => current.map(p => {
      if (p.id !== id) return p
      const overrides: Record<string, string> = { ...(p.overrides ?? {}) }
      if (value === null || value === undefined) delete overrides[key]
      else overrides[key] = value
      const next: typeof p = { ...p }
      if (Object.keys(overrides).length) next.overrides = overrides
      else delete next.overrides
      return next
    }))
  }

  // معاينة: نفس مسار التوليد، بس بيتوقف عند بناء الطلب وبيسأل مسار المعاينة.
  const previewPrompt = async (input: NewPieceInput) => {
    const { type, objective, channel, profile, market, audience } = resolve(input)
    if (!type || !objective || !channel || !profile || !market) {
      return { warnings: ['اختر النوع والهدف والقناة والنمط والسوق الأول.'] }
    }
    const format = type.formats.find(f => f.id === input.formatId)
      ?? (type.formats.length === 1 ? type.formats[0] : undefined)
    const journey = await runJourney({
      brandName: brandProfile.name?.trim() || UNNAMED_BRAND,
      sector: (fields.find(field => field.id === 'f-sector')?.value ?? '').trim(),
      examples: examplesForRequest(pieces, {
        typeId: type.id, formatId: format?.id, marketId: market.id, profileId: profile.id,
        profiles, brief: input.brief, notes: input.notes ?? '',
      }, input.exampleIds),
      tagline: brand.tagline,
      dnaVersionLabel: activeVersion?.label ?? '—',
      fields, profile, market, audience,
      type, objective, channelLabel: channel.label, objectiveLabel: objective.label,
      brief: input.brief, notes: input.notes ?? '',
      targetSeconds: input.targetSeconds,
      mode: input.mode, draft: input.draft,
      token: session.token, formatId: format?.id, frameworkId: input.frameworkId ?? null,
      omit: input.omit, overrides: input.overrides, dryRun: true,
    })
    return { preview: journey.preview, warnings: journey.warnings }
  }

  const updatePiece = (id: string, patch: { title?: string; body?: string; cta?: string }) => {
    const now = new Date().toISOString()
    setPieces(current => current.map(p => {
      if (p.id !== id) return p
      if (!isEditable(p.status)) return p
      return {
        ...p,
        ...patch,
        updatedAt: now,
        history: [{ at: now, action: 'عُدّل النص يدويًا', by: 'أنت' }, ...p.history],
      }
    }))
  }

  const submitPiece = (id: string) => {
    const now = new Date().toISOString()
    setPieces(current => current.map(p => (p.id === id && p.status === 'draft'
      ? { ...p, status: 'review', updatedAt: now, history: [{ at: now, action: 'أُرسل للمراجعة', by: 'أنت' }, ...p.history] }
      : p)))
    notify('أُرسل المنشور للمراجعة.')
  }

  // An execution request is recorded on the piece itself, so the admin's task
  // list shows it with the execution type and the approved text it names.
  const requestExecution = (id: string, type: import('../../data/content').ExecutionType, note?: string) => {
    const now = new Date().toISOString()
    const label = executionLabel(type)
    // الباقة هي اللي بتحدد: طلب بره الباقة ما بيتسجلش، والرسالة بتقول السبب.
    const allowance = executionLeft(plan, pieces, type)
    if (!allowance.canRequest) {
      notify(allowance.limit === null
        ? `طلبات التنفيذ (${label}) جزء من باقة «المنصة + تنفيذ كامل»، وباقتك الحالية (${plan.label}) مش شاملة.`
        : `خلص حد ${label} في باقتك (${plan.label}): ${allowance.used} من ${allowance.limit} هذا الشهر.`)
      return
    }
    // A new request replaces the old one, so the old delivered file is named in
    // the history before it goes: nothing leaves the record without a trace.
    setPieces(current => current.map(p => {
      if (p.id !== id) return p
      const previous = p.execution?.deliverable
      const cleanNote = (note ?? '').trim().slice(0, 300)
      const entry = {
        at: now,
        // «اطلب تعديل» حاجة و«تعديل» اللي بيعمله العميل بنفسه حاجة تانية: الاسم
        // بيقول إن الطلب رايح للفريق، عشان ما يتلخبطش مع تعديله هو.
        action: type === 'edit' ? 'طلب تعديل من الفريق' : `طلب تنفيذ: ${label}`,
        by: 'أنت',
        ...(cleanNote ? { note: `ملاحظتك: ${cleanNote}` } : {}),
        ...(previous ? { note: [cleanNote ? `ملاحظتك: ${cleanNote}` : '', `المخرج السابق: ${previous.name}`].filter(Boolean).join(' · ') } : {}),
      }
      return { ...p, execution: { type, at: now, by: 'أنت', state: 'requested' as const, ...(cleanNote ? { note: cleanNote } : {}) }, updatedAt: now, history: [entry, ...p.history] }
    }))
    setAudit(current => [{ id: `a-${Date.now()}`, at: nowStamp(), actor: 'أنت', action: `طلب تنفيذ: ${label}`, target: pieces.find(p => p.id === id)?.title || id }, ...current])
    notify(`تم تسجيل طلب التنفيذ (${label}). ظاهر في «طلبات التنفيذ» عند الفريق.`)
  }

  // The queue moves: a request starts, then a file is delivered, and the person
  // who asked sees both the state and the file on the piece.
  const setExecutionState = (id: string, state: import('../../data/content').ExecutionState) => {
    const now = new Date().toISOString()
    setPieces(current => current.map(p => (p.id === id && p.execution
      ? { ...p, execution: { ...p.execution, state }, updatedAt: now, history: [{ at: now, action: `تنفيذ: ${state === 'in_progress' ? 'بدأ التنفيذ' : state === 'delivered' ? 'تم التسليم' : 'بانتظار البدء'}`, by: 'أنت' }, ...p.history] }
      : p)))
    notify(state === 'delivered' ? 'تم تسليم المخرج. ظاهر على المنشور وفي المكتبة.' : 'تم تحديث حالة التنفيذ.')
  }

  const attachDeliverable = async (id: string, file: File) => {
    // The file travels inside the workspace document, so it has a ceiling; a
    // larger file is refused here instead of failing at the next sync.
    if (file.size > 1024 * 1024) {
      notify('الحد الأقصى للمخرج ١ ميجابايت. اضغط الملف أو ارفع نسخة أصغر.')
      return
    }
    const url = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result || ''))
      reader.onerror = () => reject(new Error('unreadable'))
      reader.readAsDataURL(file)
    })
    const now = new Date().toISOString()
    setPieces(current => current.map(p => (p.id === id && p.execution
      ? { ...p, execution: { ...p.execution, state: 'delivered' as const, deliverable: { name: file.name, url, at: now } }, updatedAt: now, history: [{ at: now, action: `تم التسليم: ${file.name}`, by: 'أنت' }, ...p.history] }
      : p)))
    notify('تم تسليم المخرج. ظاهر على المنشور وفي المكتبة.')
  }

  // تاريخ النشر المخطط بيتحفظ على المنشور نفسه، وبيقرأه التقويم من هنا.
  // يوم بلا وقت: التوقيت الفعلي بيتقرر مع الفريق وقت النشر.
  const schedulePiece = (id: string, day: string | null) => {
    const now = new Date().toISOString()
    const clean = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : undefined
    setPieces(current => current.map(p => (p.id === id
      ? { ...p, scheduledAt: clean, scheduledTime: clean ? p.scheduledTime : undefined, updatedAt: now, history: [{ at: now, action: clean ? `تاريخ النشر المخطط: ${clean}` : 'اتشال تاريخ النشر المخطط', by: 'أنت' }, ...p.history] }
      : p)))
    notify(clean ? 'تاريخ النشر المخطط اتحفظ.' : 'اتشال تاريخ النشر المخطط.')
  }

  // تعديل صف في التقويم: نفس القطعة، وحقولها بس. الاعتماد بيسجل وقته زي
  // زرار الاعتماد، عشان السجل مايبقاش فيه نسختين من نفس الحكاية.
  const editRow = (id: string, patch: {
    title?: string; body?: string; channels?: string[]; typeId?: string; typeLabel?: string
    marketId?: string; marketName?: string; formatId?: string; formatLabel?: string
    status?: import('../../data/content').PieceStatus; designerBrief?: string; scheduledAt?: string | null
    scheduledTime?: string | null; imageId?: string | null; imageIds?: string[]
  }) => {
    const now = new Date().toISOString()
    const clean = patch.scheduledAt === undefined
      ? undefined
      : (patch.scheduledAt && /^\d{4}-\d{2}-\d{2}$/.test(patch.scheduledAt) ? patch.scheduledAt : undefined)
    const cleanTime = patch.scheduledTime === undefined
      ? undefined
      : (patch.scheduledTime && /^\d{2}:\d{2}$/.test(patch.scheduledTime) ? patch.scheduledTime : undefined)
    setPieces(current => current.map(p => {
      if (p.id !== id) return p
      const next: ContentPiece = { ...p, updatedAt: now }
      if (patch.title !== undefined) next.title = patch.title
      if (patch.body !== undefined) next.body = patch.body
      if (patch.channels !== undefined) next.channels = patch.channels
      if (patch.designerBrief !== undefined) next.designerBrief = patch.designerBrief
      if (patch.typeId !== undefined) next.typeId = patch.typeId
      if (patch.typeLabel !== undefined) next.typeLabel = patch.typeLabel
      if (patch.marketId !== undefined) { next.marketId = patch.marketId; next.marketPicked = true }
      if (patch.marketName !== undefined) next.marketName = patch.marketName
      if (patch.formatId !== undefined) next.formatId = patch.formatId
      if (patch.formatLabel !== undefined) next.formatLabel = patch.formatLabel
      if (patch.scheduledAt !== undefined) next.scheduledAt = clean
      if (patch.scheduledTime !== undefined) next.scheduledTime = cleanTime
      // الصورة المربوطة: معرّفها من مكتبة الصور، وفاضي = مفيش صورة.
      if (patch.imageId !== undefined) next.imageId = patch.imageId || undefined
      // كل صور القطعة: الغلاف وشرائحه، بترتيبها.
      if (patch.imageIds !== undefined) {
        next.imageIds = patch.imageIds.filter(Boolean)
        if (!next.imageId && next.imageIds.length) next.imageId = next.imageIds[0]
      }
      if (patch.status !== undefined && patch.status !== p.status) {
        next.status = patch.status
        if (isApproved(patch.status)) { next.approvedAt = now; next.approvedBy = 'أنت' }
      }
      const what = patch.status !== undefined && patch.status !== p.status ? `حالة النص: ${patch.status}`
        : patch.scheduledTime !== undefined ? 'ساعة النشر المخططة'
        : patch.scheduledAt !== undefined ? 'تاريخ النشر المخطط'
        : patch.channels !== undefined ? 'منصات النشر'
        : patch.designerBrief !== undefined ? 'بريف المصمم'
        : patch.typeId !== undefined ? 'نوع المحتوى'
        : 'نص المنشور'
      next.history = [{ at: now, action: `تعديل من التقويم: ${what}`, by: 'أنت' }, ...p.history]
      return next
    }))
    const piece = pieces.find(p => p.id === id)
    setAudit(current => [{ id: `a-${Date.now()}`, at: nowStamp(), actor: 'أنت', action: 'تعديل من تقويم المحتوى', target: piece?.title ?? id, versionId: piece?.dnaVersionId }, ...current])
    notify('اتحفظ في التقويم.')
  }

  const approvePiece = (id: string) => {
    // حارس اللغة: نص عربي فيه فقرة مش عربية ما بيتعمدش. الحارس بيتحسب من النص
    // نفسه، فالقطع القديمة كمان بتتحاكم، والرسالة بتسمّي السطر.
    const target = pieces.find(p => p.id === id)
    const foreign = target ? foreignProseLines(target.body) : []
    if (foreign.length) {
      const first = foreign[0]
      notify(`النص فيه ${arabicDigits(foreign.length)} سطر مش عربي، وأولهم سطر ${arabicDigits(first.line)}: «${foreignLineSnippet(first.text)}». صلّحه أو اكتبه عربي الأول، وبعدها اعتمد.`)
      return
    }
    const now = new Date().toISOString()
    setPieces(current => current.map(p => (p.id === id
      ? {
          ...p,
          status: 'in_progress',
          updatedAt: now,
          approvedAt: now,
          approvedBy: 'أنت',
          history: [{ at: now, action: 'اعتُمد النص', by: 'أنت' }, ...p.history],
        }
      : p)))
    const piece = pieces.find(p => p.id === id)
    setAudit(current => [
      { id: `a-${Date.now()}`, at: nowStamp(), actor: 'أنت', action: 'اعتمد نصًا', target: piece?.title ?? id, versionId: piece?.dnaVersionId },
      ...current,
    ])
    notify('اعتُمد النص وأصبح في المكتبة.')
  }

  const returnPiece = (id: string, note: string) => {
    const now = new Date().toISOString()
    setPieces(current => current.map(p => (p.id === id && p.status === 'review'
      ? {
          ...p,
          status: 'draft',
          updatedAt: now,
          history: [{ at: now, action: 'أُعيد إلى المسودة', by: 'أنت', note: note || undefined }, ...p.history],
        }
      : p)))
    notify('أُعيد المنشور إلى المسودة مع ملاحظتك.')
  }

  const pieceById = (id: string) => pieces.find(p => p.id === id)

  const versionOrdinalOf = (versionId?: string | null) => {
    const index = versions.findIndex(v => v.id === versionId)
    return index < 0 ? '—' : versionOrdinal(versions.length - 1 - index)
  }
  const versionName = (versionId?: string | null) =>
    versionOrdinalOf(versionId) === '—' ? '—' : tf('النسخة {ord}', { ord: versionOrdinalOf(versionId) })
  const versionNameByLabel = (label: string) => {
    const index = versions.findIndex(v => v.label === label)
    return index < 0 ? label : `النسخة ${versionOrdinal(versions.length - 1 - index)}`
  }

  const switchBrand = async (id: string) => {
    if (!id || id === workspaceId) return
    // الحفظ المعلّق بيتنفّذ قبل التحويل: مستند ما يضيعش في لحظة التبديل.
    try { await syncRef.current.flush('save') } catch { /* الشبكة: الكاش المحلي اتكتب بالفعل */ }
    session.setActiveWorkspace(id)
  }

  const createBrand = async (name: string) => {
    const result = await session.createWorkspace(name)
    if ('error' in result) return { error: result.error }
    return { id: result.id }
  }

  const value: BrandStore = {
    brandName: brandProfile.name?.trim() || UNNAMED_BRAND,
    plan, planAssigned, usage, setPlan: changePlan, executionLeft: (kind: ExecutionKind) => executionLeft(plan, pieces, kind),
    marketingExpert, setMarketingExpert,
    profile: brandProfile, workspaceMarketId, setWorkspaceMarket, setLogo, saveReferences, saveProfileDetails,
    fields, versions, audit, profiles, markets, questions, docs, extracts, pieces, notice,
    completion, activeVersion, pendingFields,
    setField, editField, addEntry, removeEntry, segmentIdeas, suggesting, suggestSegments, editIdea, acceptIdea, dropIdea, saveDraft, saveNow, approve, revertTo, saveProfile, approveProfile, deleteProfile, addTerms, approveDiscovery,
    versionName, versionOrdinalOf, versionNameByLabel,
    updateMarket, addTerm, removeTerm, answerQuestion, addDoc, retryDoc, canRetry, removeDoc, toggleExtract, editExtract, acceptAllExtracts, notify,
    writeRequest, derivedFor, derivedAll, saveDerived, dropDerived, createPiece, carryReel, setPieceExamples, setPieceOmit, setPieceOverride, previewPrompt, addManualPiece, deletePiece, regeneratePiece, updatePiece, submitPiece, requestExecution, setExecutionState, attachDeliverable, approvePiece, returnPiece, schedulePiece, editRow, pieceById,
    switchBrand, createBrand,
    sync: sync.info,
    syncRetry: sync.retry,
    syncAcceptImport: sync.acceptImport,
    syncDeclineImport: sync.declineImport,
    syncTakeServer: sync.takeServer,
    syncKeepMine: sync.keepMine,
  }

  // A signed-in workspace opens from the server once per load. The wait is
  // short and the shell stays; if the server cannot be reached the screens
  // open from this device instead.
  if (session.signedIn && !sync.booted) {
    return (
      <div className="sync-boot" role="status">
        <span className="sync-boot-mark" aria-hidden="true" />
        <p>{tr('نجلب مساحة عملك من السيرفر…')}</p>
      </div>
    )
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useBrandData() {
  const store = useContext(Ctx)
  if (!store) throw new Error('useBrandData must be used inside BrandDataProvider')
  return store
}
