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
 *  onText(finalText, interimText): finalText هو كل النتائج النهائية في الجلسة دي
 *  (مش آخر جملة بس)، وinterimText هو اللي لسه بيتقال. */
export function startDictation(options: {
  onText: (finalText: string, interimText: string) => void
  onEnd: () => void
  onError: (code: string) => void
}): () => void {
  const Ctor = recognitionCtor()
  if (!Ctor) {
    options.onError('unsupported')
    return () => {}
  }
  const recognition = new Ctor()
  recognition.lang = 'ar-SA'
  recognition.continuous = true
  recognition.interimResults = true
  // كل النتائج بتتقري من أول الجلسة مش من resultIndex: النتيجة النهائية بتتضاف
  // على اللي قبلها، والنص المؤقت (اللي لسه بيتقال) بيتعرض لوحده. قبل كده كان
  // بياخد آخر جزء بس ويستبدل بيه الشريط، فكل جملة جديدة كانت بتمسح اللي قبلها.
  recognition.onresult = event => {
    let finalText = ''
    let interimText = ''
    for (let i = 0; i < event.results.length; i += 1) {
      const result = event.results[i]
      const transcript = String(result[0]?.transcript ?? '')
      if (!transcript) continue
      if (result.isFinal) finalText += transcript + ' '
      else interimText += transcript + ' '
    }
    options.onText(finalText.trim(), interimText.trim())
  }
  recognition.onerror = event => options.onError(event?.error || 'error')
  recognition.onend = () => options.onEnd()
  try {
    recognition.start()
  } catch {
    options.onError('start')
  }
  return () => {
    try { recognition.stop() } catch { /* already stopped */ }
  }
}
