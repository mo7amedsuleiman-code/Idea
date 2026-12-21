/**
 * Every price in the product lives in this file, and nowhere else.
 *
 * What to edit, and what to leave alone:
 *  - A price: `config.tracks[...]` below. `setupPrice` is the one-off, `monthlyBase`
 *    is the flat part of the monthly fee.
 *  - A tier: add, remove or reorder entries in `tiers`. Each tier's `upToPosts` is
 *    the post count it reaches up to, and `perPostPrice` is what each post costs
 *    inside it. The last tier must have `upToPosts: null`: it is the catch-all for
 *    every post above the highest bound. Tiers are read in order, so the list must
 *    stay sorted by `upToPosts`.
 *  - A package: add, remove or rename an entry in `packageSeeds`. A package carries
 *    a label and a post count only; its price is computed from the tiers at load,
 *    so a package never holds a price of its own.
 *  - The currency: `config.currency`. The symbol is what gets printed; the code is
 *    what the amounts are in.
 *
 * Nothing else in the app should contain a price literal. If a screen needs a
 * price, it asks `priceForPosts` or reads `packages`.
 */

export type TrackId = 'done-for-you' | 'self-serve'

export type Tier = {
  /** Highest post count this tier reaches. `null` on the last tier: no ceiling. */
  upToPosts: number | null
  /** Price of one post inside this tier. */
  perPostPrice: number
}

export type Track = {
  /** One-off price charged once, not monthly. */
  setupPrice: number
  /** Flat monthly fee, charged whatever the post count is. */
  monthlyBase: number
  /** Ordered per-post tiers. The last entry must have `upToPosts: null`. */
  tiers: Tier[]
}

export type PricingConfig = {
  currency: { code: string; symbol: string }
  tracks: Record<TrackId, Track>
}

export type PackageSeed = { label: string; posts: number }
export type Package = PackageSeed & { price: number }

export const config: PricingConfig = {
  currency: { code: 'USD', symbol: '$' },
  tracks: {
    'done-for-you': {
      setupPrice: 300,
      monthlyBase: 40,
      tiers: [
        { upToPosts: 20, perPostPrice: 5.5 },
        { upToPosts: null, perPostPrice: 5 },
      ],
    },
    'self-serve': {
      setupPrice: 50,
      monthlyBase: 0,
      tiers: [
        { upToPosts: 20, perPostPrice: 3 },
        { upToPosts: null, perPostPrice: 2.5 },
      ],
    },
  },
}

// A package is a label and a post count. The price is not here: it is derived.
const packageSeeds: Record<TrackId, PackageSeed[]> = {
  'done-for-you': [
    { label: 'الباقة المبدئية', posts: 8 },
    { label: 'الباقة الصغيرة', posts: 12 },
    { label: 'الباقة الأساسية', posts: 20 },
    { label: 'الباقة الموسّعة', posts: 28 },
    { label: 'باقة النمو', posts: 40 },
  ],
  'self-serve': [
    { label: 'الباقة المبدئية', posts: 8 },
    { label: 'الباقة الصغيرة', posts: 12 },
    { label: 'الباقة الأساسية', posts: 20 },
    { label: 'الباقة الموسّعة', posts: 28 },
    { label: 'باقة النمو', posts: 40 },
  ],
}

/**
 * Monthly price for any post count: the flat base plus each post at the rate of
 * the tier it falls in. Works for any number, not just the packaged ones.
 */
export function priceForPosts(posts: number, trackId: TrackId = 'done-for-you'): number {
  const track = config.tracks[trackId]
  let left = Math.max(0, posts)
  let floor = 0
  let total = 0
  for (const tier of track.tiers) {
    const ceiling = tier.upToPosts ?? Infinity
    const inTier = Math.min(left, ceiling - floor)
    if (inTier > 0) {
      total += inTier * tier.perPostPrice
      left -= inTier
    }
    floor = ceiling
    if (left <= 0) break
  }
  return track.monthlyBase + total
}

/** Prices, computed once from the tiers above. */
export const packages: Record<TrackId, Package[]> = {
  'done-for-you': packageSeeds['done-for-you'].map(p => ({ ...p, price: priceForPosts(p.posts, 'done-for-you') })),
  'self-serve': packageSeeds['self-serve'].map(p => ({ ...p, price: priceForPosts(p.posts, 'self-serve') })),
}

/** `$150`, or `$5.50` when the amount has cents. */
export function formatPrice(amount: number): string {
  const rounded = Math.round(amount * 100) / 100
  const body = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2)
  return `${config.currency.symbol}${body}`
}
