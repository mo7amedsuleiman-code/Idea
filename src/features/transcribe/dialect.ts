// لهجة التوليد: من فين بتيجي، وإزاي بنعرفها من التفريغ.
//
// القاعدة اللي بنمشي عليها: أي حاجة بتتولد من تفريغ بتاخد لهجة التفريغ، ولهجة
// العلامة (سوق المساحة) بتبقى البديل بس لو اللهجة مش معروفة. والشخص يقدر
// يغيّرها لكل توليد من الشاشة.
//
// الكشف بيمشي على كلمات كاملة مش على حتت من الكلمة: «مشروع» مش «مش»، و«شوف»
// مش «شو». والكلمة اللي بتتقال في أكتر من لهجة اتشالت من القوايم بدل ما تلوّث
// النتيجة، والثقة بتيجي من إن المتصدر سابق التاني مش من عدد معيّن من الضربات.

import { PROFILE_DIALECTS } from '../../data/brand'

export type DialectChoice = 'auto' | 'brand' | string

// الكلمة القوية بوزن ٢ والخفيفة بوزن ١. الكلمات مكتوبة بشكلها المعتاد،
// والتطبيع بيتم وقت المطابقة (شوف normalizeArabic)، فاللي بيتعرض في الشاشة
// بيفضل بشكله الصح.
const MARKERS: Record<string, { strong: string[]; soft: string[] }> = {
  sa: {
    strong: ['وش', 'أبغى', 'ابغى', 'إيش', 'ايش', 'الحين', 'دحين', 'كذا', 'زين', 'حيل', 'وش رايك', 'إيش رايك', 'ما ادري'],
    soft: ['شوي', 'دايم', 'يالله', 'عساك'],
  },
  eg: {
    strong: ['إزاي', 'ازاي', 'مش', 'دلوقتي', 'مفيش', 'علشان', 'عشان', 'بتاع', 'عايز', 'عاوز', 'خالص', 'لسه', 'بتاعتنا', 'بتاعنا'],
    soft: ['أوي', 'اوي', 'خلاص', 'كده', 'بقى', 'جامد', 'حاجة', 'برضو', 'دح'],
  },
  ae: {
    strong: ['وايد', 'بعدني', 'غاوي', 'ما شي', 'هاي'],
    soft: ['شو', 'عندي', 'ترا'],
  },
  jo: {
    strong: ['منيح', 'هلق', 'منشان', 'كتير'],
    soft: ['شو', 'هيك', 'برضه'],
  },
}

export type DialectGuess = { code: string; label: string; hits: number; confident: boolean; runnerUp: number }

const labelOf = (code: string) => PROFILE_DIALECTS.ar.find(entry => entry.id === code)?.label || code

/** تطبيع عربي: تشكيل وتطويل وألف/يا/تاء مربوطة وأرقام عربية، وكلمات مفصولة. */
export const normalizeArabic = (text: string) => String(text || '')
  .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا')
  .replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه')
  .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
  .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const tokensOf = (text: string) => normalizeArabic(text).split(' ').filter(Boolean)

/** الكلمة لازم تكون كلمة كاملة: بنقارن على النص المبطّن بمسافات. */
const hasPhrase = (padded: string, phrase: string) => padded.includes(` ${phrase} `)

const scoreOf = (tokens: string[], words: { strong: string[]; soft: string[] }) => {
  const padded = ` ${tokens.join(' ')} `
  const strong = words.strong.filter(word => hasPhrase(padded, normalizeArabic(word))).length
  const soft = words.soft.filter(word => hasPhrase(padded, normalizeArabic(word))).length
  return strong * 2 + soft
}

/**
 * الكلمات اللي بتنتمي لغير اللهجة دي: قايمة الفحص بتاعة شاشة المراجعة.
 * الكلمات القوية عند لهجة تانية بتتحسب دايمًا، والخفيفة بس لو بتتقال في
 * لهجتين تانيين (زي «شو») — عشان الكلمة العادية زي «خلاص» أو «عندي» ما
 * تتحسبش غلط على لهجة بتقولها.
 */
// كلمات اللهجة بتقولها هي كمان، فما تتحسبش عليها غلط لما حد يكتب بيها.
// نفس قوايم «use» اللي في الوركر، عشان الشاشتين والوركر يقولوا نفس الكلام.
const ALSO_SAYS: Record<string, string[]> = {
  sa: ['وش', 'كذا', 'الحين', 'أبغى', 'زين', 'مرة', 'بس', 'حيل'],
  eg: ['إيه', 'ليه', 'كده', 'دلوقتي', 'عايز', 'أوي', 'خالص', 'مش', 'بص', 'كمان'],
  ae: ['شو', 'شحالك', 'وايد', 'أبغي', 'الحين', 'زين', 'مب'],
  jo: ['شو', 'ليش', 'هلق', 'بدي', 'كتير', 'منيح', 'مش', 'بص'],
}

export const foreignMarkers = (code: string): string[] => {
  const norm = (word: string) => normalizeArabic(word)
  const own = new Set([...(MARKERS[code]?.strong || []), ...(MARKERS[code]?.soft || []), ...(ALSO_SAYS[code] || [])].map(norm))
  const others = Object.entries(MARKERS).filter(([other]) => other !== code)
  const softCount: Record<string, number> = {}
  others.forEach(([, words]) => words.soft.forEach(word => { softCount[norm(word)] = (softCount[norm(word)] || 0) + 1 }))
  const out: string[] = []
  const push = (word: string) => { if (!own.has(norm(word)) && !out.some(item => norm(item) === norm(word))) out.push(word) }
  others.forEach(([, words]) => words.strong.forEach(push))
  others.forEach(([, words]) => words.soft.forEach(word => { if ((softCount[norm(word)] || 0) >= 2) push(word) }))
  return out
}

/** لهجة النص من الكلمات الدالة: المتصدر بيفوز لو سابق التاني بوضوح. */
export function detectDialect(text: string): DialectGuess | null {
  const tokens = tokensOf(text)
  // نص قصير أوي مش كفاية للحكم، وأحسن نسيب الشاشة تقول «مش واضحة».
  if (tokens.length < 5) return null
  const scores = Object.entries(MARKERS).map(([code, words]) => ({ code, hits: scoreOf(tokens, words) }))
    .sort((a, b) => b.hits - a.hits)
  const [first, second] = scores
  if (!first || first.hits === 0) return null
  const runnerUp = second?.hits || 0
  // المتصدر لازم يكون سابق التاني، ولو التاني عنده ضربات لازم يسبقه بضربتين.
  const confident = runnerUp === 0 ? first.hits > 0 : first.hits >= runnerUp + 2
  return { code: first.code, label: labelOf(first.code), hits: first.hits, confident, runnerUp }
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
  // لهجة العلامة (لهجة سوقها) هي اللي بتحكم الكتابة، والتفريغ مصدر للمحتوى
  // مش للهجة: فيديو مصري لعلامة سعودية بيتكتب سعودي، والمفردات المصرية تفضل
  // في النص المصدر بس. كشف لهجة التفريغ بديل لما العلامة نفسها من غير سوق.
  if (choice === 'auto') {
    if (brandCode) return { code: brandCode, label: labelOf(brandCode), source: 'brand' }
    if (guess) return { code: guess.code, label: guess.label, source: 'transcript' }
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
  if (dialect.source === 'brand') return `هيتولّد بلهجة العلامة: ${dialect.label} — لهجة السوق هي اللي بتحكم، والتفريغ مصدر للكلام مش للهجة`
  if (dialect.source === 'manual') return `هيتولّد باللهجة اللي اخترتها: ${dialect.label}`
  return 'اللهجة مش محددة — اختار واحدة قبل التوليد.'
}
