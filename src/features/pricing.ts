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
  /** Omitted when the price carries no period, e.g. a pack of reels. */
  cadence?: Cadence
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
 * The ladder: each card adds exactly one thing to the card before it, so the
 * first bullet of every card from the second on is «كل ما في <الباقة السابقة>».
 * Names are samples the author will rename; no card carries the word «سياق».
 */
export const plans: Plan[] = [
  {
    id: 'start',
    label: 'باقة البداية',
    features: ['12 منشورًا شهريًا', 'تطبيق معجم علامتك ونبرة سوقك', 'أنت تراجع وتعتمد وتنشر'],
    prices: { eg: { amount: 1500, from: true, cadence: 'monthly' }, gulf: { amount: 84, cadence: 'monthly' } },
  },
  {
    id: 'growth',
    label: 'باقة النمو',
    recommended: true,
    features: ['كل ما في البداية', 'مراجعة سياق لكل نص قبل الاعتماد: اللهجة والنبرة وقواعد المنع'],
    prices: { eg: { amount: 3500, from: true, cadence: 'monthly' }, gulf: { amount: 180, cadence: 'monthly' } },
  },
  {
    id: 'pro',
    label: 'باقة الاحتراف',
    features: ['كل ما في النمو', 'تقويم محتوى شهري وجدولة ونشر'],
    prices: { eg: { amount: 7000, from: true, cadence: 'monthly' }, gulf: { amount: 320, cadence: 'monthly' } },
  },
  {
    id: 'design',
    label: 'باقة التصميم',
    features: ['كل ما في الاحتراف', '12 تصميمًا شهريًا: ستاتيك وكاروسيل'],
    prices: { eg: { amount: 9500, from: true, cadence: 'monthly' }, gulf: { amount: 450, cadence: 'monthly' } },
  },
  {
    id: 'production',
    label: 'باقة الإنتاج',
    features: ['كل ما في التصميم', '4 ريلز مونتاج شهريًا مع الكابشن'],
    prices: { eg: { amount: 12000, from: true, cadence: 'monthly' }, gulf: { amount: 580, cadence: 'monthly' } },
  },
  {
    id: 'performance',
    label: 'باقة الأداء',
    features: ['كل ما في الإنتاج', 'إدارة الحملات والريتارجتنج وتقرير شهري'],
    prices: { eg: { amount: 15000, from: true, cadence: 'monthly' }, gulf: { amount: 750, cadence: 'monthly' } },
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

/**
 * The trial sprint: one-time, not a fourth rung on the ladder. It sits above
 * the cards because it is the way in, not a subscription.
 */
export const sprint = {
  title: 'سبرينت التجربة',
  line: '٥ منشورات تجريبية في ١٤ يومًا، جولة تعديل واحدة، ثم تقرر.',
  prices: { eg: { amount: 1500, from: true, cadence: 'once' }, gulf: { amount: 79, cadence: 'once' } } as Record<MarketId, PlanPrice>,
}

/**
 * Services a client can buy without a subscription. The EGP figures are the
 * strategy's; the USD figures are the author's, added so the block can be read
 * outside Egypt, and they are his to change.
 */
export type ServiceRow = {
  id: string
  label: string
  /** A second line under the label, when the service needs describing. */
  detail?: string
  /** Trails the price, the same in every market. */
  note?: string
  prices: Record<MarketId, PlanPrice>
}

export const services: ServiceRow[] = [
  {
    id: 'design',
    label: 'تصميمات جرافيك',
    prices: { eg: { amount: 2000, from: true, cadence: 'monthly' }, gulf: { amount: 150, from: true, cadence: 'monthly' } },
  },
  {
    id: 'reels',
    label: 'باقة ريلز',
    detail: '4 فيديوهات مونتاج',
    prices: { eg: { amount: 2500, from: true }, gulf: { amount: 180, from: true } },
  },
  {
    id: 'ads',
    label: 'إدارة حملات',
    note: 'أو \u206810–15%\u2069 من ميزانية الإعلان',
    prices: { eg: { amount: 3000, from: true, cadence: 'monthly' }, gulf: { amount: 200, from: true, cadence: 'monthly' } },
  },
]

export const cadenceLabel: Record<Cadence, string> = {
  once: 'مرة واحدة',
  monthly: 'شهريًا',
  'monthly-ads': 'شهريًا + نسبة الإعلانات',
}

/**
 * `من 1,500 ج.م` for Egypt, `$84` for the Gulf and the rest of the world.
 *
 * The amount is wrapped in first-strong isolates (U+2068 … U+2069) so a Latin
 * currency stays attached to its number when the string sits inside an Arabic
 * line: without them the browser renders `من $150` as `من 150$`.
 */
export function formatMarketPrice(price: PlanPrice, market: MarketId): string {
  if (price.amount === 0) return 'مجانًا'
  const currency = marketCurrencies[market]
  const body = price.amount.toLocaleString('en-US')
  const money = currency.after ? `${body} ${currency.symbol}` : `${currency.symbol}${body}`
  return price.from ? `من \u2068${money}\u2069` : `\u2068${money}\u2069`
}
