// The assembler: deterministic text from stored brand data.
//
// It composes only from values the user has already entered — the brand DNA
// fields, one verified fact, the chosen writing profile's rules and banned
// words, and the market glossary. It never invents a claim, a number or a
// benefit. When the data is too thin to say something honest it says so in
// `warnings` and leaves the gap visible instead of padding the text.
//
// The single seam for a model later is `assemble()`: replace this function's
// body with a call that returns the same shape and nothing else in the app moves.

import { facts, type AudienceSegment, type DnaField, type Market, type WritingProfile } from '../../data/brand'
import type { Choice, TraceItem } from '../../data/content'

export interface AssembleInput {
  brandName: string
  tagline: string
  dnaVersionLabel: string
  fields: DnaField[]
  profile: WritingProfile
  market: Market
  audience: AudienceSegment
  type: Choice
  objective: Choice
  brief: string
}

export interface AssembleResult {
  ready: boolean
  title: string
  body: string
  cta: string
  trace: TraceItem[]
  warnings: string[]
}

const value = (fields: DnaField[], id: string) => (fields.find(f => f.id === id)?.value ?? '').trim()
const label = (fields: DnaField[], id: string) => fields.find(f => f.id === id)?.label ?? id

const firstSentence = (text: string) => {
  const cut = text.indexOf('. ')
  return (cut === -1 ? text : text.slice(0, cut)).replace(/\.$/, '').trim()
}

const sentence = (text: string) => {
  const t = text.trim()
  if (!t) return ''
  return /[.!؟]$/.test(t) ? t : `${t}.`
}

const ctaFor = (objectiveId: string, brandName: string, typeId: string): string => {
  if (objectiveId === 'sales') return `اطلب من متجر ${brandName}`
  if (objectiveId === 'engagement') return typeId === 'email' ? 'رُدّ علينا بهذه الرسالة' : 'شاركنا رأيك في التعليقات'
  if (objectiveId === 'educate') return 'اقرأ التفاصيل كاملة'
  return `اعرف المزيد عن ${brandName}`
}

// A question built only from stored audience needs, used when the profile asks
// for a closing question. Nothing invented: it names two real needs.
const closingQuestion = (audience: AudienceSegment): string => {
  const needs = audience.needs.filter(Boolean)
  if (needs.length >= 2) return `أيّهما يهمّك أكثر: ${needs[0]} أم ${needs[1]}؟`
  if (needs.length === 1) return `ما رأيك في ${needs[0]}؟`
  return ''
}

export function assemble(input: AssembleInput): AssembleResult {
  const { fields, profile, market, audience, type, objective, brandName, dnaVersionLabel } = input
  const warnings: string[] = []
  const trace: TraceItem[] = []

  const positioning = value(fields, 'f-pos')
  const promise = value(fields, 'f-promise')
  const diff = value(fields, 'f-diff')
  const identity = value(fields, 'f-identity')
  const vision = value(fields, 'f-vision')
  const sayRule = value(fields, 'f-say')

  const used = (id: string, text: string) => {
    if (text) trace.push({ source: `حقل الهوية · ${label(fields, id)}`, detail: text })
  }
  used('f-pos', positioning)
  used('f-promise', promise)
  used('f-diff', diff)
  used('f-identity', identity)
  used('f-vision', vision)

  if (!positioning) warnings.push('لا يوجد تموضع معتمد في ملف العلامة، والنص بُني على الوصف فقط. اكتب التموضع ليصبح النص أدق.')
  if (!promise) warnings.push('لا يوجد وعد معتمد في ملف العلامة، فالنص يخلو من الوعد الذي يميّز العلامة.')
  if (!diff) warnings.push('«ما يميّزنا» فارغ أو غير معتمد، لذلك لا يحتوي النص على سبب للاختيار.')

  const proof = facts.find(f => f.verified && f.kind === 'fact')
  if (proof) trace.push({ source: `حقيقة موثّقة · ${proof.title}`, detail: proof.detail })
  else warnings.push('لا توجد حقائق موثّقة في ملف العلامة، والنص بلا دليل يمكن التحقق منه.')

  trace.push({ source: `نمط الكتابة · ${profile.name}`, detail: `${profile.rules.length} قاعدة نبرة · ${profile.banned.length} كلمة محظورة · لهجة ${profile.dialect}` })
  trace.push({ source: `السوق · ${market.name}`, detail: `تغطية المعجم ${market.coverage}% · ${market.glossary.length} مصطلحات` })
  trace.push({ source: `الجمهور · ${audience.name}`, detail: audience.summary })
  const notes = [
    audience.needs.length ? `يحتاج: ${audience.needs.join('، ')}` : '',
    audience.objections.length ? `يعترض على: ${audience.objections.join('، ')}` : '',
  ].filter(Boolean)
  if (notes.length) trace.push({ source: 'ملاحظات للمراجع · الجمهور', detail: notes.join(' · ') })
  trace.push({ source: 'إصدار الهوية', detail: dnaVersionLabel })

  if (profile.status !== 'approved') warnings.push(`نمط الكتابة «${profile.name}» غير معتمد بعد، والنص مبني عليه مؤقتًا.`)
  if (market.status !== 'complete') warnings.push(`معجم ${market.name} غير مكتمل (تغطية ${market.coverage}%)، والمصطلحات المحلية فيه جزئية.`)

  const audienceLine = [audience.name, audience.age].filter(Boolean).join(' · ')
  const proofLine = proof ? sentence(`${proof.title}: ${proof.detail}`) : ''
  const wantsQuestion = /سؤال/.test(sayRule) || profile.rules.some(r => r.kind === 'do' && /سؤال/.test(r.text))
  const question = wantsQuestion ? closingQuestion(audience) : ''

  let title = ''
  let body = ''
  const cta = ctaFor(objective.id, brandName, type.id)

  if (type.id === 'social') {
    title = firstSentence(promise || positioning || identity || input.tagline)
    body = [
      sentence(positioning || identity),
      sentence(promise),
      sentence(diff),
      proofLine,
      question,
    ].filter(Boolean).join('\n\n')
  } else if (type.id === 'article') {
    title = firstSentence(promise || positioning || input.tagline)
    body = [
      sentence(positioning || identity),
      `لمن نكتب\n${audienceLine}. ${audience.summary}`,
      `ما يميّزنا\n${sentence(diff) || '—'}`,
      `ما نعرفه ونستطيع إثباته\n${proof ? `${proof.title}: ${proof.detail}` : '—'}`,
      `الخلاصة\n${sentence(promise) || sentence(vision) || '—'}`,
    ].filter(Boolean).join('\n\n')
  } else if (type.id === 'email') {
    title = firstSentence(promise || positioning || input.tagline)
    body = [
      `أهلًا،`,
      sentence(positioning || identity),
      sentence(diff),
      proofLine,
      question,
      `${cta}.`,
      `— ${brandName}`,
    ].filter(Boolean).join('\n\n')
  } else {
    title = input.tagline || firstSentence(positioning)
    body = [sentence(promise), sentence(diff), proofLine].filter(Boolean).join('\n')
  }

  // Banned words from the chosen profile. Checked mechanically, reported, removed.
  const hits = profile.banned.filter(word => word && body.includes(word))
  hits.forEach(word => {
    body = body.split(word).join('').replace(/ {2,}/g, ' ').trim()
    warnings.push(`الكلمة «${word}» محظورة في هذا النمط وأُزيلت من النص.`)
  })
  if (hits.length) trace.push({ source: 'قائمة المحظورات', detail: `أُزيلت: ${hits.join('، ')}` })

  // Glossary: substitute only where the market marks a local word as the approved
  // one. Everything else is flagged for the editor instead of rewritten, because
  // a blind synonym swap produces broken Arabic.
  const substituted: string[] = []
  const review: string[] = []
  market.glossary.forEach(term => {
    if (!term.term || !term.local || term.term === term.local) return
    const approvedWord = /المعتمدة|الكلمة المعتمدة/.test(term.note)
    if (approvedWord && body.includes(term.term)) {
      body = body.split(term.term).join(term.local)
      substituted.push(`${term.term} → ${term.local}`)
    } else if (body.includes(term.term)) {
      review.push(`${term.term} → ${term.local}`)
    }
  })
  if (substituted.length) trace.push({ source: `معجم ${market.name} · تبديل معتمد`, detail: substituted.join('، ') })
  if (review.length) warnings.push(`مصطلحات تحتاج قرارًا لهذا السوق: ${review.join('، ')}.`)

  return { ready: body.trim().length > 0, title: title || 'بلا عنوان', body: body.trim(), cta, trace, warnings }
}
