import { t } from '../../i18n'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronDown, Copy, Eye, Loader2 } from 'lucide-react'
import { arabicDigits } from '../../data/brand'
import { Modal } from '../brand/parts'
import { OMIT_KEYS, type LayerOverrides, type PromptPreview } from './shelves'

// كل مفتاح هنا بيشيل حاجة من الطلب خالص. الشغال هو الافتراضي، والمقفول بيتشال
// من الجسم نفسه، مش بيتبعت فاضي — عشان المحرك ما يشوفش سطر فاضي ويحسبه معلومة.
const COPY: Record<string, { label: string; hint: string; editable?: keyof LayerOverrides }> = {
  examples: { label: 'الأمثلة المرجعية', hint: 'الأقرب لطلبك من منشوراتك المعتمدة' },
  identity: { label: 'هوية العلامة', hint: 'الاسم والقطاع والوصف', editable: 'identity' },
  tone: { label: 'النبرة', hint: 'نبرة العلامة والرسائل', editable: 'tone' },
  dialect: { label: 'السوق واللهجة', hint: 'السوق ولهجة الكتابة' },
  audience: { label: 'الجمهور', hint: 'الشرائح والوصف', editable: 'audience' },
  restrictions: { label: 'القيود والحقائق', hint: 'الممنوعات والحقائق المسجّلة', editable: 'restrictions' },
  framework: { label: 'الإطار الكتابي', hint: 'الإطار اللي المحرك بيكتب بيه' },
}

export function RequestPanel(props: {
  values: Record<string, string>
  omit: string[]
  onToggle: (key: string, on: boolean) => void
  overrides: LayerOverrides
  onOverride: (key: keyof LayerOverrides, value: string | null) => void
  onPreview: () => void
  preview: PromptPreview | null
  busy: boolean
  error: string
  locked: boolean
}) {
  const { values, omit, onToggle, overrides, onOverride, onPreview, preview, busy, error, locked } = props
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')

  const copyAll = async () => {
    if (!preview) return
    const text = `=== رسالة النظام ===\n${preview.system}\n\n=== رسالة المستخدم ===\n${preview.user}`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return <div className="examples-block request-panel">
    <div className="examples-head">
      <div>
        <h3><Eye size={14} />{t('ما يُرسل للمحرك')}</h3>
        <p>{t('كل طبقة تقدر تقفلها لهذا الطلب وحده. المقفول بيتشال من الطلب خالص، والهوية نفسها ما تتغيّرش.')}</p>
      </div>
      <button type="button" className="button button-outline button-small" onClick={onPreview} disabled={busy || locked}>
        {busy ? <><Loader2 size={14} />{t('بجهّز المعاينة…')}</> : <><Eye size={14} />{t('معاينة بالحرف')}</>}
      </button>
    </div>

    <ul className="request-switches">
      {OMIT_KEYS.map(key => {
        const copy = COPY[key] ?? { label: key, hint: '' }
        const on = !omit.includes(key)
        const value = values[key] ?? ''
        const isEditing = editing === key
        return <li key={key} className={`request-switch${on ? '' : ' is-off'}`}>
          <div className="request-switch-head">
            <label className="request-toggle">
              <input type="checkbox" checked={on} disabled={locked} onChange={event => onToggle(key, event.target.checked)} />
              <span>{copy.label}</span>
            </label>
            <span className="request-switch-hint">{copy.hint}</span>
          </div>
          {on && copy.editable && (isEditing
            ? <div className="request-switch-edit">
                <textarea rows={2} value={draft} maxLength={220} onChange={event => setDraft(event.target.value)} />
                <div className="bi-field-actions">
                  <button type="button" className="button button-primary button-small" onClick={() => { onOverride(copy.editable as keyof LayerOverrides, draft); setEditing(null) }}>{t('حفظ لهذا الطلب')}</button>
                  <button type="button" className="button button-outline button-small" onClick={() => setEditing(null)}>{t('إلغاء')}</button>
                </div>
              </div>
            : <div className="request-switch-value">
                <span>{value || 'لسه فاضي — هيتبعت من غير سطر.'}</span>
                <button type="button" className="link-button" disabled={locked} onClick={() => { setDraft(overrides[copy.editable as keyof LayerOverrides] ?? value); setEditing(key) }}>{t('تعديل لهذا الطلب')}</button>
              </div>)}
          {on && !copy.editable && <div className="request-switch-value">
            <span>{key === 'examples'
              ? (values.examples || 'مفيش أمثلة مطابقة')
              : key === 'framework'
                ? (values.framework || 'المحرك يختار حسب الهدف والنوع')
                : (value || 'لسه فاضي')}</span>
            {key === 'examples' && <Link className="link-button" to="/content-studio">{t('اختَر الأمثلة فوق')}</Link>}
          </div>}
          {!on && <div className="request-switch-value request-switch-off">{t('مقفول: مش هيتبعت مع الطلب ده.')}</div>}
        </li>
      })}
    </ul>

    {error && <p className="examples-warn">{error}</p>}

    {preview && <div className="request-preview">
      <div className="examples-head">
        <div>
          <h3>{t('المعاينة — بالحرف اللي المحرك هيستلمه')}</h3>
          <p>{t('دي رسالتين: رسالة النظام ورسالة المستخدم. الضغط على «معاينة» ما بيستهلكش أي مكالمة ولا حصة.')}</p>
        </div>
        <div className="request-preview-actions">
          <span className="muted-note">{arabicDigits(preview.meta?.promptChars ?? 0)} حرفًا · {arabicDigits(preview.sections.filter(s => !s.excluded).length)} شريحة</span>
          <button type="button" className="button button-outline button-small" onClick={() => void copyAll()}>
            {copied ? <><Check size={14} />{t('اتنسخ')}</> : <><Copy size={14} />{t('انسخ الكل')}</>}
          </button>
          <button type="button" className="button button-outline button-small" onClick={() => setOpen(true)}>{t('افتح بالكامل')}</button>
        </div>
      </div>
      <div className="request-sections">
        {preview.sections.map(section => <details key={section.id} className={`request-section${section.excluded ? ' is-excluded' : ''}`}>
          <summary>
            <ChevronDown size={14} />
            <strong>{section.label}</strong>
            <span className={`request-badge${section.excluded ? ' off' : ''}`}>{section.excluded ? 'مستبعد' : 'مشمول'}</span>
            <span className="request-badge message">{section.message === 'system' ? 'رسالة النظام' : 'رسالة المستخدم'}</span>
          </summary>
          <pre className="request-section-text">{section.text || '—'}</pre>
        </details>)}
      </div>
    </div>}

    {open && preview && <Modal title={t('اللي هيتبعت للمحرك')} onClose={() => setOpen(false)} footer={<>
      <button className="button button-outline" onClick={() => setOpen(false)}>{t('قفل')}</button>
      <button className="button button-primary" onClick={() => void copyAll()}>{copied ? 'اتنسخ' : 'انسخ الكل'}</button>
    </>}>
      <p className="muted-note">{t('دي الرسالتين كاملين، من غير أي تلخيص. ما فيش مكالمة اتصرفت عشان تشوفهم.')}</p>
      <h4 className="request-msg-title">{t('رسالة النظام')}</h4>
      <pre className="request-full-text">{preview.system}</pre>
      <h4 className="request-msg-title">{t('رسالة المستخدم')}</h4>
      <pre className="request-full-text">{preview.user}</pre>
    </Modal>}
  </div>
}
