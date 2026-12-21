// Frontend-only data layer for the Brand DNA module.
// One provider holds the seeded entities, so a backend can later replace this file
// with API calls and the screens keep their shapes.
import { createContext, useContext, useState, type ReactNode } from 'react'
import {
  auditLog as seedAudit,
  brand,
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
  type GlossaryTerm,
  type Market,
  type WritingProfile,
} from '../../data/brand'

type FieldValues = Record<string, string>

const valuesOf = (fields: DnaField[]): FieldValues =>
  Object.fromEntries(fields.map(f => [f.id, f.value]))

const nextLabel = (versions: DnaVersion[]) => {
  const last = versions[0]?.label ?? 'V1.0'
  const [major, minor] = last.replace('V', '').split('.').map(Number)
  return `V${major}.${(minor ?? 0) + 1}`
}

const nowStamp = () =>
  new Intl.DateTimeFormat('ar-EG-u-nu-arab', {
    day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(new Date())

const marketStatus = (coverage: number): Market['status'] =>
  coverage >= 85 ? 'complete' : coverage >= 60 ? 'partial' : 'missing'

interface BrandStore {
  brandName: string
  fields: DnaField[]
  versions: DnaVersion[]
  audit: AuditEntry[]
  profiles: WritingProfile[]
  markets: Market[]
  questions: DiscoveryQuestion[]
  docs: DiscoveryDoc[]
  extracts: ExtractedField[]
  notice: string
  completion: number
  activeVersion: DnaVersion
  pendingFields: DnaField[]
  setField: (id: string, value: string) => void
  saveDraft: () => void
  approve: (reason: string) => DnaVersion
  revertTo: (versionId: string) => void
  saveProfile: (profile: WritingProfile) => void
  approveProfile: (id: string) => void
  updateMarket: (id: string, patch: Partial<Market>) => void
  addTerm: (marketId: string, term: Omit<GlossaryTerm, 'id'>) => void
  removeTerm: (marketId: string, termId: string) => void
  answerQuestion: (id: string, answer: string) => void
  addDoc: (name: string) => void
  toggleExtract: (id: string) => void
  acceptAllExtracts: () => void
  notify: (message: string) => void
}

const Ctx = createContext<BrandStore | null>(null)

export function BrandDataProvider({ children }: { children: ReactNode }) {
  const [fields, setFields] = useState<DnaField[]>(seedFields)
  const [baseline, setBaseline] = useState<FieldValues>(valuesOf(seedFields))
  const [versions, setVersions] = useState<DnaVersion[]>(seedVersions)
  const [audit, setAudit] = useState<AuditEntry[]>(seedAudit)
  const [profiles, setProfiles] = useState<WritingProfile[]>(seedProfiles)
  const [markets, setMarkets] = useState<Market[]>(seedMarkets)
  const [questions, setQuestions] = useState<DiscoveryQuestion[]>(seedQuestions)
  const [docs, setDocs] = useState<DiscoveryDoc[]>(seedDocs)
  const [extracts, setExtracts] = useState<ExtractedField[]>(seedExtracts)
  const [notice, setNotice] = useState('')

  const notify = (message: string) => {
    setNotice(message)
    window.setTimeout(() => setNotice(current => (current === message ? '' : current)), 4200)
  }

  const setField = (id: string, value: string) =>
    setFields(current =>
      current.map(f => (f.id === id ? { ...f, value, status: f.value === value ? f.status : 'draft' } : f)),
    )

  const saveDraft = () => {
    setFields(current => current.map(f => (f.value !== baseline[f.id] ? { ...f, status: 'draft' } : f)))
    notify('تم حفظ التغييرات كمسودة. لا يظهر أي تعديل في الـDNA المعتمد قبل الاعتماد.')
  }

  const approve = (reason: string) => {
    const changed = fields.filter(f => f.value !== baseline[f.id])
    const version: DnaVersion = {
      id: `v-${Date.now()}`,
      label: nextLabel(versions),
      createdAt: nowStamp(),
      author: 'سارة العتيبي',
      reason: reason || 'تحديث من إدارة ذكاء العلامة.',
      status: 'active',
      contentCount: 0,
      changes: changed.map(f => ({ field: f.label, before: baseline[f.id] || '—', after: f.value })),
    }
    setVersions(current => [version, ...current.map(v => ({ ...v, status: 'archived' as const }))])
    setFields(current => current.map(f => ({ ...f, status: 'approved' as const })))
    setBaseline(valuesOf(fields))
    setAudit(current => [
      { id: `a-${Date.now()}`, at: nowStamp(), actor: 'سارة العتيبي', action: 'اعتمد إصدارًا جديدًا من الـDNA', target: version.label, versionId: version.id },
      ...current,
    ])
    notify(`تم اعتماد ${version.label} ونشره. المحتوى الجديد سيستخدم هذا الإصدار.`)
    return version
  }

  const revertTo = (versionId: string) => {
    const target = versions.find(v => v.id === versionId)
    if (!target) return
    const version: DnaVersion = {
      id: `v-${Date.now()}`,
      label: nextLabel(versions),
      createdAt: nowStamp(),
      author: 'سارة العتيبي',
      reason: `رجوع إلى ${target.label}: ${target.reason}`,
      status: 'active',
      contentCount: 0,
      changes: target.changes.map(c => ({ field: c.field, before: c.after, after: c.before })),
    }
    setVersions(current => [version, ...current.map(v => ({ ...v, status: 'archived' as const }))])
    setAudit(current => [
      { id: `a-${Date.now()}`, at: nowStamp(), actor: 'سارة العتيبي', action: `رجع إلى إصدار سابق (${target.label})`, target: version.label, versionId: version.id },
      ...current,
    ])
    notify(`تم إنشاء ${version.label} كنسخة رجوع عن ${target.label}. الإصدارات القديمة تبقى في السجل.`)
  }

  const saveProfile = (profile: WritingProfile) => {
    setProfiles(current => current.map(p => (p.id === profile.id ? { ...profile, status: profile.status === 'approved' ? 'approved' : 'review' } : p)))
    notify('تم حفظ نمط الكتابة. النمط بانتظار الاعتماد قبل استخدامه في التوليد.')
  }

  const approveProfile = (id: string) => {
    setProfiles(current => current.map(p => (p.id === id ? { ...p, status: 'approved' } : p)))
    const profile = profiles.find(p => p.id === id)
    setAudit(current => [
      { id: `a-${Date.now()}`, at: nowStamp(), actor: 'سارة العتيبي', action: 'اعتمد نمط كتابة', target: profile?.name ?? id },
      ...current,
    ])
    notify('تم اعتماد النمط. أصبح متاحًا لمحرر المحتوى.')
  }

  const updateMarket = (id: string, patch: Partial<Market>) =>
    setMarkets(current => current.map(m => (m.id === id ? { ...m, ...patch } : m)))

  const addTerm = (marketId: string, term: Omit<GlossaryTerm, 'id'>) => {
    setMarkets(current =>
      current.map(m => {
        if (m.id !== marketId) return m
        const coverage = Math.min(100, m.coverage + 6)
        return { ...m, glossary: [...m.glossary, { ...term, id: `g-${Date.now()}` }], coverage, status: marketStatus(coverage) }
      }),
    )
    notify('أُضيف المصطلح إلى معجم السوق.')
  }

  const removeTerm = (marketId: string, termId: string) => {
    setMarkets(current =>
      current.map(m => {
        if (m.id !== marketId) return m
        const coverage = Math.max(0, m.coverage - 6)
        return { ...m, glossary: m.glossary.filter(t => t.id !== termId), coverage, status: marketStatus(coverage) }
      }),
    )
    notify('حُذف المصطلح من المعجم.')
  }

  const answerQuestion = (id: string, answer: string) =>
    setQuestions(current => current.map(q => (q.id === id ? { ...q, answer, state: 'answered' } : q)))

  const addDoc = (name: string) => {
    const id = `d-${Date.now()}`
    setDocs(current => [{ id, name, type: name.split('.').pop()?.toUpperCase() ?? 'PDF', size: '١.١ ميجابايت', status: 'processing', fields: 0 }, ...current])
    window.setTimeout(() => {
      setDocs(current => current.map(d => (d.id === id ? { ...d, status: 'extracted', fields: 4 } : d)))
      setExtracts(current => [
        { id: `x-${Date.now()}`, label: 'حقيقة مستخرجة', value: 'المحمصة تعمل مع مزارع واحد لكل موسم.', confidence: 71, source: name, accepted: false },
        ...current,
      ])
      notify(`اكتمل استخراج ${name}. راجع الحقول قبل الاعتماد.`)
    }, 2200)
  }

  const toggleExtract = (id: string) =>
    setExtracts(current => current.map(x => (x.id === id ? { ...x, accepted: !x.accepted } : x)))

  const acceptAllExtracts = () => {
    setExtracts(current => current.map(x => ({ ...x, accepted: true })))
    notify('قُبلت كل الحقول المستخرجة. يمكنك اعتمادها في الخطوة الأخيرة.')
  }

  const completion = Math.round((fields.filter(f => f.value.trim().length > 0).length / fields.length) * 100)
  const activeVersion = versions.find(v => v.status === 'active') ?? versions[0]
  const pendingFields = fields.filter(f => f.value !== baseline[f.id])

  const value: BrandStore = {
    brandName: brand.name,
    fields, versions, audit, profiles, markets, questions, docs, extracts, notice,
    completion, activeVersion, pendingFields,
    setField, saveDraft, approve, revertTo, saveProfile, approveProfile,
    updateMarket, addTerm, removeTerm, answerQuestion, addDoc, toggleExtract, acceptAllExtracts, notify,
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useBrandData() {
  const store = useContext(Ctx)
  if (!store) throw new Error('useBrandData must be used inside BrandDataProvider')
  return store
}
