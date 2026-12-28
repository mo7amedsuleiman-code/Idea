// طبقات هوية العلامة: نفس المادة اللي كانت بتتبعت مسطحة، مقسومة إلى طبقات،
// والوركر هو اللي بيختار منها حسب نوع المحتوى والهدف.
//
// الشاشة ما بتقررش إيه اللي يوصل للمحرك — بتبعت الطبقات كلها، والقرار في
// الوركر (LAYER_PLAN جوه siyaq-worker). لو الوركر قديم، بياخد النص المسطح
// زي الأول، فمفيش نص بيتقطع في الطريق.
import type { DnaField, Market, WritingProfile } from '../../data/brand'

export interface BrandLayers {
  core: Record<string, string>
  voice: Record<string, string>
  audience: Record<string, string>
  market: Record<string, string>
  channel: Record<string, string>
  restrictions: Record<string, string>
}

export interface LayerInput {
  fields: DnaField[]
  brandName: string
  market?: Market
  profile?: WritingProfile
  channelLabel?: string
  shape?: string
  audience?: { name: string; summary?: string; needs?: string[]; objections?: string[] }
}

const value = (fields: DnaField[], id: string) => (fields.find(f => f.id === id)?.value ?? '').trim()

// أسطر اتضافت من الشاشة (شرائح جمهور، حقائق وقيود): الاسم وبعده التفاصيل.
const entryLines = (fields: DnaField[], prefix: string) =>
  fields
    .filter(field => field.id.startsWith(prefix) && field.value.trim())
    .map(field => `${field.label}: ${field.value.trim()}`)

/** مفاتيح الطبقات اللي الاستوديو يقدر يقفلها. المقفول بيتشال من الطلب خالص. */
export const OMIT_KEYS = ['examples', 'identity', 'tone', 'dialect', 'audience', 'restrictions', 'framework'] as const
export type OmitKey = (typeof OMIT_KEYS)[number]

/** تعديل قيمة طبقة للطلب ده وحده: مش بتتكتب على هوية العلامة. */
export interface LayerOverrides {
  identity?: string
  tone?: string
  audience?: string
  restrictions?: string
  facts?: string
}

const clean = (value?: string) => (typeof value === 'string' ? value.trim() : '')

/** التعديلات بتتحط على الطبقات بعد ما تتبني، قبل ما تتبعت. */
export const applyOverrides = (layers: BrandLayers, overrides?: LayerOverrides): BrandLayers => {
  if (!overrides) return layers
  const next: BrandLayers = {
    core: { ...layers.core },
    voice: { ...layers.voice },
    audience: { ...layers.audience },
    market: { ...layers.market },
    channel: { ...layers.channel },
    restrictions: { ...layers.restrictions },
  }
  if (overrides.identity !== undefined) next.core.about = clean(overrides.identity)
  if (overrides.tone !== undefined) next.voice.tone = clean(overrides.tone)
  if (overrides.audience !== undefined) next.audience.summary = clean(overrides.audience)
  if (overrides.restrictions !== undefined) next.restrictions.banned = clean(overrides.restrictions)
  if (overrides.facts !== undefined) next.restrictions.facts = clean(overrides.facts)
  return next
}

// سطور النص المسطّح اللي بتروح مع الطبقة المقفولة بتتشال منه كمان، وإلا النص
// المحفوظ يقول حاجة والمعاينة تقول حاجة تانية.
const OMIT_LINE_PREFIXES: Record<string, string[]> = {
  identity: ['العلامة:', 'القطاع:', 'عن العلامة:', 'الرؤية:', 'الرسالة:', 'التموضع:', 'الوعد:', 'ما يميّزها:'],
  tone: ['النبرة:', 'رسائل أساسية:', 'كلمات مفضلة:'],
  audience: ['الجمهور:', 'شرائح الجمهور:', 'يحتاج:', 'يعترض على:'],
  restrictions: ['كلمات ممنوعة:', 'ممنوعة في نمط الكتابة:', 'حقائق عن العلامة:', 'حقائق وقيود مسجّلة:', 'حقائق موثّقة:'],
  dialect: [],
}

export const stripOmittedLines = (text: string, omit?: string[]): string => {
  if (!omit || !omit.length) return text
  const prefixes = omit.flatMap(key => OMIT_LINE_PREFIXES[key] ?? [])
  if (!prefixes.length) return text
  return text.split('\n').filter(line => !prefixes.some(prefix => line.startsWith(prefix))).join('\n')
}

// نمط الكتابة بالكلام: نفس العبارات اللي الكاتب المحلي بيكتب بيها، عشان
// المحرك والشاشة يقولوا نفس الحكاية عن نفس النمط.
const styleLine = (profile?: WritingProfile): string => {
  const style = profile?.style
  if (!profile || !style) return ''
  const opener = style.opener === 'question' ? 'يفتح بسؤال' : style.opener === 'scene' ? 'يفتح بمشهد من حياة القارئ' : 'يفتح بالتموضع'
  const length = style.sentence === 'short' ? 'فكرة واحدة لكل فقرة' : style.sentence === 'long' ? 'ثلاث جمل في الفقرة' : 'فكرتان في الفقرة'
  const address = style.address === 'plural' ? 'يخاطب الجمع' : 'يخاطب المفرد'
  const closer = style.closer === 'question' ? 'يختم بسؤال' : style.closer === 'invitation' ? 'يختم بدعوة' : 'يختم بعبارة تقريرية'
  const order = style.order === 'proof-first' ? 'الدليل قبل الادعاء' : style.order === 'claim-first' ? 'الادعاء قبل الدليل' : 'الجمهور أولًا'
  const depth = style.depth === 'full' ? 'دليلان' : 'دليل واحد'
  const name = (profile.name ?? '').trim()
  const axes = [opener, length, address, closer, order, depth].filter(Boolean).join(' · ')
  return name ? `${name} — ${axes}` : axes
}

/** الطبقات الست اللي بيشتغل عليها المحرك. كل قيمة نص أو فاضي؛ الفاضي ما بيتبعتش. */
export const buildLayers = (input: LayerInput): BrandLayers => {
  const { fields } = input
  const market = input.market
  const profile = input.profile
  // الشرائح بتروح في «الوصف» جوه طبقة الجمهور، والحقائق في «حقائق» جوه القيود:
  // نفس المفاتيح اللي الوركر بيعرف لها لابل عربي، فمفيش مفتاح جديد بيوصل بلا اسم.
  const segments = entryLines(fields, 'f-aud-seg-').join('؛ ')
  const constraints = entryLines(fields, 'f-fact-row-')
  return {
    core: {
      name: input.brandName || value(fields, 'f-name'),
      sector: value(fields, 'f-sector'),
      about: value(fields, 'f-identity'),
      positioning: value(fields, 'f-pos'),
      promise: value(fields, 'f-promise'),
      differentiator: value(fields, 'f-diff'),
    },
    voice: {
      tone: value(fields, 'f-tone'),
      messages: value(fields, 'f-messages'),
      preferred: value(fields, 'f-preferred'),
      // نمط الكتابة نفسه (الافتتاحية، طول الجملة، المخاطبة، الخاتمة، الترتيب،
      // عمق الدليل) كان بيحكم الكاتب المحلي بس، وما كانش بيوصل للمحرك. بقى
      // سطر واحد بالكلام اللي الكاتب المحلي بيستخدمه، والوركر بيلابل عليه
      // «نمط الكتابة».
      style: styleLine(profile),
    },
    audience: {
      audienceName: input.audience?.name || value(fields, 'f-audience'),
      summary: input.audience?.summary ?? segments,
      needs: (input.audience?.needs ?? []).join('، '),
      objections: (input.audience?.objections ?? []).join('، '),
    },
    market: {
      marketName: market?.name ?? '',
      dialect: market?.dialect ?? profile?.dialect ?? '',
      formality: profile?.formality ?? '',
    },
    channel: {
      channelLabel: input.channelLabel ?? '',
      shape: input.shape ?? '',
    },
    restrictions: {
      banned: value(fields, 'f-banned'),
      styleBanned: (profile?.banned ?? []).map(w => w.trim()).filter(Boolean).join('، '),
      avoid: (market?.avoid ?? []).join('، '),
      facts: [value(fields, 'f-facts'), ...constraints].filter(Boolean).join('؛ '),
      rules: (profile?.rules ?? []).map(r => (r.text ?? '').trim()).filter(Boolean).join('، '),
    },
  }
}

/** عدد الحروف اللي الطبقات كلها هتاخدها لو اتبعتت. الشاشة بتستخدمه للعرض بس. */
export const layersChars = (layers: BrandLayers) =>
  Object.values(layers).reduce((total: number, layer: Record<string, string>) => total + Object.values(layer).reduce((sum: number, v: string) => sum + String(v ?? '').length, 0), 0)
