// The warehouse. The piece enters with the brand's material, passes one shelf at
// a time, and leaves as a post. Every shelf reports what it changed and what it
// refused, because the passage is the product — not only the result.
//
// The model writes. The shelves constrain it: identity and audience become the
// brief, the market lexicon becomes the glossary it must use, the writing
// profile becomes the register, and the rules become the review. The assembler
// stays as the fallback and as the shape the post is checked against.

import { DEFAULT_FIELD_MAX, FIELD_MAX_CHARS, facts, fieldMax, LEGACY_DIALECTS, PROFILE_DIALECTS, PROFILE_LANGUAGES, PROFILE_REGISTERS, SPEECH_FORMALITY, dialectLabel, marketDialectCode, profileTitle, segmentLabel, speechOf, type DnaField, type Market, type ProfileStyle, type WritingProfile } from '../../data/brand'
import { NOTES_MAX_CHARS, isApproved, workerGoalFor, type ContentType, type ModelBrief, type PieceFramework, type PieceStatus, type ShelfResult, type TraceItem } from '../../data/content'
import { assemble, type AssembleInput } from './assemble'
import { hasInsideWord, replaceWholeWord } from './lexicon'
import { UNNAMED_BRAND } from '../brand/profile'
import { applyOverrides, buildLayers, stripOmittedLines, OMIT_KEYS, type LayerOverrides } from './layers'
export { OMIT_KEYS }
export type { LayerOverrides }
import { apiCall } from '../../lib/api'
import { callModel, type ModelEntry } from './model'
import { lastQuotaSentenceText } from './model'
import { CTA_WORDS, reviewText } from './review'
import { foreignLineSnippet, foreignProseLines, isForeignProse } from './language'

// أمثلة معتمدة من علامة العميل نفسه: بندي المحرك أسلوبها وطولها.
// الاختيار بالأقرب للطلب، مش بأول المعتمد: النوع والشكل والسوق واللهجة
// وكلمات الطلب نفسه بترتب الأمثلة، والجديد كسر تعادل وآخر حل لما مفيش أي
// إشارة. السقف صريح: ٥ أمثلة و٢٠٠٠ حرف. مثال معتمد واحد كافٍ: بيتبعت لوحده
// كمرجع للأسلوب، والمحرك بيتقاله إنه مثال واحد مش قالب. صفر أمثلة = مفيش حقل
// خالص، فالطلب يفضل مطابق بالبايت للي قبله.
export const EXAMPLES_MAX = 5
export const EXAMPLES_CHARS = 2000
export const EXAMPLES_MIN = 1

// الترتيب على مرحلتين: الأول أمثلة نفس السوق واللهجة (مثال بلهجة تانية
// بيعلم المحرك لهجة غلط، فمش بيتقدّم على مثال بنفس اللهجة مهما كانت كلماته
// أقرب)، وجوه المرحلة دي النوع والشكل وكلمات الطلب. الكلمات مسقوفة عشان نص
// طويل ما يغلبش النوع والشكل.
const W_TYPE = 6
const W_FORMAT = 4
const W_WORD_TITLE = 3
const W_WORD_BODY = 2
const W_WORDS_CAP = 8

// كلمات وظيفية بتتكرر في كل نص ومش بتقول حاجة عن موضوعه.
const EXAMPLE_STOP = new Set([
  'من', 'في', 'على', 'عن', 'الى', 'إلى', 'مع', 'هذا', 'هذه', 'ذلك', 'التي', 'الذي', 'اللي',
  'كان', 'كانت', 'يكون', 'ان', 'أن', 'او', 'أو', 'ثم', 'لكن', 'لا', 'ما', 'هو', 'هي', 'هم',
  'كل', 'بعد', 'قبل', 'عند', 'بين', 'حتى', 'قد', 'لقد', 'كما', 'اي', 'أي', 'بعض', 'غير',
  'مثل', 'فيه', 'فيها', 'عشان', 'علشان', 'كمان', 'برضو', 'جدا', 'جدًا', 'يا', 'ده', 'دي', 'دا',
  'انا', 'أنا', 'احنا', 'إحنا', 'انتم', 'أنتم', 'عنه', 'عنها', 'منه', 'منها', 'له', 'لها',
  'بيه', 'بيها', 'ولا', 'لو', 'لما', 'مش', 'و', 'او', 'ال', 'ايضا', 'أيضا',
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'you', 'our', 'are', 'was', 'will',
  'about', 'into', 'over', 'they', 'them', 'have', 'has', 'had', 'not', 'but', 'all', 'any', 'can',
  'how', 'what', 'when', 'where', 'who', 'why', 'its', 'of', 'to', 'in', 'on', 'at', 'as', 'by',
  'or', 'be', 'is', 'an', 'a', 'it', 'we', 'us', 'their', 'there', 'then', 'than', 'so', 'if', 'no',
  'do', 'does', 'did', 'up', 'out', 'one', 'new', 'more', 'most', 'also',
])

/** كلمات النص للمقارنة: توحيد الهمزات والتاء المربوطة والياء، وشيل «ال»
 *  البادئة والتشكيل، وبعدها الكلمات الوظيفية والقصيرة. */
const exampleWords = (raw: string): string[] =>
  String(raw ?? '')
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\u0621-\u064Aa-z0-9]+/g, ' ')
    .split(' ')
    .map(word => word.replace(/^(وال|بال|كال|فال|ال)/, ''))
    .filter(word => word.length >= 3 && !EXAMPLE_STOP.has(word))

/** القطعة زي ما بتتحفظ في المساحة، بس بالحقول اللي الاختيار بيقراها. */
export interface ExamplePiece {
  id?: string
  status: PieceStatus
  title?: string
  body?: string
  typeId?: string
  formatId?: string
  marketId?: string
  profileId?: string
  approvedAt?: string
  updatedAt?: string
}

/** الطلب اللي بيتاخد منه القرب: النوع والشكل والسوق والنمط، وكلام الشخص. */
export interface ExampleContext {
  typeId?: string
  formatId?: string
  marketId?: string
  /** النمط اللي الطلب بيتكتب بيه: لهجته هي لهجة الطلب. */
  profileId?: string
  /** أنماط المساحة: القطعة بتاخد لهجتها من النمط اللي اتكتبت بيه. */
  profiles?: { id: string; dialect?: string; language?: string }[]
  /** بريف الشخص وتعليماته: الكلمات بتتاخد من كلامه هو، مش من وصف عام. */
  brief?: string
  notes?: string
}

/** مثال مرتّب بدرجته وأسبابه، عشان الاختيار يبان مش يتخمّن. */
export interface ExamplePick {
  id?: string
  title: string
  text: string
  chars: number
  score: number
  reasons: string[]
  selected: boolean
  /** لهجة القطعة نفسها كما هي مختومة على النمط اللي كتبها، ولون سوقها.
   *  الاتنين بيظهروا في بلوك الأمثلة عشان اللي بيكتب يشوف اللي بيتبعت. */
  voice?: string
  market?: string
}

// لهجة القطعة = لهجة النمط اللي كتبها. سوقها مش لهجة: تصحيح السوق وقت التحميل
// (مستورد قديم من غير سوق مختار) بيكتب «السعودية» على قطعة نصها مصري، فالسوق
// لوحده ما ينفعش يبقى دليل على اللهجة. السوق بيبقى احتياطي بس لما النمط مش
// موجود في المساحة خالص.
const pieceDialect = (piece: ExamplePiece, context: ExampleContext): string => {
  const profile = context.profiles?.find(item => item.id === piece.profileId)
  if (profile?.dialect && ENGINE_DIALECTS.includes(profile.dialect)) return profile.dialect
  if (!piece.profileId && piece.marketId && ENGINE_DIALECTS.includes(piece.marketId)) return piece.marketId
  return ''
}

const pieceTime = (piece: ExamplePiece): number => {
  const time = Date.parse(String(piece.approvedAt ?? piece.updatedAt ?? ''))
  return Number.isFinite(time) ? time : 0
}

/**
 * لغة الطلب من نمط الكتابة. مساحة من غير نمط = عربي، وده الافتراضي في التطبيق.
 * الأمثلة الأجنبية بتتشال لما الطلب عربي بس: المساحة اللي بتكتب إنجليزي أمثلتها
 * إنجليزي، وما ينفعش نمنعها.
 */
const requestLanguageOf = (context: ExampleContext): 'ar' | 'en' => {
  const profile = context.profiles?.find(item => item.id === context.profileId)
  return profile && profile.language === 'en' ? 'en' : 'ar'
}

/** كل المعتمد مرتّب بالأقرب للطلب، وكل واحد معاه سبب ترتيبه. */
export const explainApprovedExamples = (pieces: ExamplePiece[], context: ExampleContext): ExamplePick[] => {
  const approved = pieces.filter(piece => isApproved(piece.status) && String(piece.body ?? '').trim())
  // مثال واحد معتمد كافٍ. الحماية من مثال شاذ بتيجي من بوابة اللهجة تحت (مثال
  // بلهجة تانية مش بيتحط أصلًا) ومن سطر «مثال واحد» في تعليمة الأمثلة نفسها —
  // مش من منع الأمثلة كلها على براند لسه معتمد أول نص ليه.
  if (approved.length < EXAMPLES_MIN) return []

  const targetLanguage = requestLanguageOf(context)
  const requestWords = new Set(exampleWords([context.brief, context.notes].filter(Boolean).join(' ')))
  const requestDialect = (() => {
    const profile = context.profiles?.find(item => item.id === context.profileId)
    if (profile?.dialect && ENGINE_DIALECTS.includes(profile.dialect)) return profile.dialect
    return context.marketId && ENGINE_DIALECTS.includes(context.marketId) ? context.marketId : ''
  })()

  const ranked = approved.map(piece => {
    let score = 0
    const reasons: string[] = []
    const stampedDialect = pieceDialect(piece, context)
    const marketMatches = !!context.marketId && piece.marketId === context.marketId
    // السوق نفسه ما بيكفيش: قطعة سوقها اتكتب «السعودية» ونمطها مصري نصها مصري،
    // فبتتعامل كسوق تاني — وإلا المحرك بياخد مثال مصري على طلب سعودي ويقلده.
    const dialectAgrees = !stampedDialect || !requestDialect || stampedDialect === requestDialect
    const sameMarket = marketMatches && dialectAgrees
    const sameVoice = sameMarket || (!!requestDialect && stampedDialect === requestDialect)
    if (sameVoice) reasons.push(sameMarket ? 'السوق نفسه' : 'اللهجة نفسها')
    else if (marketMatches) reasons.push('سوقه مسجّل نفسه، بس لهجته مختلفة: احتياطي')
    else reasons.push('سوق تاني: احتياطي')
    if (context.typeId && piece.typeId === context.typeId) {
      score += W_TYPE
      reasons.push('النوع نفسه')
    }
    if (context.formatId && piece.formatId && piece.formatId === context.formatId) {
      score += W_FORMAT
      reasons.push('الشكل نفسه')
    }
    const titleWords = new Set(exampleWords(piece.title ?? ''))
    const bodyWords = new Set(exampleWords(piece.body ?? ''))
    const hits: string[] = []
    let wordScore = 0
    requestWords.forEach(word => {
      if (titleWords.has(word)) {
        wordScore += W_WORD_TITLE
        hits.push(word)
      } else if (bodyWords.has(word)) {
        wordScore += W_WORD_BODY
        hits.push(word)
      }
    })
    if (hits.length) {
      score += Math.min(wordScore, W_WORDS_CAP)
      reasons.push(`كلمات مشتركة: ${hits.slice(0, 4).join('، ')}`)
    }
    const text = [piece.title, piece.body].filter(Boolean).join('\n').trim()
    // مثال نصه مش عربي على طلب عربي: بيتشال من الرسالة، والسبب بيظهر في الشاشة
    // بدل ما يسقط في السر. المحرك بيقلد المثال بالحرف، وده أول مصدر لإنجليزي
    // بيطلع في نص عربي.
    const foreign = targetLanguage === 'ar' && isForeignProse(text)
    if (foreign) reasons.unshift('مستبعد: نصه مش عربي والطلب عربي')
    return {
      id: piece.id,
      title: String(piece.title ?? '').trim(),
      text,
      chars: text.length,
      score,
      reasons,
      selected: false,
      piece,
      foreign,
      sameVoice,
      voice: stampedDialect,
      market: piece.marketId ?? '',
    }
  })

  // الترتيب: نفس اللهجة الأول، وبعدها الدرجة، وبعدها الأحدث، وبعدها المعرّف —
  // نفس الطلب بيدي نفس الأمثلة.
  ranked.sort((a, b) =>
    Number(b.sameVoice) - Number(a.sameVoice) ||
    b.score - a.score ||
    pieceTime(b.piece) - pieceTime(a.piece) ||
    String(a.id ?? '').localeCompare(String(b.id ?? '')))

  // السقف على العدد والحروف مع بعض: البرومبت ما يكبرش بلا حدود.
  let chars = 0
  let count = 0
  for (const pick of ranked) {
    if (!pick.text) continue
    // مثال بلهجة تانية ما بيتحطش في الطلب التلقائي حتى لو فيه مكان فاضي: المحرك
    // بيقلد أسلوبه، فمثال مصري على طلب سعودي بيطلع نص مصري — وده اللي حصل.
    // اختياره هو (اليدوي) ما بيتفلترش: هو اللي اختار.
    if (requestDialect && pick.voice && pick.voice !== requestDialect) {
      pick.selected = false
      continue
    }
    if (pick.foreign) continue
    if (count >= EXAMPLES_MAX) break
    if (chars + pick.chars > EXAMPLES_CHARS) {
      if (count >= EXAMPLES_MIN) break
      continue
    }
    pick.selected = true
    count += 1
    chars += pick.chars
  }
  if (count < EXAMPLES_MIN) return []
  return ranked.map(({ piece: _piece, ...pick }) => pick)
}

/** الأمثلة اللي بتتبعت للمحرك: الأقرب للطلب، بنفس الترتيب. */
export const approvedExamples = (pieces: ExamplePiece[], context: ExampleContext): string[] =>
  explainApprovedExamples(pieces, context).filter(pick => pick.selected).map(pick => pick.text)

/** نص المثال زي ما بيتبعت: العنوان وبعده النص، بلا سطر فاضي. */
export const exampleText = (piece: { title?: string; body?: string }): string =>
  [piece.title, piece.body].filter(Boolean).join('\n').trim()

/**
 * اختياره هو. بيمشي بترتيبه، ومن المعتمد بس، وبنفس السقف: خمسة أمثلة و٢٠٠٠
 * حرف مع بعض. المنشور اللي اتحذف أو رجع مسودة بيتشال من غير ما يوقف الباقي؛
 * مثال مش داخل السقف بيوقف الاختيار عنده لأن الترتيب ترتيبه هو.
 */
export const manualExamples = (pieces: ExamplePiece[], ids: string[], profiles?: { id: string; dialect?: string; language?: string }[]): ExamplePick[] => {
  const profileList = profiles ?? []
  const byId = new Map(pieces.map(piece => [String(piece.id ?? ''), piece]))
  const picks: ExamplePick[] = []
  let chars = 0
  for (const id of ids) {
    if (picks.length >= EXAMPLES_MAX) break
    const piece = byId.get(String(id))
    if (!piece || !isApproved(piece.status)) continue
    const text = exampleText(piece)
    if (!text) continue
    // اختياره هو كمان ما بيتعدّاش: مثال إنجليزي على طلب عربي بيتشال، وبيظهر في
    // القايمة مستبعد بسببه.
    if (isForeignProse(text)) {
      picks.push({ id: piece.id, title: String(piece.title ?? '').trim(), text, chars: text.length, score: 0, reasons: ['مستبعد: نصه مش عربي والطلب عربي'], selected: false, voice: pieceDialect(piece, { profiles: profileList }), market: piece.marketId ?? '' })
      continue
    }
    if (chars + text.length > EXAMPLES_CHARS) break
    chars += text.length
    picks.push({
      id: piece.id,
      title: String(piece.title ?? '').trim(),
      text,
      chars: text.length,
      score: 0,
      reasons: ['اختيارك'],
      selected: true,
      voice: pieceDialect(piece, { profiles: profileList }),
      market: piece.marketId ?? '',
    })
  }
  return picks
}

/** أقل من مثالين مش أمثلة: نفس قاعدة التلقائي بالحرف، عشان شكل الطلب يفضل واحد. */
export const examplesFromPicks = (picks: ExamplePick[]): string[] =>
  picks.length >= EXAMPLES_MIN ? picks.filter(pick => pick.selected).map(pick => pick.text) : []

/** الأمثلة اللي بتتبعت: اختياره لو اختار، والأقرب للطلب لو ما اختارش. */
export const examplesForRequest = (pieces: ExamplePiece[], context: ExampleContext, ids?: string[] | null): string[] =>
  ids ? examplesFromPicks(manualExamples(pieces, ids, context.profiles)) : approvedExamples(pieces, context)

export interface JourneyInput extends AssembleInput {
  type: ContentType
  channelLabel: string
  objectiveLabel: string
  /** The session token when the person is signed in; absent for a visitor. */
  token?: string | null
  /** «تعليمات أخرى» من الشخص: بتتبعت كطلب جوه غلاف البيانات، مش تعليمات نظام. */
  notes?: string
  /** A framework the person picked by name, or null to let the code choose. */
  frameworkId?: string | null
  /** The brand's sector, when the workspace has one. */
  sector?: string
  /** Approved posts from this workspace, as style examples. Empty means none. */
  examples?: string[]
  /** شكل النص المختار (ريل، كاروسيل…). فاضي = مفيش حقل في الطلب خالص. */
  formatId?: string
  /** طول الريل المطلوب بالثواني. حقل مستقل، والوركر بيحوّله تعليمة في بلوك الشكل. */
  targetSeconds?: number
  /** طبقات مقفولة بشرايط الاستوديو: بتتشال من الطلب خالص. فاضية = كل حاجة شغالة. */
  omit?: string[]
  /** تعديلات على قيم الطبقات للطلب ده وحده، مش على هوية العلامة. */
  overrides?: LayerOverrides
  /** معاينة بس: نفس جسم الطلب بالحرف، وبيتبعت لمسار المعاينة بدل التوليد. */
  dryRun?: boolean
  /** وضع التظبيط: نص جاهز من العميل بيتعاد كتابته بصوت العلامة، مش تأليف. */
  mode?: 'brief' | 'retouch'
  /** النص الجاهز اللي بيتظبط (وضع التظبيط بس). */
  draft?: string
  /** نص التفريغ اللي القطعة اتكتبت منه: مرجع فحص الزيادات. */
  source?: string
  /** طلب الشخص وحده — الفكرة المختارة في مسار التفريغ. أرقامه هي أرقام الطلب،
   *  وتعليمات الشكل ونص التفريغ مش طلب: أرقامهم (١٢ لـ١٨ كلمة، توقيتات)
   *  ما تتحسبش أرقام ساقطة. */
  ask?: string
}

/** شريحة واحدة في المعاينة، زي ما الوركر رجّعها. */
export interface PromptPreviewSection {
  id: string
  label: string
  message: 'system' | 'user'
  excluded: boolean
  text: string
}

export interface PromptPreview {
  system: string
  user: string
  sections: PromptPreviewSection[]
  meta: {
    framework?: { id?: string | null; name?: string | null } | null
    frameworkSource?: string | null
    bankCount?: number
    model?: string
    promptChars?: number
    omitted?: string[]
  }
}

export interface Journey {
  /** لما dryRun: الشرائح والرسالتين زي ما الوركر هيرجّعهم، من غير مكالمة. */
  preview?: PromptPreview
  title: string
  body: string
  cta: string
  /** The framework the writer named, when it names one. */
  framework?: PieceFramework | null
  /** From where the framework came: the goal, the person's pick, or the type. */
  frameworkSource?: string | null
  /** The writer's own review notes: what it did or left out. */
  notes: string[]
  /** How the writer read the request, when it says. */
  brief?: ModelBrief | null
  engine: 'model' | 'assembler'
  /** The engine's quota is spent: the text comes from the app's own rules, and
   *  the screen says so and offers a retry that keeps what the person typed. */
  quota?: boolean
  /** The engine failed: the text comes from the app's own rules, and the screen
   *  shows the engine's own words beside it. */
  failure?: string
  /** Generation stopped before the model: the brand has no dialect chosen. */
  blocked?: 'dialect' | 'preview'
  engineNote: string
  shelves: ShelfResult[]
  warnings: string[]
  trace: TraceItem[]
  score: number
  ms: number
  requestText: string
}

const value = (fields: DnaField[], id: string) => (fields.find(f => f.id === id)?.value ?? '').trim()

// سقف الإرسال لكل حقل. الحد مش سري: الشاشة بتقول للمستخدم أي حقل أطول من كده،
// والقيمة اللي بتتبعت بتتقص عند آخر جملة كاملة — مش في نص جملة.
export const DEFAULT_FIELD_LIMIT = DEFAULT_FIELD_MAX
export const FIELD_SEND_LIMITS = FIELD_MAX_CHARS
export const limitOf = fieldMax

/** الحقول المعتمدة اللي أطول من السقف اللي بتتبعت بيه، عشان الشاشة تقولها بدل ما تقص في السر. */
export const tooLongFields = (fields: DnaField[]) =>
  fields
    .filter(field => field.value.trim())
    .map(field => {
      const limit = limitOf(field.id)
      return { id: field.id, label: field.label, length: field.value.trim().length, limit }
    })
    .filter((item): item is { id: string; label: string; length: number; limit: number } =>
      typeof item.limit === 'number' && item.length > item.limit)

/**
 * القص عند آخر جملة كاملة تدخل في الحد. لو مفيش جملة كاملة، بنقص عند آخر كلمة
 * كاملة ونعلّم بالـ«…» — النص ما يوصلش للمحرك نص جملة من غير علامة.
 */
export const trimToSentence = (raw: string, max: number) => {
  const text = raw.trim()
  if (text.length <= max) return text
  const sentences = text.split(/(?<=[.!؟])\s+/)
  let out = ''
  for (const sentence of sentences) {
    const next = out ? `${out} ${sentence}` : sentence
    if (next.length > max) break
    out = next
  }
  if (out.length >= 40) return out
  const head = text.slice(0, max)
  const space = head.lastIndexOf(' ')
  return `${(space >= 40 ? head.slice(0, space) : head).trim()}…`
}

// Who the writer writes for. The worker shows `tenant` in its system message as
// «الجهة: …», so the brand's own line travels there: the name and only the
// fields that carry a value. The speech band goes first — language, the dialect
// under it, how formal the Arabic is, and the tone — then the brand's own
// material. Nothing is sent empty, and nothing is invented: a field that was
// never set is left out rather than defaulted. The dialect is only sent when it
// belongs to the language, so an Arabic dialect never rides with English.
/** The brand's name as the engine may see it. «علامتك» is the screen's
 *  placeholder for a workspace that has no name yet, and a placeholder sent to
 *  the writer comes back as a placeholder in the text («#علامتك»), so it is
 *  not a name here: the request simply carries none. */
const brandNameOf = (raw: string) => {
  const name = (raw ?? '').trim()
  return name && name !== UNNAMED_BRAND ? name : ''
}

export const tenantLine = (input: {
  brandName: string
  sector?: string
  market?: { name: string }
  audience?: { name: string; summary?: string; needs?: string[]; objections?: string[] }
  channelLabel?: string
  profile?: WritingProfile
}): string => {
  const parts: string[] = []
  const add = (label: string, raw?: string) => {
    const v = (raw ?? '').trim()
    if (v) parts.push(`${label}: ${v}`)
  }
  const profile = input.profile
  if (profile) {
    // The list names a pattern by its language and dialect (profileTitle), so
    // the request names it the same way. The stored `name` field is older and
    // can carry a dialect the person has since changed, and then the engine
    // writes in a register the screen never showed.
    const shown = speechOf(profile)
    const language = shown.language
    const languageLabel = PROFILE_LANGUAGES.find(l => l.id === language)?.label
    // A profile stored before the band existed has no language of its own, but
    // an Arabic dialect label is proof of one.
    const implied: 'ar' | null = language ? null : (LEGACY_DIALECTS[profile.dialect] ? 'ar' : null)
    const spoken = language ?? implied
    if (spoken) add('اللغة', languageLabel ?? PROFILE_LANGUAGES.find(l => l.id === spoken)?.label)
    const dialectId = shown.dialect && PROFILE_DIALECTS[spoken ?? 'ar'].some(d => d.id === shown.dialect)
      ? shown.dialect
      : LEGACY_DIALECTS[shown.dialect]
    if (spoken && dialectId && PROFILE_DIALECTS[spoken].some(d => d.id === dialectId)) {
      // «لهجة أخرى» بتتبعت باسمها اللي كتبه، مش بكلمة «أخرى».
      add('اللهجة', dialectId === 'other' && shown.dialectOther?.trim() ? shown.dialectOther.trim() : dialectLabel(spoken, dialectId))
    }
    if (spoken === 'en') {
      add('مستوى الإنجليزي', PROFILE_REGISTERS.find(r => r.id === (shown.enRegister ?? 'semiformal'))?.label)
    } else {
      add('درجة الفصحى', SPEECH_FORMALITY.find(f => f.id === shown.formality)?.label)
    }
    add('النبرة', shown.tone)
    add('شريحة النمط', segmentLabel(shown.segment))
  }
  add('قطاع', input.sector)
  add('السوق', input.market?.name)
  add('الشريحة', input.audience?.name)
  add('القناة', input.channelLabel)
  add('نمط الكتابة', profile ? profileTitle(speechOf(profile)) : undefined)
  const name = brandNameOf(input.brandName)
  if (!parts.length) return name
  return name ? `${name} (${parts.join('، ')})` : parts.join('، ')
}

const styleLine = (style: ProfileStyle) => {
  const opener = style.opener === 'question' ? 'يفتح بسؤال' : style.opener === 'scene' ? 'يفتح بمشهد' : 'يفتح بالتموضع'
  const length = style.sentence === 'short' ? 'فكرة لكل سطر' : style.sentence === 'long' ? 'ثلاث جمل' : 'فكرتان'
  const formality = style.formality === 'literary' ? 'فصحى مصقولة' : 'فصحى مباشرة'
  const address = style.address === 'plural' ? 'يخاطب الجمع' : 'يخاطب المفرد'
  const closer = style.closer === 'question' ? 'يختم بسؤال' : style.closer === 'invitation' ? 'يختم بدعوة' : 'يختم بتقرير'
  return `${opener} · ${length} · ${formality} · ${address} · ${closer}`
}

// The worker writes in the dialect the request names: every market the app
// offers (sa, eg, ae, jo) has its own instruction block and forbidden list on
// the worker side, so the model path runs for all four. A market outside the
// four still falls back to the app's own rules, and the note says so.
const MODEL_MARKETS = ['sa', 'eg', 'ae', 'jo']
export const modelSupportsMarket = (marketId: string) => MODEL_MARKETS.includes(marketId)

// لهجات المحرك: الأربعة اللي ليهم بنك وتعليمات في الـworker.
// لهجات المحرك + «عامة» (فصحى مبسّطة بلا مفردات لهجة). «عامة» اختيار حقيقي، مش غياب اختيار.
export const ENGINE_DIALECTS = ['sa', 'eg', 'ae', 'jo', 'general']
export const profileDialect = (profile: WritingProfile): string | null => {
  // النمط المحفوظ قبل اللوائح بيشيل اللهجة باسمها («المصرية»)، والمقارنة لازم
  // تكون بالكود: من غير كده كل نمط قديم كان بيتقفل كأنه بلا لهجة.
  const spoken = speechOf(profile)
  return spoken.language === 'ar' && ENGINE_DIALECTS.includes(spoken.dialect) ? spoken.dialect : null
}

export const registerFor = (marketId: string, workerType: ContentType['workerType']): 'green' | 'white' =>
  modelSupportsMarket(marketId) && (workerType === 'social' || workerType === 'ads' || workerType === 'support') ? 'green' : 'white'

const registerLabel = (register: 'green' | 'white') =>
  register === 'green' ? 'لهجة محلية' : 'نبرة مؤسسية'

// المعجم بيتقص عند ٢٤ في الوركر، فالقص لازم يكون بالأهم مش بأول ما اتكتب.
// الترتيب: تقاطع المصطلح مع كلمات الطلب، وبعده اللي له ملاحظة إرشاد حقيقية،
// وبعده الأطول ملاحظة. النتيجة ثابتة لنفس الطلب.
const RELEVANCE_CAP = 24
const stem = (word: string) => word.replace(/^(ال|وال|بال|كال|فال)/, '').replace(/[ًٌٍَُِّْ]/g, '')

const lexiconEntries = (market: Market, brief: string): ModelEntry[] => {
  const wanted = new Set(
    String(brief ?? '').split(/[^\u0600-\u06FF]+/).map(w => stem(w.trim())).filter(w => w.length > 2),
  )
  const score = (term: Market['glossary'][number]) => {
    const hay = [term.term, term.local, term.note ?? ''].join(' ')
      .split(/[^\u0600-\u06FF]+/).map(w => stem(w.trim()))
    let hit = 0
    hay.forEach(word => { if (wanted.has(word)) hit += 1 })
    return hit
  }
  return market.glossary
    .filter(term => term.term && term.local)
    .map(term => ({ term, relevance: score(term) }))
    .sort((a, b) =>
      b.relevance - a.relevance ||
      (b.term.note ?? '').length - (a.term.note ?? '').length ||
      a.term.term.localeCompare(b.term.term))
    .slice(0, RELEVANCE_CAP)
    .map(({ term }) => ({
      original: term.term,
      green: term.local,
      white: term.local,
      sector: 'عام',
      fit: 'عالية',
      action: 'map',
      note: term.note,
      contentTypes: ['*'],
      domains: ['*'],
    }))
}

// The brief the model receives: the warehouse's own material, not a finished
// document. The model writes from this; nothing here is a sentence to copy.
// الهوية اللي بتتبعت للمحرك: الحقول المعتمدة بس. الحقل المسودة لسه قرار
// المستخدم ما اتحسمش، وإرساله بيخلط نصه المعتمد بتعديل ما اعتمدوش.
// كل حقل فيه قيمة بيروح للموديل: مفيش حقل مستني اعتماد.
const approvedOf = (fields: DnaField[]) => fields.filter(field => field.value.trim())

const warehouseBrief = (input: JourneyInput) => {
  // شكل الشكل المختار (لو فيه): نفس اللي بيتكتب في الطبقات والطلب.
  const chosenShape = (input.type.formats.find(f => f.id === input.formatId)?.shape ?? '').trim()
  const approved = approvedOf(input.fields)
  const value = (id: string) => (approved.find(field => field.id === id)?.value ?? '').trim()
  const positioning = value('f-pos')
  const promise = value('f-promise')
  const diff = value('f-diff')
  // الحقول اللي الاستخراج بيجيبها من مستندات العلامة لازم توصل للكاتب، وإلا
  // يبقى بنجمعها وبنسيبها. كل سطر بيتقص عشان البرومبت ما يتضخّمش.
  const clip = (raw: string, max = DEFAULT_FIELD_LIMIT) => trimToSentence(raw, max)
  const sector = value('f-sector')
  const about = value('f-identity')
  const vision = value('f-vision')
  const mission = value('f-mission')
  const messages = value('f-messages')
  const tone = value('f-tone')
  const preferred = value('f-preferred')
  const bannedWords = value('f-banned')
  const brandFacts = value('f-facts')
  const audienceField = value('f-audience')
  // الشرائح والحقائق اللي الشخص بيضيفها بنفسه بتتخزن كحقول في تابّها، وبتتبعت
  // هنا مع الطلب زي أي حقل: الاسم وبعده التفاصيل.
  const segmentRows = approved
    .filter(field => field.id.startsWith('f-aud-seg-') && field.value.trim())
    .map(field => `${field.label}: ${field.value.trim()}`)
  const constraintRows = approved
    .filter(field => field.id.startsWith('f-fact-row-') && field.value.trim())
    .map(field => `${field.label}: ${field.value.trim()}`)
  const nameField = value('f-name')
  // The brand's own product facts travel only when the brief asks for product or
  // service details. Sent with every request they stop being evidence and become
  // the subject: a brief about a discount on candles came back about coffee.
  const wantsDetails = /منتج|منتجات|مواصفات|تفاصيل|مكوّن|مكون|مميزات|ميزات|خام|مقاس|ضمان|سعر|أسعار|كمية|كميات|خدمة|خدمات/i.test(input.brief ?? '')
  const verified = wantsDetails ? facts.filter(f => f.verified && f.kind === 'fact').slice(0, 3) : []
  const name = brandNameOf(input.brandName)
  const styleBanned = (input.profile?.banned ?? []).map(word => word.trim()).filter(Boolean).join('، ')
  return [
    input.brief ? `المطلوب: ${input.brief}` : 'المطلوب: قطعة تعريفية بالعلامة.',
    name || nameField ? `العلامة: ${name || clip(nameField, 60)}` : 'العلامة: من غير اسم لحد الآن — ما تكتبش اسم علامة ولا هاشتاق باسمها.',
    sector ? `القطاع: ${clip(sector, 60)}` : '',
    about ? `عن العلامة: ${clip(about)}` : '',
    vision ? `الرؤية: ${clip(vision)}` : '',
    mission ? `الرسالة: ${clip(mission)}` : '',
    messages ? `رسائل أساسية: ${clip(messages)}` : '',
    tone ? `النبرة: ${clip(tone, 120)}` : '',
    positioning || input.tagline ? `التموضع: ${clip(positioning || input.tagline)}` : '',
    promise ? `الوعد: ${clip(promise)}` : '',
    diff ? `ما يميّزها: ${clip(diff)}` : '',
    // القوائم بتتبعت كاملة: قائمة العلامة الممنوعة بتطول، وقصّها بيقطعها في نصها.
    preferred ? `كلمات مفضلة: ${preferred}` : '',
    bannedWords ? `كلمات ممنوعة: ${bannedWords}` : '',
    // كلمات نمط الكتابة الممنوعة كانت بتتفرض بعد التوليد بس، فالموديل ما كانش
    // شايفها أصلاً. بقت جزء من الطلب، والفحص المحلي بيفضل يتحقق منها بعدين.
    styleBanned ? `ممنوعة في نمط الكتابة: ${clip(styleBanned, 200)}` : '',
    brandFacts ? `حقائق عن العلامة: ${clip(brandFacts)}` : '',
    input.audience?.name ? `الجمهور: ${input.audience.name}${input.audience.summary ? ' — ' + input.audience.summary : ''}` : audienceField ? `الجمهور: ${clip(audienceField)}` : '',
    segmentRows.length ? `شرائح الجمهور: ${segmentRows.map(row => clip(row, 200)).join('؛ ')}` : '',
    input.audience?.needs?.length ? `يحتاج: ${input.audience.needs.join('، ')}` : '',
    input.audience?.objections?.length ? `يعترض على: ${input.audience.objections.join('، ')}` : '',
    constraintRows.length ? `حقائق وقيود مسجّلة: ${constraintRows.map(row => clip(row, 200)).join('؛ ')}` : '',
    verified.length ? `حقائق موثّقة: ${verified.map(f => `${f.title}: ${f.detail}`).join(' · ')}` : '',
    // الشكل المختار بيحكم سطر الشكل نفسه: كاروسيل مش «متن قصير بدون عناوين»،
    // ومقال محتاج عناوين فرعية. من غير اختيار، السطر زي ما كان بالحرف.
    chosenShape
      ? `الشكل: ${chosenShape}.`
      : `الشكل: ${input.type.shape} — بدون عناوين أقسام وبدون خلاصة.`,
    `القناة: ${input.channelLabel} · الهدف: ${input.objectiveLabel}`,
  ].filter(Boolean).join('\n')
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

// The writer's own account of the framework it used. Field names are accepted
// in either casing so a worker that sends snake_case still reads here.
const frameworkFromMeta = (meta: Record<string, unknown> | undefined): PieceFramework | null => {
  const raw = meta && meta.framework
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  const name = text(value.name)
  if (!name) return null
  const structureRaw = value.structure
  const structure = structureRaw && typeof structureRaw === 'object'
    ? (() => {
        const s = structureRaw as Record<string, unknown>
        const start = text(s.start ?? s.opening)
        const middle = text(s.middle ?? s.body)
        const end = text(s.end ?? s.closing)
        return start || middle || end ? { start, middle, end } : undefined
      })()
    : undefined
  return {
    id: text(value.id),
    name,
    label: text(value.label) || undefined,
    category: text(value.category) || undefined,
    useWhen: text(value.useWhen ?? value.use_when) || undefined,
    avoidWhen: text(value.avoidWhen ?? value.avoid_when) || undefined,
    structure,
    example: text(value.example ?? value.examples) || undefined,
  }
}

// The worker names where the framework came from. An older worker sends none,
// and then the screen says nothing about it rather than guessing.
const FRAMEWORK_SOURCES = ['goal', 'explicit', 'type', 'auto'] as const
const frameworkSourceFromMeta = (meta: Record<string, unknown> | undefined): string | null => {
  const raw = meta && meta.frameworkSource
  return typeof raw === 'string' && (FRAMEWORK_SOURCES as readonly string[]).includes(raw) ? raw : null
}

const isHashtags = (line: string) => /^#/.test(line)

const splitPost = (text: string) => {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean)
  const first = lines[0] ?? ''
  // A hook is one line. If the writer opened with a long sentence, the first
  // sentence becomes the hook and the rest stays in the body.
  const cut = first.length > 120 ? first.indexOf('. ') : -1
  const hook = cut > 20 ? first.slice(0, cut + 1) : first
  const hookRest = cut > 20 ? first.slice(cut + 2).trim() : ''
  // Hashtags belong to the body, not to the call to action: a post often ends
  // on tags, and reading the tags as the CTA loses the sentence that asks for
  // something.
  const tags = lines.slice(1).filter(isHashtags)
  const rest = lines.slice(1).filter(l => !isHashtags(l))
  const last = rest[rest.length - 1] ?? ''
  const cta = CTA_WORDS.some(w => last.includes(w)) ? last : ''
  const middle = cta ? rest.slice(0, -1) : rest
  const body = [hookRest, ...middle, ...tags].filter(Boolean).join('\n\n')
  return { hook, body, cta, lines }
}

// المحرك بيكرر أحيانًا وسم البيانات اللي حوالين الطلب («بيانات») في أول النص
// أو آخره. الوسم ده مش نص: بيتشال قبل أي عرض أو حفظ، في كل المسارات.
export const stripDataMarkers = (raw: string) =>
  String(raw || '')
    .split('\n')
    .filter(line => !/^\s*(?:<<<\s*)?بيانات\s*(?:>>>)?\s*$/.test(line))
    .join('\n')
    .replace(/^\s*(?:<<<\s*)?بيانات\s+(?=\S)/, '')
    .replace(/\s*بيانات\s*$/, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

const missingFieldNotes = (warnings: string[]) => warnings.filter(w => /لا يوجد|فارغ/.test(w))

export async function runJourney(input: JourneyInput): Promise<Journey> {
  const { market, profile, type } = input
  const started = Date.now()

  // 1. The fallback is built first: if anything below fails, this is what ships.
  const draft = assemble(input)

  const entries = lexiconEntries(market, input.brief ?? '')
  const register = registerFor(market.id, type.workerType)
  const requestText = warehouseBrief(input)
  const supports = modelSupportsMarket(market.id)

  // 2. The model writes.
  let engine: Journey['engine'] = 'assembler'
  let engineNote = ''
  let text = draft.body
  let modelWarnings: string[] = []
  let modelIssues: { severity: string; match: string; why: string; suggestion: string }[] = []
  let passes = 1
  let modelScore: number | null = null
  let framework: PieceFramework | null = null
  let frameworkSource: string | null = null
  let notes: string[] = []
  let brief: ModelBrief | null = null
  // المحرك فشل أو حصته خلصت: النص البديل بيتسلّم، والحالتين بيتقالوا في الشاشة.
  let quota = false
  let failure: string | undefined

  // اللغة اللي النمط بيتكتب بيها: إنجليزي = مسار إنجليزي في المحرك، مش
  // عربي بملصق إنجليزي. و«لهجة أخرى» بتتبعت باسمها مش بكود غلط.
  const spoken = speechOf(profile)
  const requestLanguage: 'ar' | 'en' = spoken.language === 'en' ? 'en' : 'ar'
  const enDialect = ['us', 'uk', 'ca'].includes(spoken.dialect) ? spoken.dialect : 'us'
  const otherDialect = requestLanguage === 'ar' && spoken.dialect === 'other' ? (spoken.dialectOther ?? '').trim() : ''
  // لهجة المحرك المختارة. لو مفيش، مفيش توليد: المحرك ما بيكتبش سعودي بالنيابة
  // عن حد، والشاشة بتطلب اللهجة قبل أي نداء.
  // قطاع العلامة الحقيقي: الحقل اللي في الهوية هو المصدر، واللي جاي في الطلب
  // بيكسب لو موجود. القيمة دي هي domain اللي بيتبعت للمحرك.
  const sector = ((input.sector ?? '').trim() || value(input.fields, 'f-sector')).trim()
  const chosenDialect = profileDialect(profile)
  if (requestLanguage === 'ar' && !chosenDialect && !otherDialect) {
    return {
      title: '', body: '', cta: '', engine: 'assembler', engineNote: '',
      shelves: [], notes: [], warnings: ['اختار لهجة الكتابة الأول — سعودي، إماراتي، مصري، أردني، أو «عامة» للفصحى المبسّطة. المحرك مش بيكتب بلهجة سوق بالنيابة عنك.'],
      trace: [], score: 0, ms: Date.now() - started, requestText, blocked: 'dialect',
    }
  }
  const requestDialect = requestLanguage === 'en' ? enDialect : (otherDialect ? '' : (chosenDialect ?? ''))

  if (supports) {
    // نفس المادة اللي في requestText، بس مقسومة طبقات: الوركر بياخد منها
    // اللي محتاجه لنوع المحتوى والهدف، والنص الكامل بيفضل fallback لوركر قديم.
    const layers = applyOverrides(buildLayers({
      fields: input.fields,
      brandName: input.brandName,
      market,
      profile,
      channelLabel: input.channelLabel,
      shape: (type.formats.find(f => f.id === input.formatId)?.shape ?? type.shape),
      audience: input.audience,
    }), input.overrides)
    // «تعليمات أخرى»: بتتحفظ في المتغير لوحدها، والمفتاح بيتضاف للجسم بس لما
    // يكون فيه نص — عشان الحقل الفاضي يخلّي الطلب مطابق بالبايت للي قبله.
    const otherNotes = (input.notes ?? '').trim().slice(0, NOTES_MAX_CHARS)
    const omit = (input.omit ?? []).filter(key => typeof key === 'string' && key.trim()).map(key => key.trim())
    // أسماء الشرائح اللي الشخص كتبها بنفسه: بتروح للطلب كجمهور.
    const segmentNames = (input.fields ?? [])
      .filter(field => field.id.startsWith('f-aud-seg-') && field.value.trim())
      .map(field => field.label.trim())
      .filter(Boolean)
    const draftText = (input.draft ?? '').trim().slice(0, 6000)
    const request = {
      // النص المسطّح بيتشال منه سطور الطبقات المقفولة، وإلا المحفوظ يقول حاجة
      // والمعاينة تقول حاجة تانية.
      text: stripOmittedLines(requestText, omit),
      request: (input.brief ?? '').trim(),
      layers,
      tone: register,
      // وضع التظبيط: المسودة بتروح في حقلها، والطلب نفسه بيقول «ظبّط» مش «اكتب».
      // من غير مسودة ما بنبعتش الوضع خالص، فالطلب يفضل زي ما هو.
      ...(draftText && input.mode === 'retouch' ? { mode: 'retouch', draft: draftText } : {}),
      // الشكل حقل لوحده، مش جوه البريف: الوركر بيدي كل شكل تعليمة تشكيل خاصة.
      ...(input.formatId ? { format: input.formatId } : {}),
      // طول الريل المطلوب حقل مستقل، مش سطر جوه البريف: البريف بيتغلف كبيانات
      // والشغل الحسابي بيتقرا مادة، فالتعليمة لازم توصل في قناة التعليمات.
      ...(Number(input.targetSeconds) > 0 ? { targetSeconds: Math.round(Number(input.targetSeconds)) } : {}),
      // The person's own goal, or nothing at all: «تلقائي» leaves the choice
      // to the writer rather than guessing one for it.
      goal: workerGoalFor(input.objective.id),
      framework: input.frameworkId || null,
      contentType: type.workerType,
      // كود لهجة السوق (eg/sa/ae/jo) مش الاسم المخزّن: مساحة عمل قديمة بتحفظ
      // اللهجة باسمها («المصرية»، «الخليجية»)، والـworker بيقرا الكود — فكانت
      // بتسقط على السعودية في صمت. marketOf بيرجّع الكود دايمًا.
      // لهجة النمط هي اللي بتحكم لما تكون من لهجات المحرك الأربعة؛ غير كده
      // لهجة السوق. كده اختيار اليوزر في نمط الكتابة بيوصل للمحرك فعلًا.
      dialect: requestDialect,
      // سوق المعجم اللي المصطلحات جاية منه، عشان الوركر يعرف يوفّق بينه وبين
      // اللهجة المختارة بدل ما يخلط سطرين من سوقين في برومبت واحد.
      market: { id: market.id, name: market.name, dialect: marketDialectCode(market) },
      // قطاع العلامة الحقيقي، مش 'media' ثابتة.
      domain: sector,
      tenant: tenantLine({ ...input, sector }),
      entries,
      limit: 24,
      // اختيارات نمط الكتابة بتوصل باراميترات صريحة، مش سطور في وصف العلامة.
      language: requestLanguage,
      registerChoice: requestLanguage === 'en' ? (spoken.enRegister ?? 'semiformal') : null,
      formality: requestLanguage === 'en' ? null : spoken.formality,
      toneLabel: spoken.tone || null,
      // الشريحة اللي الشخص كتبها بنفسه (f-aud-seg-) هي الجمهور الحقيقي لما
      // مفيش شريحة هيكلية مختارة؛ قبل كده كان الحقل بيتبعت null والوصف بس هو
      // اللي بيوصل جوه الطبقات.
      audience: segmentLabel(spoken.segment) || segmentNames.join(' · ') || null,
      dialectOther: requestLanguage === 'ar' && spoken.dialect === 'other' ? (spoken.dialectOther ?? '').trim() || null : null,
    }
    // الأمثلة حقل لوحده، وبتتحط بس لما يكون فيه أمثلة: الطلب من غيرها
    // بيطلع بنفس الشكل القديم بالحرف.
    const examples = omit.includes('examples') ? [] : (input.examples ?? []).map(x => String(x ?? '').trim()).filter(Boolean).slice(0, EXAMPLES_MAX)
    // المقفول بيتشال من الجسم نفسه: ما بيتبعتش فاضي، ما بيتبعتش خالص. الشغال
    // كله = الجسم زي ما كان بالحرف، ومفيش أي مفتاح جديد.
    const body: Record<string, unknown> = { ...request }
    if (omit.includes('examples')) delete body.examples
    if (omit.includes('identity')) { delete body.tenant; delete body.domain; if (body.layers) delete (body.layers as Record<string, unknown>).core }
    if (omit.includes('tone')) { delete body.tone; delete body.toneLabel; if (body.layers) delete (body.layers as Record<string, unknown>).voice }
    if (omit.includes('dialect')) {
      delete body.dialect
      delete body.formality
      delete body.registerChoice
      delete body.dialectOther
      if (body.layers) delete (body.layers as Record<string, unknown>).market
    }
    if (omit.includes('audience')) { delete body.audience; if (body.layers) delete (body.layers as Record<string, unknown>).audience }
    if (omit.includes('restrictions') && body.layers) delete (body.layers as Record<string, unknown>).restrictions
    if (omit.includes('framework')) delete body.framework
    const withExamples = (examples.length ? { ...body, examples } : body) as unknown as typeof request
    const withNotes = otherNotes ? { ...withExamples, notes: otherNotes } : withExamples
    // omit بيتضاف بس لما فيه حاجة مقفولة: كله شغال = الجسم زي ما كان بالحرف.
    let payload = (omit.length ? { ...withNotes, omit } : withNotes) as Record<string, unknown>
    // Kept locally so the exact body can be inspected or replayed while the
    // worker is being tested. It holds the brand's own material, nothing else.
    try { sessionStorage.setItem('siyaq.lastRequest', JSON.stringify(payload)) } catch { /* private mode */ }
    // المعاينة: نفس الجسم اللي كان هيتبعت بالحرف، على مسار بيرجّع الرسالتين
    // من غير مكالمة للموديل. مفيش توليد ومفيش كتابة ومفيش حصة.
    if (input.dryRun) {
      try {
        const preview = await apiCall<PromptPreview>('/api/prompt-preview', payload, { token: input.token, timeoutMs: 20000 })
        return {
          title: '', body: '', cta: '', engine: 'assembler', engineNote: '',
          shelves: [], notes: [], warnings: [], trace: [], score: 0, ms: Date.now() - started,
          requestText, preview,
        }
      } catch (err) {
        const api = err as { message?: string }
        return {
          title: '', body: '', cta: '', engine: 'assembler', engineNote: '',
          shelves: [], notes: [], warnings: [api && api.message ? api.message : 'تعذّر تجهيز المعاينة. جرّب تاني.'],
          trace: [], score: 0, ms: Date.now() - started, requestText, blocked: 'preview',
        }
      }
    }
    const call = await callModel(payload as unknown as Parameters<typeof callModel>[0], { token: input.token })
    if (call.ok && call.reply) {
      text = stripDataMarkers(call.reply.text)
      engine = 'model'
      engineNote = 'كتبه المحرك من مواد علامتك، وفحصته قواعدك ومعجم سوقك.'
      modelWarnings = call.reply.warnings
      modelIssues = call.reply.issues
      passes = call.reply.review.passes
      modelScore = call.reply.review.score
      framework = frameworkFromMeta(call.reply.meta)
      frameworkSource = frameworkSourceFromMeta(call.reply.meta)
      notes = call.reply.notes
      brief = call.reply.brief
    } else {
      // المحرك ما كتبش: النص اللي المُجمِّع حسبه في الأول هو اللي بيتسلّم،
      // ومكتوب عليه إنه من قواعد التطبيق مش من المحرك. البديل بيتحسب أصلًا،
      // فرميه كان معناه إن المستخدم يطلع من غير أي نص.
      // نفس جملة الـAPI بالحرف، من غير نقطة في الآخر عشان الجملة تكمل.
      const engineText = call.quota ? lastQuotaSentenceText().replace(/\.$/, '') : `المحرك رجّع خطأ (${call.error ?? 'غير معروف'})`
      engineNote = `${engineText}، فالنص ده اتبنى بقواعد التطبيق من مواد علامتك، مش من المحرك. راجعه قبل الاعتماد، وأعد التوليد لما المحرك يرجع.` +
        (requestLanguage === 'en' ? ' والنص البديل اللي بيبنيه التطبيق عربي؛ الإنجليزي بيتكتب من المحرك بس.' : '')
      quota = call.quota === true
      failure = call.quota ? undefined : (call.error ?? 'خطأ غير معروف')
      if (!draft.ready || !draft.body.trim()) {
        // المُجمِّع نفسه مش لاقي مادة كافية: هنا مفيش نص نسلّمه، والرسالة بتقولها.
        return {
          title: '', body: '', cta: '', engine: 'assembler', engineNote: '',
          shelves: [], warnings: draft.warnings, trace: [], score: 0, ms: Date.now() - started, requestText,
          notes: [], brief: null, frameworkSource: null, quota, failure,
        }
      }
      text = draft.body
    }
  } else {
    engineNote = `السوق ده مش من الأربعة اللي المحرك بيكتب لها. هذا النص بُني بقواعد التطبيق لسوق ${market.name}.`
  }

  // 3. The shelves constrain the output. The market lexicon is applied to what
  //    the model produced, and every swap is reported on the shelf.
  const swapped: string[] = []
  const held: string[] = []
  const approved = market.glossary.filter(t => /المعتمدة|الكلمة المعتمدة/.test(t.note) && t.term !== t.local)
  approved.forEach(term => {
    const swap = replaceWholeWord(text, term.term, term.local)
    if (swap.count > 0) {
      text = swap.text
      swapped.push(`${term.term} → ${term.local}`)
    } else if (hasInsideWord(text, term.term)) {
      // «إبريقك» carries the possessive, so the swap would produce «دلةك».
      held.push(`«${term.term}» وردت ملتصقة بضمير أو حرف، والتبديل الآلي يفسد الصيغة. تحتاج قرارًا.`)
    }
  })
  market.avoid.filter(w => w && text.includes(w)).forEach(word => {
    const swap = replaceWholeWord(text, word, '')
    text = swap.text.replace(/ {2,}/g, ' ').trim()
    swapped.push(`حُذفت «${word}» (ممنوعة في ${market.name})`)
  })

  const post = splitPost(text)
  const local = reviewText(text, {
    banned: profile.banned,
    avoid: market.avoid,
    maxChars: type.maxChars,
    ctaExpected: type.ctaExpected,
    registerLabel: registerLabel(register),
    // لهجة السوق بنفس الكود اللي بيتبعت للمحرك: الكلمة بتتحسب غلط بس لو
    // كانت من لهجة تانية.
    dialect: marketDialectCode(market),
    // فحص الأرقام: طلب الشخص ونصه الجاهز (في وضع التظبيط) هما مرجع الأرقام —
    // مش غلاف الطلب كله، لأن الغلاف فيه أعداد بتاعة الشكل نفسه. وحقول الهوية
    // المعتمدة هي حقائق العلامة.
    request: [input.ask || input.brief || '', input.draft ?? ''].filter(Boolean).join('\n'),
    facts: input.fields.filter(field => field.value.trim()).map(field => `${field.label}: ${field.value}`),
    // أرقام أمثلة النمط مش جزء من الطلب: بتتساب على جنب في فحص الأرقام.
    styleExample: (profile.examples || []).map(example => example.text).join('\n'),
    // نص التفريغ: أي توكيد في القطعة مش فيه بيتعلّم كزيادة.
    source: input.source ?? '',
  })

  // ملاحظات الأرقام بتروح لشاشة المراجعة، مش لشاشة القواعد.
  const highRules = local.findings.filter(f => f.severity === 'high' && f.kind !== 'number')
  const softFindings = local.findings.filter(f => f.severity !== 'high' || f.kind === 'number')
  const score = modelScore != null ? Math.round((modelScore + local.score) / 2) : local.score

  const shelves: ShelfResult[] = [
    {
      id: 'identity',
      name: 'الهوية',
      status: 'passed',
      detail: `إصدار ${input.dnaVersionLabel} · ${[ 'f-pos', 'f-promise', 'f-diff' ].filter(id => (approvedOf(input.fields).find(f => f.id === id)?.value ?? '').trim()).length} حقول معتمدة`,
      changed: [value(input.fields, 'f-pos') ? `التموضع: ${value(input.fields, 'f-pos')}` : '', input.audience?.summary ? `الجمهور: ${input.audience.name}` : ''].filter(Boolean),
      rejected: missingFieldNotes(draft.warnings),
    },
    {
      id: 'lexicon',
      name: 'المعجم',
      status: swapped.length ? 'changed' : held.length ? 'rejected' : 'passed',
      detail: `${market.name} · ${entries.length} مصطلحًا أُرسلت للمحرك`,
      changed: swapped,
      rejected: [
        ...held,
        ...highRules.filter(f => f.why.includes('معجم') || f.why.includes('السوق')).map(f => `${f.match}: ${f.why}`),
      ],
    },
    {
      id: 'tone',
      name: 'النبرة',
      status: 'passed',
      detail: `${registerLabel(register)} · ${styleLine(profile.style)}`,
      changed: [`نمط ${profileTitle(speechOf(profile))}`],
      rejected: profile.status === 'approved' ? [] : [`نمط الكتابة «${profileTitle(speechOf(profile))}» مش معتمد، والاعتماد مطلوب قبل النشر.`],
    },
    {
      id: 'rules',
      name: 'القواعد',
      status: highRules.length ? 'rejected' : 'passed',
      detail: `${profile.rules.length} قاعدة · ${profile.banned.length} كلمة محظورة`,
      changed: [],
      rejected: highRules.map(f => `«${f.match}» — ${f.why}`),
    },
    {
      id: 'review',
      name: 'المراجعة',
      status: softFindings.length || modelIssues.length ? 'changed' : 'passed',
      detail: `درجة ${score} · ${passes === 2 ? 'مروران: المحرك أعاد الصياغة بعد الملاحظات' : 'مرور واحد'}${engine === 'assembler' ? ' · مراجعة محلية فقط' : ''}`,
      changed: passes === 2 ? ['أعاد المحرك صياغة النص بعد ملاحظات الكاشف.'] : [],
      rejected: [
        ...modelIssues.slice(0, 6).map(i => `${i.match} — ${i.why}`),
        ...softFindings.map(f => `${f.match} — ${f.why}`),
      ],
    },
  ]

  // When the model wrote the post, the assembler's own limitations (no approved
  // phrase pairs, no proof rows) are not warnings about this text, so they stay
  // out of the list. Only gaps in the brand file itself survive, because those
  // are true whatever wrote the piece.
  // حارس اللغة: السطور اللي شكلها فقرة مش عربية بتتقال فوق كل حاجة، لأنها
  // بتوقف الاعتماد. الحارس على النص العربي بس، فمساحة إنجليزي ما بتتأثرش.
  const foreign = foreignProseLines(text)
  const foreignNote = foreign.length
    ? `النص فيه ${foreign.length === 1 ? 'سطر' : `${foreign.length} سطور`} مش عربي — مش هيتعمد قبل ما يتصلّح: ` +
      foreign.map(line => `سطر ${line.line}: «${foreignLineSnippet(line.text)}»`).join(' · ')
    : ''

  const warnings = [
    ...(foreignNote ? [foreignNote] : []),
    ...(engine === 'assembler' ? [engineNote] : []),
    ...(engine === 'assembler' ? draft.warnings : missingFieldNotes(draft.warnings)),
    ...modelWarnings,
  ].filter(Boolean)

  // The title never repeats the body. The engine writes a hook that the body
  // does not carry, so its hook is a title; the local rules path starts the body
  // with the same line, and there a copy is no title at all — the field stays
  // empty instead.
  const repeatsBody = (candidate: string) => {
    // Punctuation and the «— brand» suffix are what make a copy look different
    // to a string compare, so both sides are compared as bare words.
    const plain = (value: string) => value.replace(/[«»"'.,،؛:!?…\-–—\s]+/g, ' ').trim()
    const first = (post.body || draft.body).split('\n').map(line => line.trim()).filter(Boolean)[0] ?? ''
    const title = candidate.trim()
    if (!title || !first) return false
    const core = plain(title.split('—')[0])
    const head = plain(first)
    if (!core || !head) return false
    return head === core || head.startsWith(core) || core.startsWith(head)
  }
  const title = engine === 'model' ? (post.hook || draft.title) : (repeatsBody(draft.title) ? '' : draft.title)

  return {
    title,
    body: post.body || draft.body,
    cta: post.cta || draft.cta,
    framework,
    frameworkSource,
    notes,
    brief,
    engine,
    engineNote,
    shelves,
    warnings,
    trace: draft.trace,
    score,
    ms: Date.now() - started,
    requestText,
    // النص ده من قواعد التطبيق لما المحرك ما يكتبش: الحالة بتوصل للشاشة مع النص،
    // مش بدلًا منه.
    ...(quota ? { quota: true } : {}),
    ...(failure ? { failure } : {}),
  }
}
