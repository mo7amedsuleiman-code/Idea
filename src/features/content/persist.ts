// Versioned local persistence for the workspace store.
//
// The envelope carries a shape version so a later change to the data model can
// migrate what the user already entered instead of dropping it. Anything this
// build cannot understand is copied aside under a backup key before the store
// writes again, so an older or newer payload is never silently destroyed.

import {
  DEFAULT_STYLE,
  auditLog as seedAudit,
  discoveryDocs as seedDocs,
  discoveryQuestions as seedQuestions,
  dnaFields as seedFields,
  dnaVersions as seedVersions,
  extractedFields as seedExtracts,
  markets as seedMarkets,
  writingProfiles as seedProfiles,
  type AuditEntry,
  type DiscoveryDoc,
  type DiscoveryQuestion,
  type DnaField,
  type DnaVersion,
  type ExtractedField,
  type Market,
  type SegmentIdea,
  normaliseProfile,
  dialectCodeOf,
  type WritingProfile,
} from '../../data/brand'
import type { ContentPiece } from '../../data/content'
import { DEFAULT_PLAN_ID } from '../plan'
import { EMPTY_PROFILE, type BrandProfile } from '../brand/profile'

export const STORE_KEY = 'siyaq.workspace'

// مفتاح الكاش بيتبع البراند: كل مساحة عمل ليها نسختها المحلية، فمستند براند
// ما ينفعش يتقدّم تحت معرّف براند تاني. من غير براند (وضع محلي) بيفضل المفتاح
// القديم زي ما هو.
let cacheOwner: string | null = null

export function setCacheOwner(workspaceId: string | null | undefined): void {
  cacheOwner = workspaceId && String(workspaceId).trim() ? String(workspaceId).trim() : null
}

export const cacheKeyFor = (workspaceId?: string | null): string => {
  const id = workspaceId && String(workspaceId).trim() ? String(workspaceId).trim() : cacheOwner
  return id ? `${STORE_KEY}.${id}` : STORE_KEY
}
export const STORE_VERSION = 9

// A copy of whatever the browser held before it was moved into an account.
// Written once, never read by the app, so a move can always be undone by hand.
export const IMPORT_BACKUP_KEY = 'siyaq.workspace.pre-account'

// Which workspace the copy in this browser belongs to. The cache is one key on
// one device, so without this a second account signing in on the same browser
// would inherit — and upload — the first account's work. Written whenever this
// build syncs a workspace; read before any local copy is trusted.
export const OWNER_KEY = 'siyaq.workspace.owner'

// الباقة المفعّلة على الحساب، زي ما السيرفر قالها آخر مرة. الهيدر بره مزوّد
// البيانات، فبيقراها من هنا بدل ما يعرض باقة المستند كأنها مفعّلة.
export const ACTIVE_PLAN_KEY = 'siyaq.plan.active.v1'

export function readActivePlan(): string | null | undefined {
  try {
    const raw = localStorage.getItem(ACTIVE_PLAN_KEY)
    if (raw === null) return undefined
    return raw.trim() ? raw.trim() : null
  } catch { return undefined }
}

export function writeActivePlan(planId: string | null): void {
  try {
    if (planId) localStorage.setItem(ACTIVE_PLAN_KEY, planId)
    else localStorage.setItem(ACTIVE_PLAN_KEY, '')
  } catch { /* blocked */ }
}

export function readOwner(): string | null {
  try {
    const value = localStorage.getItem(OWNER_KEY)
    return value && value.trim() ? value.trim() : null
  } catch { return null }
}

export function writeOwner(workspaceId: string): void {
  try { localStorage.setItem(OWNER_KEY, workspaceId) } catch { /* storage blocked */ }
}

// The shape a browser holds before anyone types anything: the seed, run through
// the same defaults every stored copy gets.
export function seedShape(): StoredShape {
  return withDefaults({})
}

export interface StoredShape {
  /** The plan this workspace works under; its id names an entry in ../plan. */
  planId: string
  /** Whether this person works in marketing: the only thing that decides
   *  whether framework names are shown to them. Off unless they say so. */
  marketingExpert: boolean
  /** The brand's own logo and account links. */
  profile: BrandProfile
  /** سوق المساحة: السوق اللي الاستوديو بيفتح عليه ونمط الكتابة بيتبع لهجته.
   *  فاضي = المساحة ما اختارتش سوقها بعد، والاستوديو ياخد أول سوق زي الأول. */
  marketId?: string
  fields: DnaField[]
  baseline: Record<string, string>
  versions: DnaVersion[]
  audit: AuditEntry[]
  profiles: WritingProfile[]
  markets: Market[]
  questions: DiscoveryQuestion[]
  docs: DiscoveryDoc[]
  extracts: ExtractedField[]
  /** اقتراحات شرائح الجمهور اللي لسه ما دخلتش الهوية: بتتحفظ عشان ما تضيعش
   *  لو الصفحة اتعملت من جديد قبل ما الشخص يراجعها. */
  segmentIdeas: SegmentIdea[]
  pieces: ContentPiece[]
  /** الأشكال المولّدة من تفريغ (كاروسيل/بوستات/مقال)، مفتاحها رقم التفريغ.
   *  بتتحفظ مع مساحة العمل عشان ما تتولّدش تاني لما ترجع للتفريغ. */
  derived?: Record<string, Record<string, unknown>>
}

// Each entry migrates version N to N+1, so a shape change ships as one small
// function instead of a data reset.
//
// 1 -> 2: writing profiles gained an executable `style`, markets gained
// `phrases` and `avoid`. Anything the user edited is kept; only the new fields
// are filled, from the seed where it has them.
const migrations: Record<number, (data: Record<string, unknown>) => Record<string, unknown>> = {
  // 8 -> 9: أسماء زرعها إصدار قديم في سجل الهوية والنشاط (اسم مالك تجريبي،
  // مش اسم صاحب المساحة). الحركة نفسها كانت حركة صاحب المساحة — الاسم بس هو
  // اللي كان مزروعًا — فالسجل بيسمّيه «أنت» بدل ما ينسب شغله لحد تاني.
  8: (data) => {
    const planted = ['سارة العتيبي', 'نورة القحطاني', 'أحمد فتحي']
    const real = (name: unknown) => (typeof name === 'string' && planted.includes(name.trim()) ? 'أنت' : name)
    const versions = Array.isArray(data.versions)
      ? (data.versions as DnaVersion[]).map(version => ({ ...version, author: real(version.author) as string }))
      : data.versions
    const audit = Array.isArray(data.audit)
      ? (data.audit as AuditEntry[]).map(entry => ({ ...entry, actor: real(entry.actor) as string }))
      : data.audit
    return { ...data, versions, audit }
  },
  // 7 -> 8: the workspace remembers its own market. مساحة قديمة بتاخد السوق من
  // النمط اللي اتربط بسوق، وإلا من لهجة نمط من أنماطها؛ ولو مفيش، بتفضل فاضية
  // والاستوديو ياخد أول سوق زي ما كان.
  7: (data) => ({ ...data, marketId: deriveMarketId(data) }),
  // 6 -> 7: the workspace remembers whether its person is marketing-trained.
  // Anything stored before it existed is «غير متخصص», which shows no framework.
  6: (data) => ({ ...data, marketingExpert: data.marketingExpert === true }),
  // 5 -> 6: a workspace carries the brand's profile. A workspace from before it
  // starts empty, and the screens show the empty state until it is filled.
  5: (data) => ({
    ...data,
    profile: data.profile && typeof data.profile === 'object' ? data.profile : { ...EMPTY_PROFILE, links: {} },
  }),
  // 4 -> 5: a workspace carries the plan it works under. Anything stored before
  // plans existed starts on the catalogue's entry plan.
  4: (data) => ({ ...data, planId: typeof data.planId === 'string' ? data.planId : DEFAULT_PLAN_ID }),
  1: (data) => {
    const profiles = Array.isArray(data.profiles)
      ? (data.profiles as WritingProfile[]).map(profile => ({
          ...profile,
          style: profile.style ?? seedProfiles.find(seed => seed.id === profile.id)?.style ?? DEFAULT_STYLE,
        }))
      : data.profiles
    const markets = Array.isArray(data.markets)
      ? (data.markets as Market[]).map(market => ({
          ...market,
          phrases: market.phrases ?? seedMarkets.find(seed => seed.id === market.id)?.phrases ?? [],
          avoid: market.avoid ?? seedMarkets.find(seed => seed.id === market.id)?.avoid ?? [],
        }))
      : data.markets
    return { ...data, profiles, markets }
  },
  // 2 -> 3: the style gained `order` and `depth`. Same rule: fill the new
  // fields, keep every axis the user already set.
  // 3 -> 4: a piece records which engine wrote it and what each shelf did.
  // Old pieces were all assembler output, and they say so.
  3: (data) => {
    const pieces = Array.isArray(data.pieces)
      ? (data.pieces as Record<string, unknown>[]).map(piece => ({
          ...piece,
          engine: piece.engine ?? 'assembler',
          engineNote: piece.engineNote ?? 'كُتبت قبل تشغيل المحرك، بقواعد التطبيق.',
          shelves: piece.shelves ?? [],
        }))
      : data.pieces
    return { ...data, pieces }
  },
  2: (data) => {
    const profiles = Array.isArray(data.profiles)
      ? (data.profiles as WritingProfile[]).map(profile => ({
          ...profile,
          style: { ...DEFAULT_STYLE, ...(profile.style ?? {}), ...pickOrder(profile) },
        }))
      : data.profiles
    return { ...data, profiles }
  },
}

// A profile stored before order/depth existed gets the seed's values for the
// axes it never had, and keeps every axis it did.
const pickOrder = (profile: WritingProfile) => {
  const seed = seedProfiles.find(item => item.id === profile.id)?.style
  return {
    order: profile.style?.order ?? seed?.order ?? DEFAULT_STYLE.order,
    depth: profile.style?.depth ?? seed?.depth ?? DEFAULT_STYLE.depth,
  }
}

const byId = <T extends { id: string }>(seed: T[], stored: T[] | undefined): T[] => {
  if (!Array.isArray(stored) || !stored.length) return seed
  const map = new Map(stored.map(item => [item.id, item]))
  const merged = seed.map(item => map.get(item.id) ?? item)
  const extra = stored.filter(item => !seed.some(s => s.id === item.id))
  return [...merged, ...extra]
}

const valuesOf = (fields: DnaField[]): Record<string, string> =>
  Object.fromEntries(fields.map(f => [f.id, f.value]))

// سوق المساحة من اللي متخزّن: النمط المربوط بسوق الأول، وبعده لهجة أي نمط.
// مش بنخترع سوق: اللي مالوش دليل بيفضل فاضي.
export const deriveMarketId = (data: Partial<StoredShape>): string => {
  const profiles = Array.isArray(data.profiles) ? (data.profiles as WritingProfile[]) : []
  const markets = Array.isArray(data.markets) && data.markets.length ? (data.markets as Market[]) : seedMarkets
  const linked = profiles.find(profile => profile.marketId && profile.marketId !== 'all'
    && markets.some(market => market.id === profile.marketId))
  if (linked?.marketId) return linked.marketId
  for (const profile of profiles) {
    const code = dialectCodeOf(profile.dialect)
    if (code && markets.some(market => market.id === code)) return code
  }
  return ''
}

function withDefaults(data: Partial<StoredShape>): StoredShape {
  const fields = byId(seedFields, data.fields)
  const marketId = typeof data.marketId === 'string' ? data.marketId : deriveMarketId(data)
  const storedMarkets = byId(seedMarkets, data.markets)
  const baseline = data.baseline && typeof data.baseline === 'object'
    ? { ...valuesOf(seedFields), ...data.baseline }
    : valuesOf(fields)
  return {
    planId: typeof data.planId === 'string' ? data.planId : DEFAULT_PLAN_ID,
    marketingExpert: data.marketingExpert === true,
    profile: data.profile && typeof data.profile === 'object'
      ? { ...(data.profile as BrandProfile), links: (data.profile as BrandProfile).links ?? {} }
      : { ...EMPTY_PROFILE, links: {} },
    marketId,
    fields,
    baseline,
    versions: byId(seedVersions, data.versions),
    audit: byId(seedAudit, data.audit),
    // الأنماط مش زي بيانات العرض: لو المستخدم حذف نمط، مينفعش يرجع لوحده عند
    // إعادة التحميل. المخزَّن هو الحقيقة، حتى لو فاضي.
    profiles: (Array.isArray(data.profiles) ? (data.profiles as WritingProfile[]) : seedProfiles).map(normaliseProfile),
    markets: storedMarkets,
    questions: byId(seedQuestions, data.questions),
    docs: byId(seedDocs, data.docs),
    extracts: byId(seedExtracts, data.extracts),
    segmentIdeas: Array.isArray(data.segmentIdeas) ? (data.segmentIdeas as SegmentIdea[]) : [],
    derived: data.derived && typeof data.derived === 'object' && !Array.isArray(data.derived)
      ? (data.derived as Record<string, Record<string, unknown>>)
      : {},
    // «معتمد» اتقسم لـ«قيد التنفيذ» و«منشور»: أي قطعة محفوظة بالحالة القديمة
    // بتتقرأ كـ«قيد التنفيذ»، فالبيانات القديمة ماتضيعش ومفيش قاموسين.
    pieces: Array.isArray(data.pieces)
      ? (data.pieces as ContentPiece[]).map(piece => {
          if (!piece) return piece
          const next = (piece as { status?: string }).status === 'approved'
            ? { ...piece, status: 'in_progress' as const }
            : piece
          // المحتوى المستورد كان بياخد أول سوق في القايمة من غير ما حد يختاره
          // (الفورم ما كانش فيه حقل سوق). اللي اتسجّل كده — من غير علامة اختيار
          // — بيتصحّح لسوق المساحة عند التحميل. اللي اتاختار بنفسه ما بيتلمسش.
          if (next.origin === 'manual' && !next.marketPicked && marketId && next.marketId !== marketId) {
            const market = storedMarkets.find(m => m.id === marketId)
            if (market) return { ...next, marketId: market.id, marketName: market.name }
          }
          return next
        })
      : [],
  }
}

const backup = (version: number, raw: string) => {
  try { localStorage.setItem(`${cacheKeyFor()}.backup.v${version}`, raw) } catch { /* storage full or blocked */ }
}

/** الباقة المحفوظة في مساحة العمل: للشاشات اللي بره مزوّد البيانات (الهيدر). */
export function readStoredPlanId(): string {
  try {
    const shape = loadStore()
    return shape?.planId ?? DEFAULT_PLAN_ID
  } catch { return DEFAULT_PLAN_ID }
}

export function loadStore(): StoredShape | null {
  try {
    let raw = localStorage.getItem(cacheKeyFor())
    // نسخة من قبل تعدد البراندات: بترحّل لمفتاح براندها بس لو مالكها هو نفس
    // البراند المفتوح دلوقتي. غير كده ما تتقراش خالص.
    if (!raw && cacheOwner) {
      const legacy = localStorage.getItem(STORE_KEY)
      if (legacy && readOwner() === cacheOwner) {
        try { localStorage.setItem(cacheKeyFor(), legacy) } catch { /* blocked */ }
        raw = legacy
      }
    }
    if (!raw) return null
    const envelope = JSON.parse(raw) as { v?: number; data?: Partial<StoredShape> }
    if (!envelope || typeof envelope.v !== 'number' || !envelope.data) return null
    if (envelope.v > STORE_VERSION) { backup(envelope.v, raw); return null }
    let version = envelope.v
    let data = envelope.data as Record<string, unknown>
    while (version < STORE_VERSION) {
      const migrate = migrations[version]
      if (!migrate) { backup(version, raw); return null }
      data = migrate(data)
      version += 1
    }
    return withDefaults(data as Partial<StoredShape>)
  } catch {
    return null
  }
}

export interface Envelope {
  v: number
  savedAt: string
  data: StoredShape
}

// Writes the local cache and hands back exactly what it wrote, so the copy that
// goes to the server is byte-for-byte the copy on disk. `savedAt` can be passed
// in when the payload came from the server and should keep the server's stamp.
export function saveStore(shape: StoredShape, savedAt?: string): Envelope {
  const envelope: Envelope = { v: STORE_VERSION, savedAt: savedAt ?? new Date().toISOString(), data: shape }
  try {
    localStorage.setItem(cacheKeyFor(), JSON.stringify(envelope))
  } catch { /* storage full or blocked: the session keeps working in memory */ }
  return envelope
}

// The shape inside an envelope that came from somewhere else (the server), run
// through the same migrations as the local one. Null when it cannot be read.
export function shapeFromEnvelope(value: unknown): StoredShape | null {
  if (!value || typeof value !== 'object') return null
  const envelope = value as { v?: unknown; data?: unknown }
  if (typeof envelope.v !== 'number' || !envelope.data || typeof envelope.data !== 'object') return null
  if (envelope.v > STORE_VERSION) return null
  let version = envelope.v
  let data = envelope.data as Record<string, unknown>
  while (version < STORE_VERSION) {
    const migrate = migrations[version]
    if (!migrate) return null
    data = migrate(data)
    version += 1
  }
  return withDefaults(data as Partial<StoredShape>)
}

// The local cache as a whole envelope, or null when this browser has nothing.
export function readEnvelope(): Envelope | null {
  const shape = loadStore()
  if (!shape) return null
  let savedAt = new Date().toISOString()
  try {
    const raw = localStorage.getItem(cacheKeyFor())
    const parsed = raw ? (JSON.parse(raw) as { savedAt?: unknown }) : null
    if (parsed && typeof parsed.savedAt === 'string') savedAt = parsed.savedAt
  } catch { /* keep the fresh stamp */ }
  return { v: STORE_VERSION, savedAt, data: shape }
}

// Replace the local cache with a payload that came from the server.
export function cacheEnvelope(remote: { savedAt?: unknown; data?: unknown }): void {
  const shape = shapeFromEnvelope(remote)
  if (!shape) return
  const savedAt = typeof remote.savedAt === 'string' ? remote.savedAt : new Date().toISOString()
  try { localStorage.setItem(cacheKeyFor(), JSON.stringify({ v: STORE_VERSION, savedAt, data: shape })) } catch { /* blocked */ }
}

// Keep the pre-account copy before anything is moved or replaced.
export function backupLocalRaw(): boolean {
  try {
    const raw = localStorage.getItem(cacheKeyFor())
    if (!raw) return false
    localStorage.setItem(IMPORT_BACKUP_KEY, raw)
    return true
  } catch { return false }
}

// Whether a stored workspace holds anything a person typed. A visitor who only
// opened the app leaves a payload identical to the seed, and that is not work.
const SEED_JSON = JSON.stringify(withDefaults({}))

export function hasUserWork(shape: StoredShape): boolean {
  return JSON.stringify(shape) !== SEED_JSON
}

export function piecesIn(shape: StoredShape): number {
  return Array.isArray(shape.pieces) ? shape.pieces.length : 0
}

export function storedAt(): string | null {
  try {
    const raw = localStorage.getItem(cacheKeyFor())
    if (!raw) return null
    const envelope = JSON.parse(raw) as { savedAt?: string }
    return envelope.savedAt ?? null
  } catch {
    return null
  }
}
