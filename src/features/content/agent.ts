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
 *  المتصفح بيقفل جلسة الاستماع لوحده بعد سكتة أو بعد مدة، وبيرمي no-speech.
 *  عشان كده التسجيل بيعيد فتح جلسة جديدة تلقائيًا لحد ما الشخص يدوس إيقاف،
 *  والنص بيتجمع عبر الجلسات: كل نتيجة نهائية بتتضاف على اللي قبلها.
 *
 *  onText(finalText, interimText): finalText هو كل اللي اتقال من أول التسجيل
 *  (مش الجلسة الحالية بس)، وinterimText هو اللي لسه بيتقال. */
export function startDictation(options: {
  initialText?: string
  onText: (finalText: string, interimText: string) => void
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
  let stopped = false
  let current: RecognitionLike | null = null
  let timer: number | null = null
  let failedStarts = 0

  const emit = (interim: string) => options.onText(join(committed, sessionFinal), interim)

  const schedule = (delay: number) => {
    if (timer !== null) window.clearTimeout(timer)
    timer = window.setTimeout(() => { timer = null; open() }, delay)
  }

  function open(): void {
    if (stopped) return
    const recognition = new Ctor()
    current = recognition
    recognition.lang = 'ar-SA'
    recognition.continuous = true
    recognition.interimResults = true
    // كل نتائج الجلسة بتتقري من الأول: النهائي بيتجمع، والمؤقت بيتعرض لوحده
    // وما بيمسحش اللي قبله.
    recognition.onresult = event => {
      failedStarts = 0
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
      // سكتة أو مقاطعة أو شبكة: مش خطأ للمستخدم — onend بيعيد التشغيل.
      if (code === 'no-speech' || code === 'aborted' || code === 'network') return
      stopped = true
      options.onError(code)
      options.onEnd('error')
    }
    recognition.onend = () => {
      // الجلسة قفلت: نتايجها النهائية بتتحول لـ«متكلم» عشان الجلسة الجاية
      // تبدأ من الصفر وتتضاف عليه.
      committed = join(committed, sessionFinal)
      sessionFinal = ''
      emit('')
      if (stopped) { options.onEnd('user'); return }
      schedule(250)
    }
    try {
      recognition.start()
    } catch {
      failedStarts += 1
      if (failedStarts >= 5) {
        stopped = true
        options.onError('start')
        options.onEnd('error')
        return
      }
      schedule(400)
    }
  }

  open()

  return () => {
    stopped = true
    if (timer !== null) { window.clearTimeout(timer); timer = null }
    try { current?.stop() } catch { /* already stopped */ }
  }
}
