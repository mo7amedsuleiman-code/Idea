// التعبئة من جملة واحدة: العميل يحكي طلبه بالصوت (أو يكتبه)، ونداء واحد للمحرك
// يرجّع أربع خانات بس — النوع والمنصة والشكل والهدف. الجمهور مش خانة في
// الاستوديو (بييجي من شرائح البراند)، فمفيش سؤال عنه.
//
// الكلام بيتحوّل لنص في المتصفح (Web Speech API): مفيش سيرفر عندنا، ومفيش ملف
// صوت بنحفظه. كروم بيحوّل على خدمة جوجل، فالصوت بيخرج من الجهاز وقت التحويل.

import { apiCall } from '../../lib/api'
import { CHANNELS, CONTENT_TYPES, OBJECTIVES } from '../../data/content'

export interface AgentFields {
  typeId: string
  channelId: string
  formatId: string
  objectiveId: string
}

export interface AgentFillResult {
  fields: AgentFields
  /** الخانات اللي اتعمرت فعلًا: type / channel / format / objective. */
  filled: string[]
  /** سؤال واحد عن أول خانة فاضية، ومش بيسأل عن الجمهور. */
  question: string
}

const catalogs = () => ({
  types: CONTENT_TYPES.map(type => ({ id: type.id, label: type.label })),
  channels: CHANNELS.map(channel => ({ id: channel.id, label: channel.label })),
  formats: CONTENT_TYPES.flatMap(type => type.formats.map(format => ({ id: format.id, label: format.label, typeId: type.id }))),
  objectives: OBJECTIVES.map(objective => ({ id: objective.id, label: objective.label })),
})

export const fillRequestFromSentence = (sentence: string, token?: string): Promise<AgentFillResult> =>
  apiCall<AgentFillResult>('/api/agent/fill', { sentence: sentence.trim().slice(0, 600), catalogs: catalogs() }, { token })

/** أسماء الخانات زي ما تظهر في الاستوديو، لسطر «عمّرت: …». */
export const FILLED_LABELS: Record<string, string> = {
  type: 'النوع',
  channel: 'المنصة',
  format: 'الشكل',
  objective: 'الهدف',
}

// ---------- الكلام ----------

interface SpeechResultLike { isFinal: boolean; 0: { transcript: string } }
interface SpeechEventLike { resultIndex: number; results: { length: number; [index: number]: SpeechResultLike } }
interface RecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: SpeechEventLike) => void) | null
  onerror: ((event: { error?: string }) => void) | null
  onend: (() => void) | null
}
type RecognitionCtor = new () => RecognitionLike

const recognitionCtor = (): RecognitionCtor | null => {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const speechSupported = (): boolean => !!recognitionCtor()

/** يبدأ التسجيل ويرجّع دالة توقّف.
 *
 *  علَم واحد `shouldListen` بيتحوّل false بس لما الشخص يدوس إيقاف. طول ما هو
 *  true، أي `onend` (سكتة، مقاطعة، انقطاع شبكة، أو المتصفح قفل الجلسة لوحده)
 *  بيرجع يفتح جلسة استماع جديدة فورًا — مش بعد تأخير، عشان ما يضيعش كلام في
 *  النص. النص بيتجمع عبر الجلسات: كل نتيجة نهائية بتتضاف على اللي قبلها.
 *
 *  onText(finalText, interimText): finalText كل اللي اتقال من أول التسجيل.
 *  onStatus('listening' | 'retrying'): الحالة اللي تتعرض للشخص. */
export function startDictation(options: {
  initialText?: string
  onText: (finalText: string, interimText: string) => void
  onStatus: (status: 'listening' | 'retrying') => void
  onEnd: (reason: 'user' | 'error') => void
  onError: (code: string) => void
}): () => void {
  const maybeCtor = recognitionCtor()
  if (!maybeCtor) {
    options.onError('unsupported')
    return () => {}
  }
  const Ctor: RecognitionCtor = maybeCtor
  const join = (first: string, second: string) => [first.trim(), second.trim()].filter(Boolean).join(' ').trim()
  // المتكلم: كل اللي اتقال في الجلسات اللي قفلت.
  let committed = String(options.initialText || '').trim()
  // الجلسة الحالية: نتائجها النهائية لوحدها.
  let sessionFinal = ''
  // العلَم الوحيد: بيتحوّل false بحاجة واحدة بس — ضغطة الشخص على إيقاف.
  let shouldListen = true
  let current: RecognitionLike | null = null
  let timer: number | null = null
  let attempt = 0

  const emit = (interim: string) => options.onText(join(committed, sessionFinal), interim)

  // إعادة المحاولة من غير تأخير في الحالة العادية، وبتأخير قصير متزايد لو
  // المتصفح رفض يبدأ أو الشبكة قطعت — عشان ما نلفّش في حلقة سريعة.
  const retryDelay = () => (attempt <= 1 ? 0 : Math.min(2000, 300 * attempt))

  const schedule = () => {
    if (timer !== null) window.clearTimeout(timer)
    timer = window.setTimeout(() => { timer = null; open() }, retryDelay())
  }

  function open(): void {
    if (!shouldListen) return
    const recognition = new Ctor()
    current = recognition
    recognition.lang = 'ar-SA'
    recognition.continuous = true
    recognition.interimResults = true
    recognition.onresult = event => {
      attempt = 0
      options.onStatus('listening')
      let finalText = ''
      let interimText = ''
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i]
        const transcript = String(result[0]?.transcript ?? '')
        if (!transcript) continue
        if (result.isFinal) finalText += transcript + ' '
        else interimText += transcript + ' '
      }
      sessionFinal = finalText.trim()
      emit(interimText.trim())
    }
    recognition.onerror = event => {
      const code = String(event?.error || 'error')
      // إذن المايك مرفوض: الحالة الوحيدة اللي بنوقف فيها غير ضغطة الشخص.
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        shouldListen = false
        options.onError(code)
        options.onEnd('error')
        return
      }
      // الباقي كله (سكتة، مقاطعة، شبكة، مفيش مايك، خدمة مشغولة) مش نهاية:
      // بنقول للشخص إننا بنحاول نكمل، وonend بيعيد التشغيل.
      attempt += 1
      options.onStatus('retrying')
    }
    recognition.onend = () => {
      // الجلسة قفلت: نتايجها النهائية بتتحول لـ«متكلم» عشان الجلسة الجاية
      // تبدأ من الصفر وتتضاف عليه.
      committed = join(committed, sessionFinal)
      sessionFinal = ''
      emit('')
      if (!shouldListen) { options.onEnd('user'); return }
      schedule()
    }
    try {
      recognition.start()
      attempt = 0
      options.onStatus('listening')
    } catch {
      attempt += 1
      options.onStatus('retrying')
      schedule()
    }
  }

  open()

  return () => {
    shouldListen = false
    if (timer !== null) { window.clearTimeout(timer); timer = null }
    try { current?.stop() } catch { /* already stopped */ }
  }
}
