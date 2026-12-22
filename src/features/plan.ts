// The plan an account works under, and what it has used of it.
//
// Nothing in this file is a number of its own: the catalogue is the same one
// the landing page prices (`plansByTab.platform` in ./pricing), so a plan's
// monthly piece allowance is exactly the «منشورات شهريًا» row the visitor
// read before signing up. A plan whose row is not a number («30+») carries no
// hard cap here rather than a number invented to make the maths work.

import { formatMarketPrice, plansByTab, type Plan } from './pricing'

export type AppPlan = {
  id: string
  label: string
  /** Pieces allowed per calendar month, or null when the catalogue says «30+». */
  limit: number | null
  /** The catalogue's own wording for the volume row. */
  volume: string
  /** The price line, in the market the account is priced in. */
  price: string
}

const PRICED_IN = 'eg' as const

export const APP_PLANS: AppPlan[] = plansByTab.platform.map((plan: Plan) => {
  const posts = plan.features.posts
  return {
    id: plan.id,
    label: plan.label,
    limit: typeof posts === 'number' ? posts : null,
    volume: typeof posts === 'number' ? `${posts}` : String(posts),
    price: formatMarketPrice(plan.prices[PRICED_IN], PRICED_IN),
  }
})

/** Every account starts on the entry plan of the catalogue. */
export const DEFAULT_PLAN_ID = APP_PLANS[0].id

export const planById = (id?: string | null): AppPlan =>
  APP_PLANS.find(plan => plan.id === id) ?? APP_PLANS[0]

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

export function usageOf(pieces: { createdAt: string }[], plan: AppPlan): PlanUsage {
  const used = piecesThisMonth(pieces)
  if (plan.limit === null) {
    return { used, limit: null, remaining: null, percentUsed: 0, percentAvailable: 100, reached: false }
  }
  const limit = Math.max(0, plan.limit)
  const remaining = Math.max(0, limit - used)
  const percentUsed = limit === 0 ? 100 : Math.min(100, Math.round((used / limit) * 100))
  return { used, limit, remaining, percentUsed, percentAvailable: 100 - percentUsed, reached: remaining === 0 }
}
