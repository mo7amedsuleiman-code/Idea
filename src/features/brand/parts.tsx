import { t as tr } from '../../i18n'
import { useEffect, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Loader2, Lock, Plus, RefreshCw } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import type { Status } from '../../data/brand'

export type ScreenState = 'ready' | 'loading' | 'empty' | 'error' | 'forbidden'

// Every screen accepts ?state=loading|empty|error|forbidden so each spec state can be
// inspected without a backend. Without the param the screen loads normally.
export function useScreenState(): { state: ScreenState; retry: () => void } {
  const [params, setParams] = useSearchParams()
  const [booting, setBooting] = useState(true)
  const forced = params.get('state')
  useEffect(() => {
    const timer = window.setTimeout(() => setBooting(false), 420)
    return () => window.clearTimeout(timer)
  }, [])
  const retry = () => {
    const next = new URLSearchParams(params)
    next.delete('state')
    setBooting(true)
    setParams(next, { replace: true })
    window.setTimeout(() => setBooting(false), 500)
  }
  if (forced === 'loading' || forced === 'empty' || forced === 'error' || forced === 'forbidden') {
    return { state: forced, retry }
  }
  return { state: booting ? 'loading' : 'ready', retry }
}

export function ScreenHead({ eyebrow, title, subtitle, actions }: { eyebrow: string; title: string; subtitle: string; actions?: ReactNode }) {
  return <div className="bi-head">
    <div className="bi-head-copy">
      <div className="eyebrow"> {eyebrow}</div>
      <h1>{title}</h1>
      <p>{subtitle}</p>
    </div>
    {actions && <div className="bi-head-actions">{actions}</div>}
  </div>
}

export function StatusBadge({ status }: { status: Status }) {
  const map: Record<Status, { tone: 'success' | 'warning' | 'info'; label: string }> = {
    approved: { tone: 'success', label: 'معتمد' },
    review: { tone: 'warning', label: 'يحتاج مراجعة' },
    draft: { tone: 'info', label: 'مسودة' },
  }
  const item = map[status]
  return <Badge tone={item.tone}>{tr(item.label)}</Badge>
}

export function Toast({ message }: { message: string }) {
  if (!message) return null
  return <div className="inline-success bi-toast"><CheckCircle2 size={15} /> {message}</div>
}

export function Skeletons({ rows = 3 }: { rows?: number }) {
  return <div className="bi-skeleton-wrap" aria-busy="true" aria-label={tr('جارٍ التحميل')}>
    <div className="bi-skeleton bi-skeleton-head" />
    <div className="bi-skeleton-grid">
      {Array.from({ length: rows }).map((_, i) => <div className="bi-skeleton bi-skeleton-card" key={i} />)}
    </div>
    <div className="bi-skeleton bi-skeleton-line" />
    <div className="bi-skeleton bi-skeleton-line short" />
  </div>
}

export function LoadingInline({ label = 'جارٍ التحميل' }: { label?: string }) {
  return <div className="bi-loading-inline"><Loader2 size={16} className="bi-spin" /> {label}…</div>
}

export function EmptyState({ title, text, action, icon }: { title: string; text: string; action?: ReactNode; icon?: ReactNode }) {
  return <div className="bi-state">
    <div className="bi-state-icon">{icon ?? <Plus size={20} />}</div>
    <h3>{title}</h3>
    <p>{text}</p>
    {action}
  </div>
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  return <div className="bi-state">
    <div className="bi-state-icon danger"><AlertTriangle size={20} /></div>
    <h3>{tr('تعذّر تحميل بيانات العلامة')}</h3>
    <p>{tr('انقطع الاتصال بخدمة هوية العلامة التجارية. لا يوجد أي تغيير محفوظ من هذه المحاولة.')}</p>
    <button className="button button-outline" onClick={onRetry}><RefreshCw size={15} />{tr('إعادة المحاولة')}</button>
  </div>
}

export function ForbiddenState() {
  return <div className="bi-state">
    <div className="bi-state-icon warning"><Lock size={20} /></div>
    <h3>{tr('مفيش صلاحية للوصول')}</h3>
    <p>{tr('دورك الحالي «مشاهد للقراءة فقط». تعديل هوية العلامة التجارية متاح لمدير العلامة ومالك المساحة.')}</p>
    <button className="button button-outline" onClick={() => window.history.back()}>{tr('رجوع')}</button>
  </div>
}

export function Tabs<T extends string>({ items, value, onChange }: { items: { id: T; label: string; badge?: string }[]; value: T; onChange: (id: T) => void }) {
  return <div className="bi-tabs" role="tablist">
    {items.map(item => <button key={item.id} role="tab" aria-selected={value === item.id} className={`bi-tab ${value === item.id ? 'active' : ''}`} onClick={() => onChange(item.id)}>
      {item.label}
      {item.badge && <span className="bi-tab-badge">{item.badge}</span>}
    </button>)}
  </div>
}

export function Progress({ value, tone = 'blue' }: { value: number; tone?: 'blue' | 'green' | 'amber' }) {
  return <div className={`bi-progress ${tone}`}><i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>
}

export function Modal({ title, children, onClose, footer }: { title: string; children: ReactNode; onClose: () => void; footer: ReactNode }) {
  return <div className="modal-backdrop" onClick={onClose}>
    <div className="modal-card bi-modal" onClick={e => e.stopPropagation()}>
      <div className="modal-head"><h3>{title}</h3><button className="icon-button" onClick={onClose} aria-label={tr('إغلاق')}>×</button></div>
      {children}
      <div className="bi-modal-footer">{footer}</div>
    </div>
  </div>
}
