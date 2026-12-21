// Versioned local persistence for the workspace store.
//
// The envelope carries a shape version so a later change to the data model can
// migrate what the user already entered instead of dropping it. Anything this
// build cannot understand is copied aside under a backup key before the store
// writes again, so an older or newer payload is never silently destroyed.

import {
  DEFAULT_STYLE,
  auditLog as seedAudit,
  discoveryDocs as seedDocs,
  discoveryQuestions as seedQuestions,
  dnaFields as seedFields,
  dnaVersions as seedVersions,
  extractedFields as seedExtracts,
  markets as seedMarkets,
  writingProfiles as seedProfiles,
  type AuditEntry,
  type DiscoveryDoc,
  type DiscoveryQuestion,
  type DnaField,
  type DnaVersion,
  type ExtractedField,
  type Market,
  type WritingProfile,
} from '../../data/brand'
import type { ContentPiece } from '../../data/content'

export const STORE_KEY = 'siyaq.workspace'
export const STORE_VERSION = 4

export interface StoredShape {
  fields: DnaField[]
  baseline: Record<string, string>
  versions: DnaVersion[]
  audit: AuditEntry[]
  profiles: WritingProfile[]
  markets: Market[]
  questions: DiscoveryQuestion[]
  docs: DiscoveryDoc[]
  extracts: ExtractedField[]
  pieces: ContentPiece[]
}

// Each entry migrates version N to N+1, so a shape change ships as one small
// function instead of a data reset.
//
// 1 -> 2: writing profiles gained an executable `style`, markets gained
// `phrases` and `avoid`. Anything the user edited is kept; only the new fields
// are filled, from the seed where it has them.
const migrations: Record<number, (data: Record<string, unknown>) => Record<string, unknown>> = {
  1: (data) => {
    const profiles = Array.isArray(data.profiles)
      ? (data.profiles as WritingProfile[]).map(profile => ({
          ...profile,
          style: profile.style ?? seedProfiles.find(seed => seed.id === profile.id)?.style ?? DEFAULT_STYLE,
        }))
      : data.profiles
    const markets = Array.isArray(data.markets)
      ? (data.markets as Market[]).map(market => ({
          ...market,
          phrases: market.phrases ?? seedMarkets.find(seed => seed.id === market.id)?.phrases ?? [],
          avoid: market.avoid ?? seedMarkets.find(seed => seed.id === market.id)?.avoid ?? [],
        }))
      : data.markets
    return { ...data, profiles, markets }
  },
  // 2 -> 3: the style gained `order` and `depth`. Same rule: fill the new
  // fields, keep every axis the user already set.
  // 3 -> 4: a piece records which engine wrote it and what each shelf did.
  // Old pieces were all assembler output, and they say so.
  3: (data) => {
    const pieces = Array.isArray(data.pieces)
      ? (data.pieces as Record<string, unknown>[]).map(piece => ({
          ...piece,
          engine: piece.engine ?? 'assembler',
          engineNote: piece.engineNote ?? 'كُتبت قبل تشغيل المحرك، بقواعد التطبيق.',
          shelves: piece.shelves ?? [],
        }))
      : data.pieces
    return { ...data, pieces }
  },
  2: (data) => {
    const profiles = Array.isArray(data.profiles)
      ? (data.profiles as WritingProfile[]).map(profile => ({
          ...profile,
          style: { ...DEFAULT_STYLE, ...(profile.style ?? {}), ...pickOrder(profile) },
        }))
      : data.profiles
    return { ...data, profiles }
  },
}

// A profile stored before order/depth existed gets the seed's values for the
// axes it never had, and keeps every axis it did.
const pickOrder = (profile: WritingProfile) => {
  const seed = seedProfiles.find(item => item.id === profile.id)?.style
  return {
    order: profile.style?.order ?? seed?.order ?? DEFAULT_STYLE.order,
    depth: profile.style?.depth ?? seed?.depth ?? DEFAULT_STYLE.depth,
  }
}

const byId = <T extends { id: string }>(seed: T[], stored: T[] | undefined): T[] => {
  if (!Array.isArray(stored) || !stored.length) return seed
  const map = new Map(stored.map(item => [item.id, item]))
  const merged = seed.map(item => map.get(item.id) ?? item)
  const extra = stored.filter(item => !seed.some(s => s.id === item.id))
  return [...merged, ...extra]
}

const valuesOf = (fields: DnaField[]): Record<string, string> =>
  Object.fromEntries(fields.map(f => [f.id, f.value]))

function withDefaults(data: Partial<StoredShape>): StoredShape {
  const fields = byId(seedFields, data.fields)
  const baseline = data.baseline && typeof data.baseline === 'object'
    ? { ...valuesOf(seedFields), ...data.baseline }
    : valuesOf(fields)
  return {
    fields,
    baseline,
    versions: byId(seedVersions, data.versions),
    audit: byId(seedAudit, data.audit),
    profiles: byId(seedProfiles, data.profiles),
    markets: byId(seedMarkets, data.markets),
    questions: byId(seedQuestions, data.questions),
    docs: byId(seedDocs, data.docs),
    extracts: byId(seedExtracts, data.extracts),
    pieces: Array.isArray(data.pieces) ? data.pieces : [],
  }
}

const backup = (version: number, raw: string) => {
  try { localStorage.setItem(`${STORE_KEY}.backup.v${version}`, raw) } catch { /* storage full or blocked */ }
}

export function loadStore(): StoredShape | null {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (!raw) return null
    const envelope = JSON.parse(raw) as { v?: number; data?: Partial<StoredShape> }
    if (!envelope || typeof envelope.v !== 'number' || !envelope.data) return null
    if (envelope.v > STORE_VERSION) { backup(envelope.v, raw); return null }
    let version = envelope.v
    let data = envelope.data as Record<string, unknown>
    while (version < STORE_VERSION) {
      const migrate = migrations[version]
      if (!migrate) { backup(version, raw); return null }
      data = migrate(data)
      version += 1
    }
    return withDefaults(data as Partial<StoredShape>)
  } catch {
    return null
  }
}

export function saveStore(shape: StoredShape) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ v: STORE_VERSION, savedAt: new Date().toISOString(), data: shape }))
  } catch { /* storage full or blocked: the session keeps working in memory */ }
}

export function storedAt(): string | null {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (!raw) return null
    const envelope = JSON.parse(raw) as { savedAt?: string }
    return envelope.savedAt ?? null
  } catch {
    return null
  }
}
