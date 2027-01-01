// فيديو من الجهاز → صوت صغير → نص.
//
// الفيديو نفسه ما بيطلعش من الجهاز خالص: المتصفح بيقرا الملف محليًا، بيفكّ
// ترميز مسار الصوت بس (WebAudio)، بينزّل معدّل العينات لـ16 كيلو هرتز وقناة
// واحدة، وبيكتبه WAV. اللي بيروح للسيرفر هو الصوت ده مقسوم قطع ٣ دقايق.
//
// ليه 16 كيلو وقناة واحدة: الكلام مش محتاج أكتر، والملف بيصغر ٦ مرات تقريبًا
// (دقيقة كلام = 1.9 ميجا بدل 11). والقطعة ٣ دقايق = 5.7 ميجا، أقل من حد
// الـ20 ميجا اللي بيقبله المحرك في الطلب الواحد، ومش بتخلي الـWorker يشيل
// نص كبير في الذاكرة.
//
// الحد ١٠ دقايق: الفيديو بيتفكّ في ذاكرة الجهاز قبل التقطيع، وعشر دقايق
// عند 16 كيلو = ~77 ميجا في الذاكرة لو الصوت ستيريو — حد آمن على الموبايل.
// الأطول من كده يفضل يتحوّل لينك YouTube، أو يتقسم من عنده.
//
// سقف الملف ١٠٠ ميجا: الملف بيتقرا كامل في الذاكرة وبيتنسخ تاني قبل فكّ
// الترميز، فـ٢٥٠ ميجا كانت بتوصل لنص جيجا في التاب على الموبايل. ١٠٠ ميجا
// بتسيب هامش آمن، وأي فيديو أطول من ١٠ دقايق بيترفض قبل كده أصلاً.

export const FILE_MAX_BYTES = 100 * 1024 * 1024
export const AUDIO_MAX_SECONDS = 10 * 60
export const PIECE_SECONDS = 3 * 60
export const SAMPLE_RATE = 16000

export type AudioErrorCode = 'type' | 'size' | 'decode' | 'empty' | 'long' | 'browser'

export class AudioFileError extends Error {
  code: AudioErrorCode
  detail?: string
  constructor(code: AudioErrorCode, detail?: string) {
    super(code)
    this.name = 'AudioFileError'
    this.code = code
    this.detail = detail
  }
}

/** رسالة واحدة مفهومة لكل سبب فشل — الشاشة ما بتعرضش أكواد. */
export function audioErrorText(error: unknown, fileName?: string): string {
  const code = error instanceof AudioFileError ? error.code : 'decode'
  const name = fileName ? `«${fileName}»` : 'الملف'
  if (code === 'type') return 'الملف ده مش فيديو ولا صوت. اختَر فيديو من الجهاز (MP4 أو MOV أو WebM) أو ملف صوت.'
  if (code === 'size') return `الملف ${name} أكبر من ١٠٠ ميجا. قصّره أو صدّره بجودة أقل وجرّب تاني.`
  if (code === 'empty') return `${name} مفيش فيه صوت. الفيديو الصامت مالوش تفريغ.`
  if (code === 'long') return `${name} أطول من ١٠ دقايق. التفريغ من ملف بيقف عند ١٠ دقايق — للأطول استخدم لينك YouTube، أو اقسم الفيديو.`
  if (code === 'browser') return 'المتصفح ده مش قادر يفكّ صوت الفيديو. جرّب Chrome على الكمبيوتر أو الموبايل.'
  return `${name} صوته بصيغة المتصفح مش عارف يفكّها. حوّله MP4 أو MP3 وجرّب تاني، أو استخدم لينك YouTube.`
}

export interface DecodedAudio {
  /** طول الصوت بالثواني كما فكّه المتصفح. */
  duration: number
  /** عينات 16-bit أحادية عند SAMPLE_RATE. */
  pcm: Int16Array
  sampleRate: number
}

const OFFLINE = () => {
  const w = window as unknown as {
    OfflineAudioContext?: typeof OfflineAudioContext
    webkitOfflineAudioContext?: typeof OfflineAudioContext
  }
  return w.OfflineAudioContext ?? w.webkitOfflineAudioContext ?? null
}

export const isProbablyMedia = (file: File) => {
  const type = String(file.type || '').toLowerCase()
  if (type.startsWith('video/') || type.startsWith('audio/')) return true
  // بعض أجهزة أندرويد بتبعت type فاضي: الاسم بيفصل.
  return /\.(mp4|m4v|mov|webm|mkv|avi|mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i.test(file.name || '')
}

/**
 * يفكّ ترميز مسار الصوت من الملف ويحوّله عينات أحادية 16 كيلو.
 * بيرمي AudioFileError برمز مفهوم، والشاشة بتحوّله جملة.
 */
export async function decodeAudio(file: File): Promise<DecodedAudio> {
  if (!isProbablyMedia(file)) throw new AudioFileError('type')
  if (file.size > FILE_MAX_BYTES) throw new AudioFileError('size')
  const Ctx = OFFLINE()
  if (!Ctx) throw new AudioFileError('browser')

  let data: ArrayBuffer
  try {
    data = await file.arrayBuffer()
  } catch {
    throw new AudioFileError('decode')
  }

  // OfflineAudioContext بمعدّل 16 كيلو: المتصفح بيعيد أخذ العينات وقت الفك،
  // فمفيش حاجة نعملها بعد كده. ومش محتاج ضغطة من الشخص زي AudioContext.
  let buffer: AudioBuffer
  try {
    const ctx = new Ctx(1, 1, SAMPLE_RATE)
    buffer = await ctx.decodeAudioData(data.slice(0))
  } catch (err) {
    throw new AudioFileError('decode', err instanceof Error ? err.message : undefined)
  }

  const seconds = Number(buffer.duration) || 0
  if (!seconds) throw new AudioFileError('empty')
  if (seconds > AUDIO_MAX_SECONDS + 1) throw new AudioFileError('long')

  const frames = Math.min(buffer.length, Math.round(AUDIO_MAX_SECONDS * SAMPLE_RATE))
  const channels = Math.max(1, buffer.numberOfChannels)
  const source: Float32Array[] = []
  for (let c = 0; c < channels; c += 1) source.push(buffer.getChannelData(c))
  const pcm = new Int16Array(frames)
  let peak = 0
  for (let i = 0; i < frames; i += 1) {
    let sum = 0
    for (let c = 0; c < channels; c += 1) sum += source[c][i]
    const value = Math.max(-1, Math.min(1, sum / channels))
    if (value > peak) peak = value
    pcm[i] = value < 0 ? value * 0x8000 : value * 0x7fff
  }
  // مفيش صوت خالص: ملف ساكت أو مسار صوت فاضي. التفريغ مش هيرجّع حاجة.
  if (peak < 0.0008) throw new AudioFileError('empty')

  return { duration: seconds, pcm, sampleRate: SAMPLE_RATE }
}

const writeAscii = (view: DataView, offset: number, text: string) => {
  for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i))
}

/** WAV أحادي 16-bit لمقطع من العينات. */
export function wavFor(audio: DecodedAudio, startSec: number, endSec: number): Uint8Array {
  const from = Math.max(0, Math.floor(startSec * audio.sampleRate))
  const to = Math.min(audio.pcm.length, Math.floor(endSec * audio.sampleRate))
  const frames = Math.max(0, to - from)
  const buffer = new ArrayBuffer(44 + frames * 2)
  const view = new DataView(buffer)
  writeAscii(view, 0, 'RIFF')
  view.setUint32(4, 36 + frames * 2, true)
  writeAscii(view, 8, 'WAVE')
  writeAscii(view, 12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, audio.sampleRate, true)
  view.setUint32(28, audio.sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeAscii(view, 36, 'data')
  view.setUint32(40, frames * 2, true)
  new Int16Array(buffer, 44, frames).set(audio.pcm.subarray(from, to))
  return new Uint8Array(buffer)
}

/** base64 لبايتات كبيرة: btoa على دفعات، مش سطر واحد يعلق المتصفح. */
export function bytesToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, i + CHUNK)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

export const piecesFor = (duration: number) => {
  const count = Math.max(1, Math.ceil(duration / PIECE_SECONDS))
  return Array.from({ length: count }, (_, index) => ({
    index,
    start: index * PIECE_SECONDS,
    end: Math.min(duration, (index + 1) * PIECE_SECONDS),
  }))
}
