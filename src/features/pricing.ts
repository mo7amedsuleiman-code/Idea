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

/**
 * One row of the master list: `true` when the package includes it, `false`
 * when it does not, and a number when the row is a count (posts, designs,
 * reels). Every card renders the whole list in this order, so a visitor can
 * scan down one column and compare without re-reading each card's wording.
 */
export type FeatureValue = boolean | number

export type MasterFeature = {
  id: string
  label: string
  /** The band the row sits in; rows are listed band by band, in this order. */
  group: 'الحجم' | 'العلامة والمراجعة' | 'التشغيل' | 'الإدارة والتقارير' | 'التواصل'
}

/**
 * The union of every feature the six packages offer, in scan order: volume
 * first, then the brand and review work, then operations, then management and
 * reporting, then the human touch. Labels stay short so each row holds one
 * line on a phone. Nothing is collapsed behind «والمزيد»: the whole list is
 * visible on every card.
 */
export const masterFeatures: MasterFeature[] = [
  { id: 'posts', label: 'منشورات شهريًا', group: 'الحجم' },
  { id: 'designs', label: 'تصميمات شهريًا', group: 'الحجم' },
  { id: 'reels', label: '\u2068Video Editing & Reels\u2069 شهريًا مع \u2068Caption\u2069', group: 'الحجم' },
  { id: 'lexicon', label: 'معجم علامتك ونبرتها على كل نص', group: 'العلامة والمراجعة' },
  { id: 'tone', label: 'اختيار نبرة السوق', group: 'العلامة والمراجعة' },
  { id: 'review', label: 'مراجعة سياق لكل نص قبل الاعتماد', group: 'العلامة والمراجعة' },
  { id: 'edit', label: 'جولة تعديل واحدة على كل نص', group: 'العلامة والمراجعة' },
  { id: 'designSystem', label: 'تصميم متسق مع هوية العلامة', group: 'العلامة والمراجعة' },
  { id: 'calendar', label: 'تقويم محتوى شهري', group: 'التشغيل' },
  { id: 'publish', label: 'جدولة ونشر على حساباتك', group: 'التشغيل' },
  { id: 'approve', label: 'أنت تعتمد كل نص قبل النشر', group: 'التشغيل' },
  { id: 'ads', label: 'إدارة الحملات', group: 'الإدارة والتقارير' },
  { id: 'report', label: 'تقرير أداء شهري', group: 'الإدارة والتقارير' },
  { id: 'sessions', label: 'جلستا مراجعة شهريًا', group: 'التواصل' },
]

export type Plan = {
  id: string
  label: string
  /** The pill beside the label, when a card needs one. */
  tag?: string
  /** One value per master-list row, keyed by `MasterFeature.id`. */
  features: Record<string, FeatureValue>
  recommended?: boolean
  prices: Record<MarketId, PlanPrice>
}

/**
 * The ladder. Each card lists its own full feature set rather than pointing at
 * the card before it: the bullets are what sells, and a customer comparing two
 * cards should not have to walk up the ladder to know what each one includes.
 */
/**
 * The ladder. Each card renders the full master list above with its own marks,
 * so the cards are comparable line by line: a check where the package includes
 * the row, a cross where it does not, and the number where the row is a count.
 * Higher packages carry everything the lower ones do.
 */
export const plans: Plan[] = [
  {
    id: 'start',
    label: 'باقة البداية',
    features: {
      posts: 12, designs: false, reels: false,
      lexicon: true, tone: true, review: false, edit: false, designSystem: false,
      calendar: false, publish: false, approve: true,
      ads: false, report: false,
      sessions: false,
    },
    prices: { eg: { amount: 1500, from: true, cadence: 'monthly' }, gulf: { amount: 84, cadence: 'monthly' } },
  },
  {
    id: 'growth',
    label: 'باقة النمو',
    recommended: true,
    features: {
      posts: 12, designs: false, reels: false,
      lexicon: true, tone: true, review: true, edit: true, designSystem: false,
      calendar: false, publish: false, approve: true,
      ads: false, report: false,
      sessions: false,
    },
    prices: { eg: { amount: 3500, from: true, cadence: 'monthly' }, gulf: { amount: 180, cadence: 'monthly' } },
  },
  {
    id: 'pro',
    label: 'باقة الاحتراف',
    features: {
      posts: 20, designs: false, reels: false,
      lexicon: true, tone: true, review: true, edit: true, designSystem: false,
      calendar: true, publish: true, approve: true,
      ads: false, report: false,
      sessions: true,
    },
    prices: { eg: { amount: 7000, from: true, cadence: 'monthly' }, gulf: { amount: 320, cadence: 'monthly' } },
  },
  {
    id: 'design',
    label: 'باقة التصميم',
    features: {
      posts: 20, designs: 12, reels: false,
      lexicon: true, tone: true, review: true, edit: true, designSystem: true,
      calendar: true, publish: true, approve: true,
      ads: false, report: false,
      sessions: true,
    },
    prices: { eg: { amount: 9500, from: true, cadence: 'monthly' }, gulf: { amount: 450, cadence: 'monthly' } },
  },
  {
    id: 'production',
    label: 'باقة الإنتاج',
    features: {
      posts: 20, designs: 12, reels: 4,
      lexicon: true, tone: true, review: true, edit: true, designSystem: true,
      calendar: true, publish: true, approve: true,
      ads: false, report: false,
      sessions: true,
    },
    prices: { eg: { amount: 12000, from: true, cadence: 'monthly' }, gulf: { amount: 580, cadence: 'monthly' } },
  },
  {
    id: 'performance',
    label: 'باقة الأداء',
    features: {
      posts: 20, designs: 12, reels: 4,
      lexicon: true, tone: true, review: true, edit: true, designSystem: true,
      calendar: true, publish: true, approve: true,
      ads: true, report: true,
      sessions: true,
    },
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
    note: 'جلسة معك نأخذ فيها الـ \u2068Brief\u2069، ونفهم نموذج عملك، ونحلّل منافسيك. بعدها نبني المفاهيم والقواعد والنبرة، ونطوّر أول قالب مكتوب.',
    prices: { eg: { amount: 3500, from: true, cadence: 'once' }, gulf: { amount: 300, cadence: 'once' } },
  },
]

/**
 * The trial sprint: one-time, not a fourth rung on the ladder. It sits above
 * the cards because it is the way in, not a subscription.
 */
export const sprint = {
  title: 'جرّب ١٤ يومًا',
  line: '5 منشورات، 14 يومًا، جولة تعديل واحدة، ثم تقرر.',
  prices: { eg: { amount: 750, from: true, cadence: 'once' }, gulf: { amount: 39, cadence: 'once' } } as Record<MarketId, PlanPrice>,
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
    label: '\u2068Graphic Designs\u2069',
    prices: { eg: { amount: 2000, from: true, cadence: 'monthly' }, gulf: { amount: 150, from: true, cadence: 'monthly' } },
  },
  {
    id: 'reels',
    label: 'باقة \u2068Reels\u2069',
    detail: '4 فيديوهات \u2068Video Editing\u2069',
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
