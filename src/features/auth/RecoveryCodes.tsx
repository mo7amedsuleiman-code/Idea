import { t as tr } from '../../i18n'
import { PRODUCT } from '../../data/product'
// The one moment the recovery codes exist in readable form.
//
// The worker returns them exactly once, on signup, and keeps only a SHA-256 of
// each. There is no confirmation email and no "forgot password" link, so this
// screen is the whole safety net: it has to be impossible to scroll past
// without noticing, and copying or downloading them has to be one press.

import { useMemo, useState } from 'react'
import { Check, Copy, Download, ShieldAlert } from 'lucide-react'

export function RecoveryCodes({ codes, email, onDone }: { codes: string[]; email: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false)

  const asText = useMemo(() => {
    const stamp = new Date().toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' })
    return [
      `${PRODUCT.name} — أكواد استرجاع الحساب`,
      `البريد الإلكتروني: ${email}`,
      `التاريخ: ${stamp}`,
      '',
      'كل كود يُستخدم مرة واحدة. احفظ هذا الملف خارج المتصفح.',
      '',
      ...codes.map((code, i) => `${i + 1}. ${code}`),
      '',
    ].join('\n')
  }, [codes, email])

  const copy = async () => {
    const ok = await copyText(asText)
    if (!ok) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2200)
  }

  const download = () => {
    const blob = new Blob([asText], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'siyaq-recovery-codes.txt'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return <div className="pub-recovery">
    <h1>{tr('احفظ أكواد الاسترجاع')}</h1>
    <p className="pub-sub">{tr('هذه هي المرة الوحيدة التي تظهر فيها هذه الأكواد. احفظها خارج المتصفح، في مكان تجده بعد شهور.')}</p>

    <div className="pub-warn" role="alert">
      <ShieldAlert size={17} />
      <div>
        <strong>{tr('لا يوجد بريد تأكيد ولا استرجاع بكلمة المرور')}</strong>{tr('إذا نسيت كلمة المرور، فلا طريق للعودة إلى الحساب إلا واحد من هذه الأكواد. عشر أكواد، كل واحد يُستخدم مرة واحدة.')}</div>
    </div>

    <ul className="pub-codes">
      {codes.map(code => <li key={code}>{code}</li>)}
    </ul>

    <div className="pub-code-actions">
      <button type="button" className="pub-btn pub-btn-outline" onClick={copy}>
        {copied ? <Check size={15} /> : <Copy size={15} />}
        {copied ? 'تم النسخ' : 'نسخ الأكواد'}
      </button>
      <button type="button" className="pub-btn pub-btn-outline" onClick={download}>
        <Download size={15} />{tr('تنزيل كملف')}</button>
    </div>

    <button type="button" className="pub-submit" onClick={onDone}>{tr('حفظتها، افتح مساحة العمل')}</button>
    <p className="pub-note">{tr('لن تظهر هذه الأكواد مرة أخرى، ولا يمكن إعادة إرسالها إلى بريدك.')}</p>
  </div>
}

// Clipboard access needs a secure page and permission. The textarea fallback
// keeps the button working where the API is missing or refused.
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch { /* fall through to the selection route */ }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.top = '-1000px'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  } catch { return false }
}
