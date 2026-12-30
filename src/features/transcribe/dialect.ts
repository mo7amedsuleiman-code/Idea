// لهجة التوليد: من فين بتيجي، وإزاي بنعرفها من التفريغ.
//
// القاعدة اللي بنمشي عليها: أي حاجة بتتولد من تفريغ بتاخد لهجة التفريغ، ولهجة
// العلامة (سوق المساحة) بتبقى البديل بس لو اللهجة مش معروفة. والشخص يقدر
// يغيّرها لكل توليد من الشاشة.

import { PROFILE_DIALECTS } from '../../data/brand'

export type DialectChoice = 'auto' | 'brand' | string

/** كلمات دالة على اللهجة، من نفس قوايم الوركر. */
const MARKERS: Record<string, string[]> = {
  sa: ['وش', 'كذا', 'الحين', 'أبغى', 'ابغى', 'زين', 'مرة', 'حيل', 'مايك', 'ايش', 'إيش', 'كيف الحال', 'دايم', 'شوي', 'بزاف'],
  eg: ['إزاي', 'ازاي', 'مش', 'كمان', 'خلاص', 'دلوقتي', 'بص', 'أوي', 'اوي', 'خالص', 'عايز', 'عاوز', 'بتاع', 'علشان', 'مفيش', 'لسه'],
  ae: ['شو', 'وايد', 'بعدني', 'الحينه', 'هيه', 'غاوي'],
  jo: ['شو', 'منيح', 'هلق', 'كتير', 'منشان', 'زي'],
}

export type DialectGuess = { code: string; label: string; hits: number; confident: boolean }

const labelOf = (code: string) => PROFILE_DIALECTS.ar.find(entry => entry.id === code)?.label || code

/** لهجة النص من الكلمات الدالة: أعلى عدّاد بيفوز، ولو متقاربين مفيش ثقة. */
export function detectDialect(text: string): DialectGuess | null {
  const body = String(text || '')
  if (body.length < 40) return null
  const scores = Object.entries(MARKERS).map(([code, words]) => ({
    code,
    hits: words.reduce((total, word) => total + (body.includes(word) ? 1 : 0), 0),
  })).sort((a, b) => b.hits - a.hits)
  const [first, second] = scores
  if (!first || first.hits === 0) return null
  const confident = !second || first.hits >= second.hits + 2
  return { code: first.code, label: labelOf(first.code), hits: first.hits, confident }
}

/** خيارات القايمة: تلقائي من التفريغ، لهجة العلامة، وبعدها اللهجات. */
export const dialectOptions = (brandLabel: string) => [
  { id: 'auto', label: 'لهجة التفريغ (تلقائي)' },
  { id: 'brand', label: `لهجة العلامة — ${brandLabel}` },
  ...PROFILE_DIALECTS.ar.filter(entry => entry.id !== 'general' && entry.id !== 'other').map(entry => ({ id: entry.id, label: entry.label })),
]

export type ResolvedDialect = { code: string | null; label: string; source: 'transcript' | 'brand' | 'manual' | 'unknown' }

/** اللهجة اللي هتتستخدم فعلًا، ومصدرها — عشان الشاشة تقولها قبل التوليد. */
export function resolveDialect(choice: DialectChoice, transcript: string, brandCode: string | null): ResolvedDialect {
  const guess = detectDialect(transcript)
  if (choice === 'auto') {
    if (guess) return { code: guess.code, label: guess.label, source: 'transcript' }
    if (brandCode) return { code: brandCode, label: labelOf(brandCode), source: 'brand' }
    return { code: null, label: 'غير محددة', source: 'unknown' }
  }
  if (choice === 'brand') {
    if (brandCode) return { code: brandCode, label: labelOf(brandCode), source: 'brand' }
    return { code: null, label: 'غير محددة', source: 'unknown' }
  }
  return { code: choice, label: labelOf(choice), source: 'manual' }
}

export const sourceNote = (dialect: ResolvedDialect) => {
  if (dialect.source === 'transcript') return `هيتولّد بلهجة التفريغ: ${dialect.label}`
  if (dialect.source === 'brand') return `مش لاقي لهجة واضحة في التفريغ، فهيتمشي على لهجة العلامة: ${dialect.label}`
  if (dialect.source === 'manual') return `هيتولّد باللهجة اللي اخترتها: ${dialect.label}`
  return 'اللهجة مش محددة — اختار واحدة قبل التوليد.'
}
