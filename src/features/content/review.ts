// The checker. Runs on whatever text comes out — from the model or from the
// assembler — so the review shelf is never empty and never lies.
//
// The drift list: each dialect has the words it must not use, and a word is
// only wrong when it belongs to a different dialect than the one being written.
// Fusha that reads like a translated ad is drift in every dialect, so it stays
// a flat list.

import { foreignMarkers, normalizeArabic } from '../transcribe/dialect'

export interface Finding {
  severity: 'high' | 'medium' | 'low'
  match: string
  why: string
  suggestion: string
  /** 'number' = فحص الأرقام، و'screen' = نص على الشاشة أطول من لمحة:
   *  الاتنين بيتعرضوا في شاشة المراجعة، مش في القواعد. */
  kind?: 'number' | 'screen' | 'slide' | 'add'
}

// ---- الأرقام: فحص حتمي، من غير أي نداء للمحرك ----
// الرقم اللي في الطلب لازم يفضل في النص، والرقم اللي مش في الطلب ولا في
// حقائق العلامة بيتحسب مُختَلَق. الأرقام العربية والفارسية بتتطبع للاتيني
// قبل المقارنة، والفاصلة الألفية والعلامة العشرية بيتوحّدوا.
const AR_DIGITS: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
}

export const normalizeDigits = (text: string) => String(text || '').replace(/[٠-٩۰-۹]/g, digit => AR_DIGITS[digit] ?? digit)

export type NumberToken = { key: string; raw: string }

const numberKey = (value: string) => {
  let key = value
  if (key.includes('.')) key = key.replace(/0+$/, '').replace(/\.$/, '')
  key = key.replace(/^0+(?=\d)/, '')
  return key || '0'
}

/** الأرقام المعتبرة في نص: ١٠ وأكبر، أو أي كسر عشري، أو أي نسبة مئوية. */
export const numbersIn = (text: string): NumberToken[] => {
  const body = normalizeDigits(text)
    .replace(/#[^\s#]+/g, ' ')
    .replace(/[٬,](?=\d{3}(?!\d))/g, '')
    .replace(/٫/g, '.')
  const tokens: NumberToken[] = []
  const seen = new Set<string>()
  const pattern = /(\d+(?:\.\d+)?)\s*(%|٪)?/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(body))) {
    const value = match[1]
    const percent = Boolean(match[2])
    const key = numberKey(value)
    if (!percent && !value.includes('.') && Number(key) < 10) continue
    if (seen.has(key)) continue
    seen.add(key)
    tokens.push({ key, raw: percent ? `${value}%` : value })
  }
  return tokens
}

const numberFindings = (text: string, request: string, facts: string[], styleExample = ''): Finding[] => {
  const inText = numbersIn(text)
  const inRequest = numbersIn(request)
  const inFacts = numbersIn(facts.join('\n'))
  const textKeys = new Set(inText.map(token => token.key))
  const requestKeys = new Set(inRequest.map(token => token.key))
  const factKeys = new Set(inFacts.map(token => token.key))
  // أرقام مثال النمط بتتساب على جنب: مش طلب ومش حقيقة علامة.
  const styleKeys = new Set(numbersIn(styleExample).map(token => token.key))
  const findings: Finding[] = []
  inText.forEach(token => {
    if (requestKeys.has(token.key) || factKeys.has(token.key) || styleKeys.has(token.key)) return
    findings.push({
      severity: 'high', kind: 'number', match: token.raw,
      why: 'الرقم ده مش في الطلب ولا في حقائق العلامة — ممكن يكون مُختَلَق.',
      suggestion: 'احذفه أو استخدم الرقم اللي في الطلب.',
    })
  })
  inRequest.forEach(token => {
    if (textKeys.has(token.key) || styleKeys.has(token.key)) return
    findings.push({
      severity: 'medium', kind: 'number', match: token.raw,
      why: 'الرقم اللي في الطلب مش موجود في النص.',
      suggestion: 'رجّع الرقم زي ما هو، أو اكتبه بنفس الصيغة.',
    })
  })
  return findings
}

// ---- رقم من هوية العلامة اتحوّل لمواصفة منتج ----
// «دفعات لا تزيد عن ١٢ كجم» حقيقة عن المحمصة. لما نفس الرقم يطلع في النص لازق
// في اسم منتج («كيس بحجم ١٢ كجم») بقى ادعاءً عن المنتج نفسه، وده اختراع مش
// موجود في الهوية. فحص الأرقام العادي ما بيمسكش الحالة دي لأن الرقم موجود في
// الهوية فعلًا، فبنفحص الموضع: رقم جنبه حد/دفعة في الهوية، وطلع جنبه اسم منتج.
const LIMIT_WORDS = ['لا تزيد', 'لا يزيد', 'أقصى', 'اقصى', 'الحد', 'دفعة', 'دفعات']
const SPEC_WORDS = ['كيس', 'أكياس', 'اكياس', 'عبوة', 'علبة', 'باكيت', 'باقة', 'حجم', 'وزن', 'كوب', 'جرام', 'كيلو', 'كجم']

const nearAny = (text: string, index: number, length: number, words: string[], reach: number) => {
  const window = text.slice(Math.max(0, index - reach), index + length + reach)
  return words.find(word => window.includes(word)) ?? ''
}

const specNumberFindings = (text: string, facts: string[], request = ''): Finding[] => {
  const factText = normalizeDigits(facts.join('\n'))
  const limitKeys = new Set<string>()
  numbersIn(facts.join('\n')).forEach(token => {
    const at = factText.indexOf(token.raw)
    if (at < 0) return
    if (nearAny(factText, at, token.raw.length, LIMIT_WORDS, 40)) limitKeys.add(token.key)
  })
  if (!limitKeys.size) return []
  // طلب الشخص لو قال الرقم كمواصفة بنفسه، مفيش اختراع: بنسيبه.
  const requestText = normalizeDigits(request)
  const requestSpec = new Set<string>()
  numbersIn(request).forEach(token => {
    const at = requestText.indexOf(token.raw)
    if (at >= 0 && nearAny(requestText, at, token.raw.length, SPEC_WORDS, 30)) requestSpec.add(token.key)
  })
  const body = normalizeDigits(text)
  const findings: Finding[] = []
  numbersIn(text).forEach(token => {
    if (!limitKeys.has(token.key) || requestSpec.has(token.key)) return
    const at = body.indexOf(token.raw)
    if (at < 0) return
    const spec = nearAny(body, at, token.raw.length, SPEC_WORDS, 30)
    if (!spec) return
    findings.push({
      severity: 'medium', kind: 'number', match: token.raw,
      why: `الرقم ده في هويتك عن حجم دفعة أو حد أقصى، وهنا اتكتب جنب «${spec}» كأنه مواصفة منتج — راجعه.`,
      suggestion: 'سيبه في سياقه اللي في الهوية، أو احذفه من وصف المنتج.',
    })
  })
  return findings
}

// ---- زيادات على المصدر ----
// لما النص بيتكتب من تفريغ، الصفة أو التوكيد اللي مش في المصدر بيتحوّل حكمًا
// من عند الكاتب: «أهم بكثير» بدل «أهم»، «إنجاز فعلاً» بدل «حاجة». الفحص ده
// حتمي: قايمة كلمات توكيد/حكم، وأي واحدة في النص ومش في المصدر بتتعلّم.
const ADDITIONS = [
  'بكثير', 'كثيراً', 'كثيرا', 'فعلاً', 'فعلا', 'أساسي', 'أساسياً', 'أساسيا',
  'ملموس', 'ملموسة', 'فعلي', 'فعلية', 'حقيقي', 'حقيقية', 'تماماً', 'تماما',
  'بالتأكيد', 'مذهل', 'مذهلة', 'الأفضل', 'أقوى', 'ضخم', 'ضخمة',
]

const additionFindings = (text: string, source?: string): Finding[] => {
  if (!source || !String(source).trim()) return []
  const body = String(text || '')
  return ADDITIONS
    .filter(word => body.includes(word) && !String(source).includes(word))
    .map(word => ({
      severity: 'medium' as const, kind: 'add' as const, match: word,
      why: `«${word}» توكيد أو حكم مش موجود في المصدر — زيادة من عند الكاتب على اللي اتقال.`,
      suggestion: 'احذفها وسيب الجملة بمعنى المصدر بالظبط.',
    }))
}

// ---- طول الشريحة في الكاروسيل ----
// الشريحة بتتقرأ في لمحة وبتسيب مكان لصورتها: عنوان قصير ونص محدود. العدّ
// بالكلمات (مش بالحروف) لأنه اللي الشخص بيحسّه، والحد ١٨ كلمة — فوق كده
// الشريحة بتبقى زحمة. العدّ حتمي، من غير أي نداء للمحرك.
export const SLIDE_WORDS_MAX = 18
export const SLIDE_HEAD_WORDS_MAX = 6

const wordsIn = (text: string) => String(text || '').replace(/[#*_|]/g, ' ').split(/\s+/).filter(Boolean).length

const slideFindings = (text: string): Finding[] => {
  const findings: Finding[] = []
  const body = String(text || '')
  // الكابشن والهاشتاجات بعد الشرائح مش شريحة: بنقطع عند «Caption» أو عند أول
  // سطر فيه هاشتاجين، لأن الكابشن ساعات بييجي من غير أي علامة.
  const marker = body.search(/\n\s*(?:الكابشن|كابشن|Caption)\s*[:：]?/i)
  const tagLine = body.split('\n').findIndex(line => (line.match(/#[\u0600-\u06FF\w_]+/g) ?? []).length >= 2)
  const cutAt = [marker, tagLine >= 0 ? body.split('\n').slice(0, tagLine).join('\n').length : -1].filter(at => at >= 0)
  const main = cutAt.length ? body.slice(0, Math.min(...cutAt)) : body
  const parts = main.split(/(?:^|\n)\s*الشريحة\s*[^\n:：]{0,20}[:：]?\s*/).map(part => part.trim()).filter(Boolean)
  if (parts.length < 2) return findings
  parts.forEach((part, index) => {
    const lines = part.split('\n').map(line => line.trim()).filter(Boolean)
    if (!lines.length) return
    // شريحة من سطر واحد (زي شريحة الـHook أو شريحة الـCall to Action) كلامها
    // هو السطر نفسه، مش عنوان طويل: بنقيسها كنص ومش بنعلّم على عنوانها.
    const single = lines.length === 1
    const heading = single ? '' : lines[0]
    const rest = single ? lines[0] : lines.slice(1).join(' ')
    const headWords = wordsIn(heading)
    if (heading && headWords > SLIDE_HEAD_WORDS_MAX) findings.push({
      severity: 'low', kind: 'slide', match: `شريحة ${index + 1} · العنوان ${headWords} كلمة`,
      why: `عنوان الشريحة أطول من ${SLIDE_HEAD_WORDS_MAX} كلمات، والعين محتاجة تلقطه في نص ثانية.`,
      suggestion: 'سيبه ٢–٤ كلمات، وسيب الشرح للنص تحته.',
    })
    if (!rest) return
    const bodyWords = wordsIn(rest)
    if (bodyWords > SLIDE_WORDS_MAX) findings.push({
      severity: 'low', kind: 'slide', match: `شريحة ${index + 1} · ${bodyWords} كلمة`,
      why: `${bodyWords} كلمة على الشريحة، والحد ${SLIDE_WORDS_MAX} — الشريحة بتسيب مكان لصورتها.`,
      suggestion: 'اقصص لجملة واحدة من ١٢ لـ١٨ كلمة، وانقل الباقي لشريحة تانية أو للكابشن.',
    })
  })
  return findings
}

// ---- اللي على الشاشة في سكريبت الريل ----
// عمود «اللي على الشاشة» بيتقرأ في لمحة واحدة: سطر قصير، مش فقرة. السكريبت
// بييجي جدول بخطوط فيها |، فالسيل التالت هو اللي على الشاشة (بعد الثواني
// والكلام). صف العناوين بيتخطى، والسيل الفاضي مش خطأ.
const SCREEN_MAX = 45
const screenFindings = (text: string): Finding[] => {
  const findings: Finding[] = []
  const rows = String(text || '').split('\n').map(line => line.trim()).filter(line => line.startsWith('|'))
  rows.forEach(line => {
    const cells = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
    if (cells.length < 3) return
    const screen = cells[2]
    if (!screen || /^(اللي )?على الشاشة$/.test(screen)) return
    if (screen.length <= SCREEN_MAX) return
    findings.push({
      severity: 'low', kind: 'screen', match: `${screen.slice(0, 36)}…`,
      why: `${screen.length} حرفًا على الشاشة — القارئ بيلحق كلمتين تلاتة في اللقطة، والباقي بيروح.`,
      suggestion: 'سيبه ٥ كلمات كحد أقصى، وسيب التفصيل للكلام.',
    })
  })
  return findings
}

const FUSHA = ['نقدم لكم', 'يسرنا', 'اكتشف الآن', 'يمكنكم', 'نود أن', 'بكل فخر', 'لا تفوتكم', 'في إطار سعينا', 'نحرص على تقديم', 'نفخر بتقديم']

// Four lists, one per dialect: the words that belong to another dialect.
// They are derived from the detector's own marker lists (foreignMarkers), so
// the review screen and the transcript detector can never drift apart again.
// The worker prompt carries its own copy of these lists and gets aligned in the
// next worker version, not here.
const DIALECT_NAMES: Record<string, string> = { sa: 'السعودية', eg: 'مصر', ae: 'الإمارات', jo: 'الأردن' }

const DIALECTS: Record<string, { name: string; no: string[] }> = Object.fromEntries(
  Object.entries(DIALECT_NAMES).map(([code, name]) => [code, { name, no: foreignMarkers(code) }]),
)

const ARABIC = /[\u0621-\u064A]/
const CLITICS = ['و', 'ف', 'ب', 'ل', 'ك', 'ال', 'وال', 'فال', 'بال', 'كال', 'لل', 'ولل']

// A whole word, allowing the letters Arabic glues in front of it: «ومش» is
// «مش», and «مشروع» is not.
const hasWord = (text: string, word: string): boolean => {
  if (!word) return false
  let from = 0
  while (from <= text.length) {
    const at = text.indexOf(word, from)
    if (at < 0) return false
    const after = text[at + word.length]
    const rightOk = !after || !ARABIC.test(after)
    let leftOk = true
    if (at > 0 && ARABIC.test(text[at - 1])) {
      let start = at - 1
      while (start >= 0 && ARABIC.test(text[start])) start--
      leftOk = CLITICS.includes(text.slice(start + 1, at))
    }
    if (leftOk && rightOk) return true
    from = at + word.length
  }
  return false
}

export interface ReviewOptions {
  banned: string[]
  avoid: string[]
  maxChars: number
  ctaExpected: boolean
  registerLabel: string
  /** The market's dialect code (sa/eg/ae/jo). No code, no drift check. */
  dialect?: string
  /** نص الطلب اللي الكاتب اتكتب منه: أرقامه لازم تفضل في النص. */
  request?: string
  /** حقائق العلامة المعتمدة: رقم موجود فيها مش مُختَلَق. */
  facts?: string[]
  /** أمثلة نمط الكتابة: أرقامها مش جزء من الطلب ولا من حقائق العلامة، فما
   *  تتحسبش لا ساقطة ولا مُختَلَقة. المقارنة بين طلب الشخص والنص بس. */
  styleExample?: string
  /** نص المصدر (التفريغ) لما القطعة مكتوبة منه: أي توكيد أو صفة في النص مش
   *  موجودة في المصدر بتتعلّم عليها كزيادة. */
  source?: string
}

export interface ReviewResult {
  score: number
  findings: Finding[]
  counts: { high: number; medium: number; low: number }
  chars: number
  hook: string
  hasCta: boolean
}

// أفعال النداء اللي الكاتب فعلاً بيستخدمها في الأسواق الأربعة: أمر مباشر
// («اطلب»، «احجز») أو دعوة لطيفة («تعال»، «مر علينا»، «خلّك»). الاتنين
// بيعدّوا، والسطر اللي ما فيهوش فعل من دول بيتعلّم عليه زي الأول.
export const CTA_WORDS = [
  'جرّب', 'جرب', 'شوف', 'اتفرج', 'اكتشف', 'اعرف',
  'اطلب', 'احجز', 'اشترك', 'سجّل', 'سجل', 'احصل', 'استفد', 'اغتنم',
  'حمّل', 'حمل', 'نزّل', 'اضغط', 'تواصل', 'كلمنا', 'كلمونا', 'اتصل', 'راسلنا', 'ابعت', 'ابعتلنا', 'شارك',
  'تعال', 'تعالى', 'تعالوا', 'تعالي', 'مر علينا', 'مرّ علينا', 'مروا علينا', 'زور', 'زورنا', 'زوروا',
  'خذ', 'خذها', 'خود', 'هات', 'يلا', 'خلّك', 'خليك', 'الحق', 'لحق',
  'لا تفوتك', 'لا تفوّت', 'ما تفوتك', 'ما تفوّتش', 'تفضل', 'اتفضل',
  'قل لنا', 'قول لنا', 'قولوا لنا', 'قولولي',
  // أفعال الطلب اللي كانت ناقصة: نص بيختم بـ«ناقش مشروعك معنا» دعوة صريحة،
  // والفحص كان بيقول مفيش Call to Action لأنه ما يعرفش الفعل. الفحص ما اتخفّفش:
  // الشرط زي ما هو (آخر سطر فيه فعل طلب)، والقايمة بس بقت تشمل الأفعال دي.
  'ناقش', 'اسأل', 'استشر', 'احكيلنا', 'خبّرنا', 'خبرنا', 'كلمني',
  'ابدأ', 'ابدا', 'اطلع', 'تواصلوا', 'راسلونا', 'شاركونا', 'سجّلوا', 'سجلوا',
]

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

  const dialect = options.dialect ? DIALECTS[options.dialect] : undefined
  const normalized = normalizeArabic(body)
  if (dialect) dialect.no.forEach(word => {
    if (hasWord(normalized, normalizeArabic(word))) findings.push({
      severity: 'high', match: word,
      why: `كلمة من لهجة تانية، والنص مكتوب بلهجة ${dialect.name}.`,
      suggestion: `استبدلها بمفردة من لهجة ${dialect.name}.`,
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

  // الهاشتاجات مش سطر ختامي، والدعوة مش شرط تكون في سطر لوحدها: المحرك بيسلّم
  // المنشور سطر واحد طويل كتير، والدعوة في آخره — والفحص القديم كان بيقيس آخر
  // «سطر» ويشترط سطرين، فكان بيقول «مفيش Call to Action» والنص فيه واحد.
  // بنشيل الوسوم من أي مكان، وبنقرا آخر جملة من اللي فاضل.
  const prose = lines
    .map(line => line.replace(/#[^\s#]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' ')
  // إيموجي أو علامة آخر النص بتطلع «جملة» لوحدها بعد التقسيم، والجملة اللي
  // قبلها هي الختام الحقيقي. بنسيب الجمل اللي فيها حروف عربية بس.
  const sentences = prose.split(/(?<=[.!?؟…])\s+/).map(part => part.trim()).filter(part => /[\u0600-\u06FF]/.test(part))
  const closing = sentences[sentences.length - 1] ?? ''
  const hasCta = CTA_WORDS.some(w => closing.includes(w))
  if (options.ctaExpected && !hasCta) findings.push({
    severity: 'medium', match: 'Call to Action',
    why: 'مفيش Call to Action في آخر النص، والقارئ ما بيعرفش الخطوة الجاية.',
    suggestion: 'أضف فعلًا واحدًا في آخر سطر: جرّب، شوف، تعال.',
  })

  if (hook.length > 90) findings.push({
    severity: 'low', match: `Hook · ${hook.length} حرفًا`,
    why: 'Hook طويل: أول سطر هو اللي بيظهر قبل «اقرأ المزيد».',
    suggestion: 'اقصره لجملة واحدة.',
  })

  const bangs = (body.match(/!/g) ?? []).length
  if (bangs > 1) findings.push({
    severity: 'low', match: `${bangs} علامات تعجب`,
    why: 'التعجب المتكرر يقرأ كإعلان رخيص.',
    suggestion: 'اترك واحدة أو لا شيء.',
  })

  // سكريبت الريل: النص اللي على الشاشة بيتقاس بطول اللمحة.
  findings.push(...screenFindings(body))

  // الكاروسيل: طول الشريحة وعنوانها بيتقاسوا بالكلمات.
  findings.push(...slideFindings(body))

  // التفريغ: الزيادات على المصدر.
  findings.push(...additionFindings(body, options.source))

  // فحص الأرقام بيشتغل على النص النهائي، بغض النظر عن اللهجة.
  if (options.request || (options.facts && options.facts.length)) {
    findings.push(...numberFindings(body, options.request ?? '', options.facts ?? [], options.styleExample ?? ''))
  }
  if (options.facts && options.facts.length) {
    findings.push(...specNumberFindings(body, options.facts, options.request ?? ''))
  }

  const counts = {
    high: findings.filter(f => f.severity === 'high').length,
    medium: findings.filter(f => f.severity === 'medium').length,
    low: findings.filter(f => f.severity === 'low').length,
  }
  const score = Math.max(0, 100 - counts.high * 18 - counts.medium * 8 - counts.low * 3)
  return { score, findings, counts, chars, hook, hasCta }
}
