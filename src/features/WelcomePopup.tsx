import { t as tr } from '../i18n'
import { useEffect, useState } from 'react'
import { arabicDigits } from '../data/brand'
import { useSession } from '../lib/session'
import { useBrandData } from './brand/store'

// رسالة الترحيب على الرئيسية: مرة واحدة في الجلسة.
// العلامة في sessionStorage مش localStorage: التحديث ما بيرجّعهاش، والدخول
// الجديد بيرجّعها (تسجيل الخروج بيمسحها).
const SEEN_KEY = 'siyaq.welcome.seen.v1'

const readSeen = () => {
  try { return sessionStorage.getItem(SEEN_KEY) === '1' } catch { return true }
}
const markSeen = () => {
  try { sessionStorage.setItem(SEEN_KEY, '1') } catch { /* storage blocked */ }
}

const dayKey = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

const postsPhrase = (n: number) =>
  n === 1 ? 'منشور واحد مجدول اليوم'
    : n === 2 ? 'منشوران مجدولان اليوم'
      : `${arabicDigits(n)} منشورات مجدولة اليوم`

const ideasPhrase = (n: number, leading: boolean) => {
  const joiner = leading ? 'لديك ' : 'و'
  return n === 1 ? `${joiner}فكرة واحدة جديدة لم تُستخدم بعد`
    : n === 2 ? `${joiner}فكرتان جديدتان لم تُستخدم بعد`
      : `${joiner}${arabicDigits(n)} أفكار جديدة لم تُستخدم بعد`
}

export function WelcomePopup() {
  const store = useBrandData()
  const { user } = useSession()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (readSeen()) return
    markSeen()
    setOpen(true)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!open) return null

  // الأرقام من الشغل الحقيقي: منشورات مجدولة النهارده، وأفكار اتولدت ولسه
  // ما اتحولتش لمنشور. صفر ما بيتطبعش، والجزء اللي مالوش رقم بيطلع من السطر.
  const today = dayKey(new Date().toISOString())
  const scheduledToday = store.pieces.filter(piece =>
    piece.scheduledAt && piece.status !== 'published' && dayKey(piece.scheduledAt) === today).length
  const unusedIdeas = Object.values(store.derivedAll ?? {}).reduce((total, entry) => {
    const shapes = Object.values(entry as Record<string, { ideas?: unknown[]; pieces?: Record<string, unknown> }>)
    return total + shapes.reduce((count, shape) => {
      const ideas = shape?.ideas ?? []
      const written = shape?.pieces ?? {}
      return count + ideas.filter((_, index) => !written[String(index)]).length
    }, 0)
  }, 0)

  const line = scheduledToday && unusedIdeas
    ? `لديك ${postsPhrase(scheduledToday)}، ${ideasPhrase(unusedIdeas, false)}.`
    : scheduledToday ? `لديك ${postsPhrase(scheduledToday)}.`
      : unusedIdeas ? `${ideasPhrase(unusedIdeas, true)}.`
        : 'مساحتك جاهزة، وكل ما تكتبه يظهر هنا.'

  // الاسم الأول من الاسم اللي في الحساب؛ ولو مفيش اسم، التحية بتمشي من غيره.
  const firstName = (user?.name ?? '').trim().split(/\s+/)[0] ?? ''
  const heading = firstName ? `أهلاً بك، ${firstName}` : 'أهلاً بك'

  const close = () => setOpen(false)

  return <div className="modal-backdrop welcome-backdrop" role="presentation" onClick={close}>
    <div className="modal-card welcome-modal" role="dialog" aria-modal="true" aria-labelledby="welcome-title" onClick={event => event.stopPropagation()}>
      <h2 className="welcome-title" id="welcome-title">{heading}</h2>
      <p className="welcome-line">{line}</p>
      {/* مفيش زرار جوه الرسالة: الإغلاق هو X في الركن، أو Esc، أو دوسة بره.
          الرسالة بتقول حالة، ومش بتدفع لحد ناحية. */}
      <button type="button" className="welcome-x" onClick={close} aria-label={tr('إغلاق')} title={tr('إغلاق')}>×</button>
    </div>
  </div>
}
