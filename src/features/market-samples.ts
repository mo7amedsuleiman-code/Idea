/**
 * Sample market content — placeholder, not verified.
 *
 * Every row here is a starting point for the author to correct, not a claim
 * about how a market speaks. Each entry is tagged `sample: true` so the whole
 * block is easy to find and easy to replace. To change the markets, the
 * lexicon, the tone rules or the banned words, edit this file only: the page
 * renders whatever is here and holds no market content of its own.
 */

/**
 * A lexicon row is one of two shapes. `replace` swaps a standard word for the
 * market's word. `prefer` is for a market that is not a dialect of another
 * language: it names the term to use and the one to avoid.
 */
export type LexiconEntry =
  | { kind: 'replace'; term: string; local: string; note: string; sample: true }
  | { kind: 'prefer'; term: string; avoid: string; note: string; sample: true }
export type MarketSample = {
  id: string
  name: string
  /** Locale code, or '' when the market has none yet. */
  code: string
  sample: true
  /** True while the market is a placeholder with no content at all. */
  empty?: boolean
  lexicon: LexiconEntry[]
  tone: string[]
  banned: string[]
}

export const MARKET_SAMPLES: MarketSample[] = [
  {
    id: 'eg',
    name: 'مصري',
    code: 'ar-EG',
    sample: true,
    lexicon: [
      { kind: 'replace', term: 'ماذا', local: 'إيه', note: 'في السؤال اليومي.', sample: true },
      { kind: 'replace', term: 'جدًا', local: 'خالص', note: 'في الوصف، لا في الرد الرسمي.', sample: true },
      { kind: 'replace', term: 'هكذا', local: 'كده', note: 'في الشرح القصير.', sample: true },
    ],
    tone: ['عامي بسيط', 'مخاطبة الجمع', 'جمل قصيرة'],
    banned: ['عزيزي العميل', 'حضرتك'],
  },
  {
    id: 'sa',
    name: 'سعودي',
    code: 'ar-SA',
    sample: true,
    lexicon: [
      { kind: 'replace', term: 'ليس', local: 'مو', note: 'في النفي اليومي.', sample: true },
      { kind: 'replace', term: 'ماذا', local: 'وش', note: 'في السؤال المباشر.', sample: true },
      { kind: 'replace', term: 'جدًا', local: 'مره', note: 'في الوصف القصير.', sample: true },
    ],
    tone: ['مباشر وقصير', 'مخاطبة المفرد', 'بلا مبالغة'],
    banned: ['عزيزي العميل', 'حبيبي'],
  },
  {
    id: 'ae',
    name: 'إماراتي',
    code: 'ar-AE',
    sample: true,
    lexicon: [
      { kind: 'replace', term: 'ماذا', local: 'شو', note: 'في السؤال اليومي.', sample: true },
      { kind: 'replace', term: 'كثيرًا', local: 'وايد', note: 'في الوصف.', sample: true },
      { kind: 'replace', term: 'الآن', local: 'الحين', note: 'في النداء على الوقت.', sample: true },
    ],
    tone: ['هادئ ومباشر', 'مخاطبة المفرد', 'بلا مبالغة'],
    banned: ['عزيزي العميل', 'حبيبي'],
  },
  {
    id: 'kw',
    name: 'كويتي',
    code: 'ar-KW',
    sample: true,
    lexicon: [
      { kind: 'replace', term: 'الجميل', local: 'الزين', note: 'في المدح القصير.', sample: true },
      { kind: 'replace', term: 'كيف', local: 'شلون', note: 'في السؤال اليومي.', sample: true },
      { kind: 'replace', term: 'كثيرًا', local: 'وايد', note: 'في الوصف.', sample: true },
    ],
    tone: ['ودّي وقريب', 'مخاطبة المفرد', 'جمل قصيرة'],
    banned: ['عزيزي العميل', 'حبيبي'],
  },
  {
    id: 'other',
    name: 'سوق عربي آخر',
    code: '',
    sample: true,
    empty: true,
    lexicon: [],
    tone: [],
    banned: [],
  },
  {
    id: 'en',
    name: 'دولي',
    code: 'en',
    sample: true,
    // Not a dialect of Arabic, so these are preferred terms, not substitutions.
    lexicon: [
      { kind: 'prefer', term: 'write', avoid: 'author content', note: 'مصطلح بسيط بدل الشركاتي.', sample: true },
      { kind: 'prefer', term: 'use', avoid: 'utilize', note: 'كلمة واحدة بدل الأربع.', sample: true },
      { kind: 'prefer', term: 'help', avoid: 'facilitate', note: 'فعل مباشر.', sample: true },
    ],
    tone: ['plain and direct', 'second person', 'short sentences'],
    banned: ['leverage', 'synergy'],
  },
]
