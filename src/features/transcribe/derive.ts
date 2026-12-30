// أشكال المحتوى اللي بتتولّد من تفريغ: كاروسيل، بوستات، مقال.
//
// كل شكل بيتولّد لما الشخص يطلبه، مش مع التفريغ: كل توليد مكالمة مدفوعة على
// حصة المحرك. والكتابة بتمشي على نفس مسار الاستوديو (runJourney عبر المتجر):
// هوية العلامة، لهجة سوقها، معجمها، وقواعد المراجعة — فالشكل بيطلع بصوت
// العلامة، مش نص عام.
//
// لو المحرك ما كتبش (حصة خلصت أو خطأ)، مفيش نص بديل بيتقال إنه من المحرك:
// الشكل بيرجع فاضي، والشاشة بتقول السبب. مفيش تأليف من عندنا.

import type { Journey } from '../content/shelves'

export type ShapeId = 'carousel' | 'posts' | 'article'

export interface DerivedOutput {
  shape: ShapeId
  title: string
  body: string
  cta: string
  /** درجة المراجعة اللي المحرك رجّعها، للعرض بس. */
  score: number
  notes: string[]
  at: string
}

export interface ShapeSpec {
  id: ShapeId
  label: string
  hint: string
  /** النوع والشكل في الاستوديو اللي بيتكتب بيهم — نفس القواعد ونفس المراجعة. */
  typeId: string
  formatId: string
  instruction: string
  /** اسم الملف لو حب ينزّله Word. */
  fileLabel: string
}

/** أطول نص بيتشال للمحرك. التفريغ الكامل ممكن يبقى ساعات؛ أول ١٢ ألف حرف
 *  بيمسك الفكرة كلها وبيسيب الطلب في حدود معقولة. */
const MAX_SOURCE = 12_000

export const SHAPES: ShapeSpec[] = [
  {
    id: 'carousel',
    label: 'كاروسيل',
    hint: '٦–٨ شرائح، كل واحدة عنوان ونصها، وآخرها Call to Action، وتحتها Caption وهاشتاجات',
    typeId: 'social',
    formatId: 'carousel',
    fileLabel: 'كاروسيل',
    instruction: `حوّل النص ده لكاروسيل من ٦ لـ ٨ شرائح.
كل شريحة على سطرين: أول سطر عنوان الشريحة قصير، والتاني نصها في سطر أو سطرين.
أول شريحة هي الـHook، وآخر شريحة فيها Call to Action واحد.
بعد الشرائح اكتب Caption في سطرين، وبعده ٣–٥ هاشتاجات على سطر واحد.`,
  },
  {
    id: 'posts',
    label: 'بوستات',
    hint: '٣ بوستات، كل واحد Hook ونص وCall to Action',
    typeId: 'social',
    formatId: 'post',
    fileLabel: 'بوستات',
    instruction: `اكتب ٣ بوستات من النص ده، وكل بوست ياخد زاوية مختلفة عن التاني.
كل بوست: سطر Hook، وبعده النص في ٣–٥ أسطر، وبعده Call to Action في سطر.
افصل بين البوستات بسطر فيه --- بس.`,
  },
  {
    id: 'article',
    label: 'مقال',
    hint: 'مقال ٥٠٠–٨٠٠ كلمة بعنوان وعناوين فرعية',
    typeId: 'corporate',
    formatId: 'article',
    fileLabel: 'مقال',
    instruction: `اكتب مقال من ٥٠٠ لـ ٨٠٠ كلمة من النص ده.
ابدأ بعنوان، وبعده ٣–٥ عناوين فرعية، وتحت كل عنوان فقرة أو فقرتين قصيرتين.
اختم بجملة ختام واحدة من غير Call to Action بيعي.`,
  },
]

export const shapeById = (id: ShapeId) => SHAPES.find(shape => shape.id === id) ?? SHAPES[0]

/** طلب الكتابة: تعليمات الشكل، وتحتها نص التفريغ نفسه. */
export function briefFor(shape: ShapeSpec, transcript: string) {
  const source = String(transcript || '').trim().slice(0, MAX_SOURCE)
  return `${shape.instruction}\n\nالنص:\n${source}`
}

type Writer = (input: { typeId: string; formatId: string; brief: string }) => Promise<Journey | null>

export type DeriveResult = { ok: true; output: DerivedOutput } | { ok: false; error: string; quota?: boolean }

// عطلة لحظية من المزوّد (٥٠٣، ازدحام، مهلة): محاولة تانية بعد ٤ ثواني قبل ما
// نقول للشخص إنها فشلت. حصة خلصت (429) مش عطلة — بتظهر على طول.
const TRANSIENT = /503|UNAVAILABLE|high demand|overload|overloaded|timeout|aborted|مشغول|تأخر/i
const RETRY_WAIT_MS = 4_000

export async function generateShape(write: Writer, shape: ShapeSpec, transcript: string): Promise<DeriveResult> {
  if (!String(transcript || '').trim()) return { ok: false, error: 'مفيش نص في التفريغ ده.' }
  let journey: Journey | null = null
  let lastError = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      journey = await write({ typeId: shape.typeId, formatId: shape.formatId, brief: briefFor(shape, transcript) })
      lastError = ''
    } catch (err) {
      journey = null
      lastError = err instanceof Error && err.message ? err.message : 'تعذّر الوصول للمحرك.'
    }
    const failed = !journey || journey.engine !== 'model' || !journey.body.trim()
    const reason = lastError || (journey && (journey.failure || '') ) || ''
    // نجح، أو فشل لسبب مش لحظي: مفيش محاولة تانية.
    if (!failed || !TRANSIENT.test(reason)) break
    if (attempt === 0) await new Promise<void>(resolve => setTimeout(resolve, RETRY_WAIT_MS))
  }
  if (!journey && lastError) return { ok: false, error: lastError }
  if (!journey) return { ok: false, error: 'مقدرناش نجهّز الطلب. راجع هوية العلامة والسوق.' }
  if (journey.blocked) return { ok: false, error: (journey.warnings || []).join(' ') || 'الطلب اتوقف قبل المحرك.' }
  // المحرك بس هو اللي بيكتب: نص المُجمِّع مش بديل هنا، ومش بيتعرض على إنه من المحرك.
  if (journey.engine !== 'model' || !journey.body.trim()) {
    return {
      ok: false,
      quota: journey.quota === true,
      error: journey.quota ? 'حصة المحرك خلصت لهذا اليوم.' : (journey.failure || 'المحرك ما كتبش الشكل ده. جرّب تاني.'),
    }
  }
  return {
    ok: true,
    output: {
      shape: shape.id,
      title: journey.title || '',
      body: journey.body,
      cta: journey.cta || '',
      score: journey.score || 0,
      notes: (journey.notes || []).slice(0, 5),
      at: new Date().toISOString(),
    },
  }
}

/** النص الكامل للشكل: العنوان، والمتن، وCall to Action لو فيه. */
export const shapeText = (output: DerivedOutput) =>
  [output.title, output.body, output.cta].map(part => String(part || '').trim()).filter(Boolean).join('\n\n')
