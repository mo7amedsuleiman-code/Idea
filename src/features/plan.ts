// The plan an account works under, and what it has used of it.
//
// Nothing in this file is a number of its own: the catalogue is the same one
// the landing page prices (`plansByTab.platform` in ./pricing), so a plan's
// monthly piece allowance is exactly the «منشورات شهريًا» row the visitor
// read before signing up. A plan whose row is not a number («30+») carries no
// hard cap here rather than a number invented to make the maths work.

import { formatMarketPrice, plansByTab, type Plan, type PlanTabId } from './pricing'
import { PRODUCT } from '../data/product'

export type ExecutionKind = 'design' | 'motion' | 'publish' | 'edit'

/**
 * What a plan includes of each execution kind:
 *  - a number: that many requests a month,
 *  - 'open': included with no monthly cap,
 *  - null: not part of this plan, so the request is not offered at all.
 */
export type ExecutionAllowance = { design: number | 'open' | null; motion: number | 'open' | null; publish: 'open' | null; edit: 'open' | null }

export type AppPlan = {
  id: string
  label: string
  /** Pieces allowed per calendar month, or null when the catalogue says «30+». */
  limit: number | null
  /** The catalogue's own wording for the volume row. */
  volume: string
  /** The price line, in the market the account is priced in. */
  price: string
  /** Which catalogue tab the plan sits on. */
  tab: PlanTabId
  /** «المنصة + تنفيذ كامل»: the team does the design, motion and publishing. */
  managed: boolean
  execution: ExecutionAllowance
}

const PRICED_IN = 'eg' as const

// سطر التنفيذ في الباقة: عدد التصميمات، عدد المونتاج، والنشر.
// النشر جزء من باقات «تنفيذ كامل» بلا حد، ومش ضمن باقات المنصة.
const executionOf = (plan: Plan, tab: PlanTabId): ExecutionAllowance => ({
  // الحدود فتحت بقرار المالك: التصميم والمونتاج موجودين في الباقة اللي فيها
  // سطرهم، ومن غير سقف شهري. الكوتة الوحيدة اللي بتوقف الشغل هي كوتة المحرك.
  design: plan.features.designs != null ? 'open' : null,
  motion: plan.features.reels != null ? 'open' : null,
  publish: tab === 'managed' ? 'open' : null,
  // طلب التعديل مفتوح لكل الباقات: هو الطريق اللي العميل بيقول منه «عايز حد
  // يظبط لي ده»، وتقييده كان هيمنع الطلب نفسه.
  edit: 'open',
})

const toAppPlan = (plan: Plan, tab: PlanTabId): AppPlan => {
  const posts = plan.features.posts
  return {
    id: plan.id,
    label: plan.label,
    // الحد الأعلى للمنشورات اتفتح: مفيش سقف على أي باقة، والسقف الوحيد هو
    // كوتة المحرك نفسها. الكتالوج لسه بيقول رقمه في صفحة الأسعار، والرقم ده
    // بقى وصف للباقة مش حد بيتفرض.
    limit: null,
    volume: typeof posts === 'number' ? `${posts}` : String(posts),
    // السعر بيتحسب وقت العرض مش وقت تحميل الموديول: الإنجليزية بتحط الكود قبل
    // الرقم (EGP 2,500)، والعربي بيحط «ج.م» بعده — فلازم اللغة تكون معروفة.
    get price() { return formatMarketPrice(plan.prices[PRICED_IN], PRICED_IN) },
    tab,
    managed: tab === 'managed',
    execution: executionOf(plan, tab),
  }
}

/** باقات المنصة: اللي شاشة الاشتراك بتعرضها للطلب الذاتي. */
export const APP_PLANS: AppPlan[] = plansByTab.platform.map((plan: Plan) => toAppPlan(plan, 'platform'))
/** باقات «المنصة + تنفيذ كامل»: الفريق بيبيعها ويفعّلها، والتطبيق بيعرضها وبيقيّد بيها. */
export const MANAGED_PLANS: AppPlan[] = plansByTab.managed.map((plan: Plan) => toAppPlan(plan, 'managed'))
export const ALL_PLANS: AppPlan[] = [...APP_PLANS, ...MANAGED_PLANS]

/** Every account starts on the entry plan of the catalogue. */
export const DEFAULT_PLAN_ID = APP_PLANS[0].id

export const planById = (id?: string | null): AppPlan =>
  ALL_PLANS.find(plan => plan.id === id) ?? APP_PLANS[0]

/**
 * اسم الباقة لو موجودة في الكتالوج، وnull لو مش موجودة.
 * الشاشات بتستخدمها عشان ما تعرضش id خام للشخص لو الباقة اتشالت من الكتالوج.
 */
export const planName = (id?: string | null): string | null =>
  ALL_PLANS.find(plan => plan.id === id)?.label ?? null

/** الاسم اللي بيتقال لما الباقة مش في الكتالوج خالص. */
export const UNKNOWN_PLAN_LABEL = 'باقة غير معروفة'

export const isManagedPlan = (id?: string | null): boolean =>
  MANAGED_PLANS.some(plan => plan.id === id)

/**
 * شارة حساب «المنصة + تنفيذ كامل». الكلمة في مكان واحد: الشارة في الهيدر وفي
 * قايمة الحسابات عند الأدمن، والسطر اللي تحتها في مكان اللي فيه مساحة،
 * كلهم بيقروا من هنا.
 */
export const MANAGED_BADGE_LABEL = 'باقة التنفيذ الكامل'
export const MANAGED_BADGE_NOTE = `يراجعها فريق ${PRODUCT.name} وتصلك جاهزة للتسليم`

export type PlanUsage = {
  used: number
  limit: number | null
  /** Pieces left this month; null when the plan has no cap. */
  remaining: number | null
  /** Share of the allowance already used, 0-100. */
  percentUsed: number
  /** Share still available, 0-100: starts at 100 and falls with each piece. */
  percentAvailable: number
  /** True when the plan has a cap and this month has reached it. */
  reached: boolean
}

const monthOf = (iso: string) => {
  const date = new Date(iso)
  return `${date.getFullYear()}-${date.getMonth()}`
}

/** Pieces created in the current calendar month: the allowance's own period. */
export function piecesThisMonth(pieces: { createdAt: string }[]): number {
  const now = monthOf(new Date().toISOString())
  return pieces.filter(piece => monthOf(piece.createdAt) === now).length
}

/**
 * استثناء الأدمن على حد الشهر: حد مخصص لمساحة بعينها، ووقت تصفير العدّ.
 * الاتنين null = مفيش استثناء، والمساحة ماشية على حد باقتها.
 * الحد المخصص بيكسب على رقم الباقة، والتصفير بيخلّي القطع اللي قبله ما تتعدّش.
 */
export type PostLimitOverride = { limit?: number | null; resetAt?: string | null }

export function usageOf(pieces: { createdAt: string }[], plan: AppPlan, override?: PostLimitOverride): PlanUsage {
  const resetMs = override?.resetAt ? Date.parse(override.resetAt) : NaN
  const nowKey = monthOf(new Date().toISOString())
  const used = pieces.filter(piece => {
    if (monthOf(piece.createdAt) !== nowKey) return false
    if (!Number.isFinite(resetMs)) return true
    const at = Date.parse(piece.createdAt)
    return Number.isFinite(at) ? at >= resetMs : true
  }).length
  const limit = typeof override?.limit === 'number' ? Math.max(0, Math.trunc(override.limit)) : plan.limit
  if (limit === null) {
    return { used, limit: null, remaining: null, percentUsed: 0, percentAvailable: 100, reached: false }
  }
  const capped = Math.max(0, limit)
  const remaining = Math.max(0, capped - used)
  const percentUsed = capped === 0 ? 100 : Math.min(100, Math.round((used / capped) * 100))
  return { used, limit: capped, remaining, percentUsed, percentAvailable: 100 - percentUsed, reached: remaining === 0 }
}

/* ------------------------------ طلبات التنفيذ ------------------------------ */

export type ExecutionLeft = {
  kind: ExecutionKind
  /** الحد الشهري، أو 'open'، أو null لو النوع مش ضمن الباقة. */
  limit: number | 'open' | null
  used: number
  /** الباقي هذا الشهر: رقم، أو null لو مش ضمن الباقة أو بلا حد. */
  remaining: number | null
  /** تقدر تطلب النوع ده الآن؟ */
  canRequest: boolean
}

/** طلبات التنفيذ المحسوبة من المنشورات نفسها: النوع والتاريخ، من غير عدّاد منفصل. */
export function executionUsedThisMonth(
  pieces: { execution?: { type: ExecutionKind; at: string } | null }[],
  kind: ExecutionKind,
  now: Date = new Date(),
): number {
  const month = monthOf(now.toISOString())
  return pieces.filter(piece => piece.execution && piece.execution.type === kind && monthOf(piece.execution.at) === month).length
}

export function executionLeft(
  plan: AppPlan,
  pieces: { execution?: { type: ExecutionKind; at: string } | null }[],
  kind: ExecutionKind,
  now: Date = new Date(),
): ExecutionLeft {
  const limit = plan.execution[kind]
  const used = executionUsedThisMonth(pieces, kind, now)
  if (limit === null) return { kind, limit: null, used, remaining: null, canRequest: false }
  if (limit === 'open') return { kind, limit: 'open', used, remaining: null, canRequest: true }
  const remaining = Math.max(0, limit - used)
  return { kind, limit, used, remaining, canRequest: remaining > 0 }
}

/** ملخّص الباقة لسطر واحد في الشاشة: «متبقي ٣ من ١٢ طلب تصميم هذا الشهر». */
export function executionLeftLabel(left: ExecutionLeft): string {
  if (left.limit === null) return 'مش ضمن الباقة'
  if (left.limit === 'open') return 'بلا حد'
  return `متبقي ${left.remaining} من ${left.limit} هذا الشهر`
}
