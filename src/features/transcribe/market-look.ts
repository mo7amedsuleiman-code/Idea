// العالم البصري للسوق: الصورة لازم تشبه البلد اللي المحتوى بيتكتب لها، مش
// ستوك عام. السطور دي بتتبعت مع بريف الصورة كستايل، فالمحرك بيوصف المكان
// والضوء واللبس والتفاصيل اللي بتتقري كسوق معيّن.
//
// القاعدة: المكان واللبس والضوء والأدوات — مش أوصاف لبشر ولا كليشيهات
// (جمل في الصحرا، رقص شعبي، خيام) إلا لو الموضوع نفسه عن كده.

const LOOKS: Record<string, string> = {
  sa: 'Saudi Arabia: modern Gulf interiors and majlis seating, limestone and sand tones, bright desert daylight, everyday thobe and abaya in real scenes, Arabic coffee and dates, Riyadh and Jeddah streetscapes',
  ae: 'United Arab Emirates: Dubai and Abu Dhabi skylines, glass and marble interiors, bright clean daylight, kandura and abaya in formal scenes, marina and mall settings',
  eg: 'Egypt: Cairo apartments and balconies, warm ochre afternoon light, Nile views, busy street life, everyday Egyptian clothing, tea glasses and metro scenes',
  jo: 'Jordan: Amman stone houses and hillside streets, olive trees, cool clear daylight, everyday Levantine clothing, coffee cups and courtyard scenes',
}

/** سطر العالم البصري للسوق، أو فاضي لو السوق مش معروف. */
export const marketLook = (marketId?: string | null): string => LOOKS[String(marketId || '').trim()] || ''

/** الستايل اللي بيتبعت للمحرك: عالم السوق، وستايل العلامة لو ليها واحد،
 *  وجودة تصوير ثابتة — كلهم في سطر واحد. مفيش حروف ولا لوجو في الصورة. */
export const imageStyleFor = (marketId: string | null | undefined, brandStyle?: string | null): string =>
  [marketLook(marketId), String(brandStyle || '').trim(), 'editorial photography, natural daylight, shallow depth of field, high detail, no text, no letters, no logo']
    .filter(Boolean)
    .join(', ')
