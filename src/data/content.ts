// One record per piece of content. Everything else in the app points here: the
// studio writes into it, review moves its status, the library lists it and the
// dashboard counts it. There is no second shape for content anywhere.

export type PieceStatus = 'draft' | 'review' | 'approved'

export interface Choice {
  id: string
  label: string
}

export const CONTENT_TYPES: (Choice & { hint: string })[] = [
  { id: 'social', label: 'منشور على وسائل التواصل', hint: 'مقدمة، دليل، ونداء قصير' },
  { id: 'article', label: 'مقال', hint: 'مقدمة وثلاثة أقسام وخلاصة' },
  { id: 'email', label: 'بريد إلكتروني', hint: 'موضوع، نص، وتوقيع' },
  { id: 'ad', label: 'إعلان قصير', hint: 'جملة واحدة ودليل' },
]

export const OBJECTIVES: Choice[] = [
  { id: 'awareness', label: 'زيادة الوعي' },
  { id: 'engagement', label: 'التفاعل' },
  { id: 'sales', label: 'زيادة المبيعات' },
  { id: 'educate', label: 'التثقيف' },
]

export const CHANNELS: Choice[] = [
  { id: 'instagram', label: 'إنستغرام' },
  { id: 'linkedin', label: 'لينكدإن' },
  { id: 'x', label: 'إكس' },
  { id: 'site', label: 'الموقع' },
  { id: 'mail', label: 'بريد إلكتروني' },
]

// One line of provenance: which stored value produced part of the text.
export interface TraceItem {
  source: string
  detail: string
}

export interface PieceHistory {
  at: string
  action: string
  by: string
  note?: string
}

export interface ContentPiece {
  id: string
  // what it is
  brandId: string
  brandName: string
  typeId: string
  typeLabel: string
  objectiveId: string
  objectiveLabel: string
  channelId: string
  channelLabel: string
  // what produced it
  profileId: string
  profileName: string
  marketId: string
  marketName: string
  audienceId: string
  audienceName: string
  dnaVersionId: string
  dnaVersionLabel: string
  brief: string
  // the text
  title: string
  body: string
  cta: string
  trace: TraceItem[]
  warnings: string[]
  // lifecycle
  status: PieceStatus
  version: number
  createdAt: string
  updatedAt: string
  approvedAt?: string
  approvedBy?: string
  history: PieceHistory[]
}

export const statusLabel: Record<PieceStatus, string> = {
  draft: 'مسودة',
  review: 'بانتظار المراجعة',
  approved: 'معتمد',
}

export const statusTone: Record<PieceStatus, 'neutral' | 'warning' | 'success'> = {
  draft: 'neutral',
  review: 'warning',
  approved: 'success',
}

export const formatWhen = (iso?: string) => {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('ar-EG-u-nu-arab', {
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
  }).format(date)
}

export const shortWhen = (iso?: string) => {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('ar-EG-u-nu-arab', { day: 'numeric', month: 'long', year: 'numeric' }).format(date)
}
