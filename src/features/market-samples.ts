/**
 * Sample market content — placeholder, not verified.
 *
 * Every row here is a starting point for the author to correct, not a claim
 * about how a market speaks. Each entry is tagged `sample: true` so the whole
 * block is easy to find and easy to replace. To change the markets, the
 * lexicon, the tone rules or the banned words, edit this file only: the page
 * renders whatever is here and holds no market content of its own.
 */

export type LexiconEntry = { term: string; local: string; note: string; sample: true }
export type MarketSample = {
  id: string
  name: string
  code: string
  sample: true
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
      { term: 'ماذا', local: 'إيه', note: 'في السؤال اليومي.', sample: true },
      { term: 'جدًا', local: 'خالص', note: 'في الوصف، لا في الرد الرسمي.', sample: true },
      { term: 'هكذا', local: 'كده', note: 'في الشرح القصير.', sample: true },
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
      { term: 'ليس', local: 'مو', note: 'في النفي اليومي.', sample: true },
      { term: 'ماذا', local: 'وش', note: 'في السؤال المباشر.', sample: true },
      { term: 'جدًا', local: 'مره', note: 'في الوصف القصير.', sample: true },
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
      { term: 'ماذا', local: 'شو', note: 'في السؤال اليومي.', sample: true },
      { term: 'كثيرًا', local: 'وايد', note: 'في الوصف.', sample: true },
      { term: 'الآن', local: 'الحين', note: 'في النداء على الوقت.', sample: true },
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
      { term: 'الجميل', local: 'الزين', note: 'في المدح القصير.', sample: true },
      { term: 'كيف', local: 'شلون', note: 'في السؤال اليومي.', sample: true },
      { term: 'كثيرًا', local: 'وايد', note: 'في الوصف.', sample: true },
    ],
    tone: ['ودّي وقريب', 'مخاطبة المفرد', 'جمل قصيرة'],
    banned: ['عزيزي العميل', 'حبيبي'],
  },
]
