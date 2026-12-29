// حارس اللغة: النص العربي ما ينفعش يطلع فيه فقرة إنجليزي.
//
// الفكرة إننا بنقيس الحروف مش الشكل: السطر اللي أغلب حروفه لاتينية، وفيه كلمات
// كفاية إنه يبقى جملة، هو فقرة مش عربية. أسماء البراند والمنتجات والهاشتاجات
// وأسماء الملفات والروابط بتتشال قبل القياس، فما بتوقّفش النص.
//
// الحارس بيشتغل على النص العربي بس: مساحة بتكتب إنجليزي (نمط لغته إنجليزي)
// نصها كله لاتيني، وما ينفعش نعتبره تسريب.

const ARABIC_LETTER = /[\u0600-\u06FF]/g
const LATIN_LETTER = /[A-Za-z]/g

/** حاجات مش نصوص: بتتشال قبل ما نقيس نسبة العربي في السطر. */
const NOT_PROSE: RegExp[] = [
  /https?:\/\/\S+/g,
  /www\.\S+/g,
  /\S+@\S+\.\S+/g,
  /#[\p{L}\p{N}_]+/gu,
  /@[A-Za-z0-9_.]+/g,
  /\S+\.(?:png|jpe?g|webp|gif|svg|pdf|docx?|xlsx?|csv|mp4|mov|pptx?|txt|zip)\b/giu,
  /`[^`]*`/g,
]

export type ForeignLine = {
  /** رقم السطر في النص، يبدأ من ١. */
  line: number
  /** السطر زي ما هو، عشان الشاشة تعرضه بالحرف. */
  text: string
  /** عدد الكلمات اللاتينية اللي اتحسبت. */
  words: number
}

const countOf = (value: string, re: RegExp) => (value.match(re) ?? []).length

const strip = (value: string): string => {
  let out = value
  for (const re of NOT_PROSE) out = out.replace(re, ' ')
  return out.replace(/\s+/g, ' ').trim()
}

/** نسبة الحروف العربية من كل الحروف في نص. */
export function arabicShare(value: string): number {
  const arabic = countOf(value, ARABIC_LETTER)
  const latin = countOf(value, LATIN_LETTER)
  const total = arabic + latin
  return total === 0 ? 0 : arabic / total
}

/**
 * السطور اللي شكلها فقرة مش عربية جوه نص عربي.
 *
 * شرط الفقرة: ٩ كلمات لاتينية أو أكتر، أو ٥ كلمات ومعاها علامة جملة (. ! ? …).
 * أقل من كده اسم براند أو منتج أو عنوان، وما بيتوقفش عليه نص.
 */
export function foreignProseLines(body: string, options: { arabic?: boolean } = {}): ForeignLine[] {
  const text = String(body ?? '')
  if (!text.trim()) return []
  // الافتراضي: الحارس للنصوص العربية. النص اللاتيني كله مش تسريب.
  const arabic = options.arabic ?? arabicShare(text) >= 0.3
  if (!arabic) return []

  const found: ForeignLine[] = []
  text.split('\n').forEach((raw, index) => {
    const clean = strip(raw)
    if (!clean) return
    const latin = countOf(clean, LATIN_LETTER)
    const arabicLetters = countOf(clean, ARABIC_LETTER)
    if (latin < 20) return
    // السطر اللي عربي أكتر من لاتيني: ده نص عربي فيه كلمة إنجليزي، مش فقرة.
    if (arabicLetters >= latin) return
    const words = clean.split(/\s+/).filter(word => /[A-Za-z]{2,}/.test(word)).length
    const sentence = /[.!?…]/.test(clean)
    if (!(words >= 9 || (words >= 5 && sentence))) return
    found.push({ line: index + 1, text: raw.trim(), words })
  })
  return found
}

/**
 * النص ده مش عربي (نص أجنبي)؟ بيستخدم لاستبعاد مثال معتمد نصه إنجليزي من
 * برومبت عربي. مش زي foreignProseLines: ده بيسأل عن النص كله، مش عن سطر جوه نص.
 */
export function isForeignProse(value: string): boolean {
  const text = String(value ?? '')
  const arabic = countOf(text, ARABIC_LETTER)
  const latin = countOf(text, LATIN_LETTER)
  if (latin < 40) return false
  return arabic / (arabic + latin) < 0.2
}

/** أول ٨٠ حرف من السطر، عشان الشاشة تسمّي السطر من غير ما تفرد فقرة كاملة. */
export const foreignLineSnippet = (value: string): string => {
  const clean = value.replace(/\s+/g, ' ').trim()
  return clean.length > 80 ? `${clean.slice(0, 80)}…` : clean
}
