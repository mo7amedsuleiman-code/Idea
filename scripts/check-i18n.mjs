// حارس الترجمة: بيمنع البناء لو فيه سطر عربي من غير إنجليزي، أو إنجليزي من غير
// عربي (يعني السطر العربي اتغيّر أو اتشال، فالترجمة بقت معلّقة على نص مش موجود).
//
// المفتاح هو النص العربي نفسه، فالفحص بيمشي في الاتجاهين: كل `t('…')` في الكود
// لازم يبقى له مدخل، وكل مدخل لازم يبقى مستخدم في الكود.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const SRC = join(ROOT, 'src')
const DICT = join(SRC, 'i18n', 'en.ts')
const AR = /[\u0600-\u06FF]/

const files = []
const walk = dir => {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) { if (!full.includes('/i18n')) walk(full); continue }
    if (/\.(tsx?|mjs)$/.test(name)) files.push(full)
  }
}
walk(SRC)

// كل نص عربي بيمر على t/tr/tf في الكود، ومكانه.
const used = new Map()
const call = /\b(?:tr|t|tf|tn)\(\s*(['"])((?:\\.|(?!\1).)*)\1/g
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  for (const match of text.matchAll(call)) {
    const key = match[2]
    if (!AR.test(key)) continue
    if (!used.has(key)) used.set(key, relative(ROOT, file))
  }
}

// القاموس: مفاتيح عربية وقيم إنجليزية.
// `tn(عدد, 'مفرد', 'جمع')`: النصين التانيين مش أول وسيط، فبيتجمّعوا من السطر كله.
const tnCall = /\btn\(([^;\n]*)/g
const quoted = /(['"])((?:\\.|(?!\1).)*)\1/g
for (const file of files) {
  for (const line of readFileSync(file, 'utf8').matchAll(tnCall)) {
    for (const q of line[1].matchAll(quoted)) {
      if (AR.test(q[2]) && !used.has(q[2])) used.set(q[2], relative(ROOT, file))
    }
  }
}

// نص عربي بيتعرض من متغيّر (اسم قناة، نوع، لهجة، عنوان خطوة) مش داخل t() وقت
// الكتابة، لكنه لسه «مستخدم»: بنعدّه من أي نص حرفي في الكود، مش من نداء t بس.
const literals = new Set()
const literal = /(['"`])((?:\\.|(?!\1).)*)\1/g
for (const file of files) {
  for (const match of readFileSync(file, 'utf8').matchAll(literal)) literals.add(match[2])
}

const dict = new Map()
const entry = /^\s*"((?:\\.|[^"\\])*)"\s*:\s*"((?:\\.|[^"\\])*)"\s*,?\s*$/gm
for (const match of readFileSync(DICT, 'utf8').matchAll(entry)) {
  dict.set(match[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\'), match[2])
}

const missingEnglish = [...used.keys()].filter(key => !dict.has(key) || !dict.get(key).trim())
// مفاتيح بتيجي من بيانات محفوظة في مساحة العمل (اسم نوع، لهجة، هدف اتخزن وقت
// الإنشاء) مش من نص في الكود. بتفضل في القاموس عشان المساحات القديمة تتعرض
// إنجليزي، والحارس ما بيعتدهاش «معلّقة».
const RUNTIME_KEYS = new Set([
  'سوشيال ميديا', 'تفاعل', 'عربي / بدون لهجة', 'عربي / سعودي', 'النسخة الأولى', 'السكريبت اتولد من تفريغ «قهوة الصبح» ووصل الاستوديو زي ما هو.', 'بدون لهجة',
])

const orphanEnglish = [...dict.keys()].filter(key => !used.has(key) && !literals.has(key) && !RUNTIME_KEYS.has(key))
const emptyEnglish = [...dict.entries()].filter(([, value]) => !value.trim()).map(([key]) => key)

if (missingEnglish.length || orphanEnglish.length || emptyEnglish.length) {
  const line = (label, list, where) => {
    if (!list.length) return
    console.error(`\n${label} (${list.length}):`)
    for (const key of list.slice(0, 40)) console.error(`  «${key}»${where && used.get(key) ? `  — ${used.get(key)}` : ''}`)
    if (list.length > 40) console.error(`  … و${list.length - 40} غيرهم`)
  }
  line('عربي في الكود من غير ترجمة إنجليزية', missingEnglish, true)
  line('إنجليزي في القاموس والنص العربي بتاعه مش موجود في الكود', orphanEnglish, false)
  line('مدخل بقيمة إنجليزية فاضية', emptyEnglish, false)
  console.error('\nصلّح القاموس (src/i18n/en.ts) وبعدها ابني تاني.')
  process.exit(1)
}
console.log(`i18n: ${used.size} نص عربي، كلهم لهم إنجليزي.`)
