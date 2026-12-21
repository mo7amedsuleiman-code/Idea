// The checker. Runs on whatever text comes out — from the model or from the
// assembler — so the review shelf is never empty and never lies.
//
// The drift lists are the same ones the SIYAQ dialect module enforces
// (dialect/prompts.js HARD_RULES): Fusha that reads like a translated ad, and
// Egyptian/Levantine words that break a Saudi register.

export interface Finding {
  severity: 'high' | 'medium' | 'low'
  match: string
  why: string
  suggestion: string
}

const FUSHA = ['نقدم لكم', 'يسرنا', 'اكتشف الآن', 'يمكنكم', 'نود أن', 'بكل فخر', 'لا تفوتكم', 'في إطار سعينا', 'نحرص على تقديم', 'نفخر بتقديم']
const EGYPTIAN = ['إزاي', 'مش ', 'كمان', 'خلاص', 'دلوقتي', 'بص ', 'حاضر', 'أوي', 'تمام كده', 'منشان', 'هلق', 'شو ']

export interface ReviewOptions {
  banned: string[]
  avoid: string[]
  maxChars: number
  ctaExpected: boolean
  registerLabel: string
}

export interface ReviewResult {
  score: number
  findings: Finding[]
  counts: { high: number; medium: number; low: number }
  chars: number
  hook: string
  hasCta: boolean
}

export const CTA_WORDS = ['جرّب', 'جرب', 'شوف', 'قل', 'قول', 'اطلب', 'احجز', 'احجزها', 'تواصل', 'زور', 'احصل', 'سجّل', 'سجل', 'راسل', 'شارك', 'ابدا', 'ابدأ', 'اعرف', 'حمّل', 'حمل', 'اشترك', 'اضغط']

export function reviewText(text: string, options: ReviewOptions): ReviewResult {
  const findings: Finding[] = []
  const body = text.trim()
  const chars = body.length
  const lines = body.split('\n').map(l => l.trim()).filter(Boolean)
  const hook = lines[0] ?? ''

  FUSHA.forEach(phrase => {
    if (body.includes(phrase)) findings.push({
      severity: 'high', match: phrase,
      why: 'فصحى تقريرية، وهي أول ما يوقف القارئ عن القراءة.',
      suggestion: 'ابدأ بفعل أو بسؤال بلغة الناس.',
    })
  })

  EGYPTIAN.forEach(word => {
    if (body.includes(word)) findings.push({
      severity: 'high', match: word.trim(),
      why: `كلمة من لهجة أخرى، والنص مكتوب بـ${options.registerLabel}.`,
      suggestion: 'استبدلها بمفردة من معجم السوق.',
    })
  })

  options.banned.forEach(word => {
    if (word && body.includes(word)) findings.push({
      severity: 'high', match: word,
      why: 'كلمة محظورة في نمط الكتابة المعتمد.',
      suggestion: 'احذفها أو استبدلها بحقيقة محددة.',
    })
  })

  options.avoid.forEach(word => {
    if (word && body.includes(word)) findings.push({
      severity: 'high', match: word,
      why: 'مفردة ممنوعة في هذا السوق.',
      suggestion: 'استخدم المفردة المعتمدة في المعجم.',
    })
  })

  if (chars > options.maxChars) findings.push({
    severity: 'medium', match: `${chars} حرفًا`,
    why: `أطول من المساحة المتاحة (${options.maxChars} حرفًا)، وسيُقتطع آخر النص.`,
    suggestion: 'احذف سطرًا أو اجمع سطرين.',
  })

  // Hashtags are not a closing line, so the CTA is looked for in the last line
  // that carries words.
  const contentLines = lines.filter(l => !l.startsWith('#'))
  const hasCta = contentLines.length > 1 && CTA_WORDS.some(w => contentLines[contentLines.length - 1].includes(w))
  if (options.ctaExpected && !hasCta) findings.push({
    severity: 'medium', match: 'آخر سطر',
    why: 'لا يوجد نداء واضح في آخر النص، والقارئ لا يعرف الخطوة التالية.',
    suggestion: 'أضف فعلًا واحدًا: جرّب، شوف، قل لنا.',
  })

  if (hook.length > 90) findings.push({
    severity: 'low', match: `${hook.length} حرفًا في الخطّاف`,
    why: 'الخطّاف طويل، وأول سطر هو ما يظهر قبل «اقرأ المزيد».',
    suggestion: 'اقصر الخطّاف إلى جملة واحدة.',
  })

  const bangs = (body.match(/!/g) ?? []).length
  if (bangs > 1) findings.push({
    severity: 'low', match: `${bangs} علامات تعجب`,
    why: 'التعجب المتكرر يقرأ كإعلان رخيص.',
    suggestion: 'اترك واحدة أو لا شيء.',
  })

  const counts = {
    high: findings.filter(f => f.severity === 'high').length,
    medium: findings.filter(f => f.severity === 'medium').length,
    low: findings.filter(f => f.severity === 'low').length,
  }
  const score = Math.max(0, 100 - counts.high * 18 - counts.medium * 8 - counts.low * 3)
  return { score, findings, counts, chars, hook, hasCta }
}
