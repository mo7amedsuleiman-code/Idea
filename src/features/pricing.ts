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

/* ------------------------------------------------------------------ *
 * The landing page's plans (استراتيجية التسعير).
 *
 * A price belongs to a market, never to a card: each plan carries one
 * price per market, and the page reads the price for the market the
 * visitor picked in الأسواق. Egypt is priced in EGP, every other market
 * in USD. Change a number here and the card follows.
 * ------------------------------------------------------------------ */

export type MarketId = 'eg' | 'gulf'

/** `after` prints the symbol after the number (ج.م), otherwise before ($). */
export const marketCurrencies: Record<MarketId, { code: string; symbol: string; after: boolean }> = {
  eg: { code: 'EGP', symbol: 'ج.م', after: true },
  gulf: { code: 'USD', symbol: '$', after: false },
}

export type Cadence = 'once' | 'monthly' | 'monthly-ads'

export type PlanPrice = {
  amount: number
  /** Prints «من» before the amount: a starting price, not a fixed one. */
  from?: boolean
  cadence: Cadence
}

export type Plan = {
  id: string
  label: string
  /** The pill beside the label, when a card needs one. */
  tag?: string
  features: string[]
  recommended?: boolean
  prices: Record<MarketId, PlanPrice>
}

/**
 * The ladder is the review axis, not post count: each step adds what سياق
 * does for the brand, from a workspace you run yourself to review and then
 * publishing. Volume belongs inside a bullet, never in a title.
 */
export const plans: Plan[] = [
  {
    id: 'self',
    label: 'سياق ذاتي',
    features: ['مساحة عمل لعلامتك ومعجمها', 'اختيار نبرة السوق وتطبيقها على كل نص', 'أنت تراجع وتعتمد وتنشر'],
    prices: { eg: { amount: 1500, from: true, cadence: 'monthly' }, gulf: { amount: 84, cadence: 'monthly' } },
  },
  {
    id: 'review',
    label: 'سياق بمراجعة',
    recommended: true,
    features: ['كل اللي في الذاتي', 'مراجعة سياق لكل نص قبل الاعتماد: اللهجة والنبرة وقواعد المنع', 'جولة تعديل واحدة'],
    prices: { eg: { amount: 3500, from: true, cadence: 'monthly' }, gulf: { amount: 180, cadence: 'monthly' } },
  },
  {
    id: 'publish',
    label: 'سياق بمراجعة ونشر',
    features: ['كل اللي في بمراجعة', 'تقويم محتوى شهري وجدولة ونشر', 'جلستا مراجعة شهريًا'],
    prices: { eg: { amount: 7000, from: true, cadence: 'monthly' }, gulf: { amount: 320, cadence: 'monthly' } },
  },
]

export type IdentityOption = { id: string; title: string; note: string; prices: Record<MarketId, PlanPrice> }

/** Building the brand identity: do it yourself, or have it built. */
export const identityOptions: IdentityOption[] = [
  {
    id: 'diy',
    title: 'ابنِ هويتك بنفسك',
    note: 'تدخل مساحة العمل، تملأ ملف العلامة، وتختار معجم السوق ونبرتك.',
    prices: { eg: { amount: 0, cadence: 'once' }, gulf: { amount: 0, cadence: 'once' } },
  },
  {
    id: 'dfy',
    title: 'نبنيها لك',
    note: 'جلسة اكتشاف، تحليل منافسين، بناء المعجم وقواعد المنع والنبرة، وتفعيل أول قالب محتوى. مجانًا مع اشتراك ربع سنوي أو سنوي في بمراجعة أو بمراجعة ونشر.',
    prices: { eg: { amount: 3500, from: true, cadence: 'once' }, gulf: { amount: 300, cadence: 'once' } },
  },
]

/** Add-ons are priced for Egypt in the strategy; the document gives no USD set. */
export const addOns: { label: string; amount: number; monthly?: boolean; note?: string }[] = [
  { label: 'تصميمات إضافية', amount: 2000, monthly: true },
  { label: 'باقة 4 ريلز', amount: 2500 },
  { label: 'إدارة حملات', amount: 3000, monthly: true, note: 'أو 10–15% من ميزانية الإعلان' },
]

export const cadenceLabel: Record<Cadence, string> = {
  once: 'مرة واحدة',
  monthly: 'شهريًا',
  'monthly-ads': 'شهريًا + نسبة الإعلانات',
}

/** `من 1,500 ج.م` for Egypt, `$84` for the Gulf and the rest of the world. */
export function formatMarketPrice(price: PlanPrice, market: MarketId): string {
  if (price.amount === 0) return 'مجانًا'
  const currency = marketCurrencies[market]
  const body = price.amount.toLocaleString('en-US')
  const money = currency.after ? `${body} ${currency.symbol}` : `${currency.symbol}${body}`
  return price.from ? `من ${money}` : money
}

/**
 * The add-ons line. Egypt shows the figures from `addOns`; outside Egypt the
 * strategy prices these only in EGP, so no USD figure is invented: the line
 * says what is offered and that it is priced with the client.
 */
export function addOnsLine(market: MarketId): string {
  return market === 'eg'
    ? `إضافات: ${addOnsSentence()}`
    : 'إضافات: تصميمات وريلز وإدارة حملات، بنعملها معاك بسعرها.'
}

/** One sentence for the add-ons line, built from `addOns` above. */
export function addOnsSentence(): string {
  const parts = addOns.map(a => {
    const price = formatMarketPrice({ amount: a.amount, from: true, cadence: a.monthly ? 'monthly' : 'once' }, 'eg')
    return `${a.label} ${price}${a.monthly ? ' شهريًا' : ''}${a.note ? ` ${a.note}` : ''}`
  })
  return `${parts.slice(0, -1).join('، ')}، و${parts[parts.length - 1]}`
}
