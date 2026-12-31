// العالم البصري للسوق: الصورة لازم تشبه البلد اللي المحتوى بيتكتب لها، مش
// ستوك عام — بس بشروط، لأن السوق مش صح على كل صورة.
//
// القاعدة: المكان واللبس والضوء والأدوات — مش أوصاف لبشر ولا كليشيهات
// (جمل في الصحرا، رقص شعبي، خيام) إلا لو الموضوع نفسه عن كده.

const LOOKS: Record<string, string> = {
  sa: 'Saudi Arabia: modern Gulf interiors and majlis seating, limestone and sand tones, bright desert daylight, everyday thobe and abaya in real scenes, Arabic coffee and dates, Riyadh and Jeddah streetscapes',
  ae: 'United Arab Emirates: Dubai and Abu Dhabi skylines, glass and marble interiors, bright clean daylight, kandura and abaya in formal scenes, marina and mall settings',
  eg: 'Egypt: Cairo apartments and balconies, warm ochre afternoon light, Nile views, busy street life, everyday Egyptian clothing, tea glasses and metro scenes',
  jo: 'Jordan: Amman stone houses and hillside streets, olive trees, cool clear daylight, everyday Levantine clothing, coffee cups and courtyard scenes',
}

/** كلمات معناها إن الصورة مش مشهد: منتج على خلفية، رسم، جدول، واجهة. */
const NOT_A_SCENE = /منتج|منتجات|عبوة|عبوات|كيس|أكياس|كرتون|علبة|سعر|أسعار|خصم|عرض خاص|لوجو|شعار|أيقونة|مخطط|رسم بياني|جدول|واجهة|شاشة|سكرين|تطبيق|خلفية سادة|استوديو|package|product|flat lay|diagram|chart|ui|screenshot/i

/**
 * عالم السوق البصري — بشروط:
 * 1. على المشاهد بس: مكان، ناس، أكل، شوارع، تفاصيل من البلد. مش على صورة
 *    منتج أو خلفية سادة أو رسم أو جدول أو واجهة.
 * 2. ستايل العلامة وموضوع الشريحة بيغلبوه: لو العلامة ليها ستايل، السوق ما
 *    بيتحطش خالص — مش بيتخلط معاه.
 * 3. السوق سوق العلامة (سوق المساحة)، مش سوق المستخدم ولا التفريغ.
 * 4. لما يتشال، بيتشال كله: مفيش جزء منه بيفضل في الطلب.
 */
export const marketLookFor = (input: { text?: string; marketId?: string | null; brandStyle?: string | null }): string => {
  const look = LOOKS[String(input.marketId || '').trim()] || ''
  if (!look) return ''
  if (String(input.brandStyle || '').trim()) return ''
  if (NOT_A_SCENE.test(String(input.text || ''))) return ''
  return look
}

/** الستايل اللي بيتبعت للمحرك: عالم السوق لما ينطبق، وستايل العلامة لو ليه
 *  ستايل، وجودة تصوير ثابتة. مفيش حروف ولا لوجو في الصورة. */
export const imageStyleFor = (input: { text?: string; marketId?: string | null; brandStyle?: string | null }): string =>
  [marketLookFor(input), String(input.brandStyle || '').trim(), 'editorial photography, natural daylight, shallow depth of field, high detail, no text, no letters, no logo']
    .filter(Boolean)
    .join(', ')

/** وصف الصور المرجعية اللي رفعها صاحب العلامة، كسطر واحد يدخل بريف الصورة:
 *  المكان والمنتج والناس اللي العلامة عايزة تتشبه بيهم. */
export const referencesLine = (references?: { caption?: string }[] | null): string => {
  const lines = (references || []).map(item => String(item?.caption || '').trim()).filter(Boolean).slice(0, 6)
  return lines.length ? `match the brand's own reference photos: ${lines.join('; ')}` : ''
}
