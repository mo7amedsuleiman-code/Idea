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

/** الطبقات الست اللي بيشتغل عليها المحرك. كل قيمة نص أو فاضي؛ الفاضي ما بيتبعتش. */
export const buildLayers = (input: LayerInput): BrandLayers => {
  const { fields } = input
  const market = input.market
  const profile = input.profile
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
    },
    audience: {
      audienceName: input.audience?.name || value(fields, 'f-audience'),
      summary: input.audience?.summary ?? '',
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
      facts: value(fields, 'f-facts'),
      rules: (profile?.rules ?? []).map(r => (r.text ?? '').trim()).filter(Boolean).join('، '),
    },
  }
}

/** عدد الحروف اللي الطبقات كلها هتاخدها لو اتبعتت. الشاشة بتستخدمه للعرض بس. */
export const layersChars = (layers: BrandLayers) =>
  Object.values(layers).reduce((total: number, layer: Record<string, string>) => total + Object.values(layer).reduce((sum: number, v: string) => sum + String(v ?? '').length, 0), 0)
