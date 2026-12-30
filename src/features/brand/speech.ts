// الميكروفون: كلام بدل كتابة، في كل سؤال وفي «اتكلم عن علامتك».
//
// بنستخدم التعرف على الكلام اللي في المتصفح نفسه (Web Speech API): مجاني،
// من غير أي مفتاح ولا رفع صوت للسيرفر. اللغة بتتظبط على لهجة العلامة —
// مصري ar-EG، سعودي ar-SA، إماراتي ar-AE، أردني ar-JO — مش عربي عام.
//
// لو المتصفح مش داعم، الزرار بيقول كده بوضوح بدل ما يبقى ميكروفون ميّت.

import { useCallback, useEffect, useRef, useState } from 'react'

type RecognitionResult = { transcript: string; isFinal: boolean }
type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((event: { error?: string }) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
}

const recognitionCtor = () =>
  (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition
  ?? (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition
  ?? null

export const speechLangFor = (dialect: string | null | undefined) => {
  const code = String(dialect || '').trim()
  if (code === 'eg') return 'ar-EG'
  if (code === 'sa') return 'ar-SA'
  if (code === 'ae') return 'ar-AE'
  if (code === 'jo') return 'ar-JO'
  return 'ar'
}

export const SPEECH_LANG_LABEL: Record<string, string> = {
  'ar-EG': 'مصري',
  'ar-SA': 'سعودي',
  'ar-AE': 'إماراتي',
  'ar-JO': 'أردني',
  ar: 'عربي',
}

export type SpeechState = 'idle' | 'listening' | 'stopped' | 'unsupported' | 'denied' | 'error'

export function useSpeech(lang: string, onFinal: (text: string) => void) {
  const [state, setState] = useState<SpeechState>('idle')
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')
  const recognition = useRef<SpeechRecognitionLike | null>(null)
  const finalHandler = useRef(onFinal)
  finalHandler.current = onFinal

  const supported = typeof window !== 'undefined' && !!recognitionCtor()

  useEffect(() => () => { recognition.current?.abort?.(); recognition.current = null }, [])

  const stop = useCallback(() => {
    recognition.current?.stop?.()
  }, [])

  const start = useCallback(() => {
    const Ctor = recognitionCtor()
    if (!Ctor) { setState('unsupported'); setError('المتصفح ده مش بيدعم التعرف على الكلام. جرّب Chrome على الكمبيوتر أو الموبايل.'); return }
    // نداء جديد في كل مرة: بعض المتصفحات بترفض إعادة الاستخدام بعد stop.
    const instance = new Ctor()
    instance.lang = lang
    instance.continuous = true
    instance.interimResults = true
    instance.onstart = () => { setState('listening'); setError('') }
    instance.onresult = event => {
      let live = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i]
        const text = String(result?.[0]?.transcript || '').trim()
        if (!text) continue
        if (result.isFinal) finalHandler.current(text)
        else live = `${live} ${text}`.trim()
      }
      setInterim(live)
    }
    instance.onerror = event => {
      const code = String(event?.error || '')
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setState('denied')
        setError('المتصفح رفض الميكروفون. اسمح بالوصول للميكروفون من إعدادات الموقع وجرّب تاني.')
      } else if (code === 'no-speech') {
        setState('stopped')
        setError('مسمعناش كلام. دوس الميكروفون وجرّب تاني.')
      } else {
        setState('error')
        setError('التعرف على الكلام وقف. جرّب تاني.')
      }
    }
    instance.onend = () => { setState(current => (current === 'listening' ? 'stopped' : current)); setInterim('') }
    recognition.current = instance
    try { instance.start() } catch {
      setState('error')
      setError('الميكروفون مش متاح دلوقتي. جرّب تاني.')
    }
  }, [lang])

  const reset = useCallback(() => { setState('idle'); setInterim(''); setError('') }, [])

  return { supported, state, interim, error, start, stop, reset, langLabel: SPEECH_LANG_LABEL[lang] || lang }
}
