// The assembler: deterministic text from stored brand data.
//
// It composes only from values the user has already entered — the brand DNA
// fields, one verified fact, the chosen writing profile's executable style and
// banned words, and the market's approved phrase pairs. It never invents a
// claim, a number or a benefit. When the data is too thin to say something
// honest it says so in `warnings` and leaves the gap visible.
//
// The single seam for a model later is `assemble()`: replace this function's
// body with a call that returns the same shape and nothing else in the app moves.

import { facts, type AudienceSegment, type DnaField, type Market, type ProfileStyle, type WritingProfile } from '../../data/brand'
import type { Choice, TraceItem } from '../../data/content'
import { replaceWholeWord } from './lexicon'

export interface AssembleInput {
  brandName: string
  tagline: string
  dnaVersionLabel: string
  fields: DnaField[]
  profile: WritingProfile
  market: Market
  audience?: AudienceSegment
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

// The first clause of a sentence: short enough to carry a headline.
const firstClause = (text: string) => {
  const cut = text.split(/[،.]/)[0] ?? text
  return cut.replace(/[.،]$/, '').trim()
}

const sentence = (text: string) => {
  const t = text.trim()
  if (!t) return ''
  return /[.!؟]$/.test(t) ? t : `${t}.`
}

const plural = (style: ProfileStyle) => style.address === 'plural'

const ctaFor = (objectiveId: string, brandName: string, typeId: string, style: ProfileStyle): string => {
  const p = plural(style)
  if (objectiveId === 'sales') return p ? `اطلبوا من متجر ${brandName}` : `اطلب من متجر ${brandName}`
  if (objectiveId === 'engagement') {
    if (typeId === 'email') return p ? 'رُدّوا علينا بهذه الرسالة' : 'رُدّ علينا بهذه الرسالة'
    return p ? 'شاركوا رأيكم في التعليقات' : 'شاركنا رأيك في التعليقات'
  }
  if (objectiveId === 'educate') return p ? 'اقرأوا التفاصيل كاملة' : 'اقرأ التفاصيل كاملة'
  return p ? `اعرفوا المزيد عن ${brandName}` : `اعرف المزيد عن ${brandName}`
}

// A question built only from stored audience needs. Nothing invented: it names
// two real needs, in the profile's address.
const needsQuestion = (audience: AudienceSegment, style: ProfileStyle): string => {
  const needs = audience.needs.filter(Boolean)
  const p = plural(style)
  if (needs.length >= 2) return `أيّهما يهمّ${p ? 'كم' : 'ك'} أكثر: ${needs[0]} أم ${needs[1]}؟`
  if (needs.length === 1) return `ما رأي${p ? 'كم' : 'ك'} في ${needs[0]}؟`
  return ''
}

// Sentence-length control is paragraph grouping: one idea per block, two, or three.
const group = (items: string[], size: number): string[] => {
  const clean = items.filter(Boolean)
  if (!clean.length) return []
  const blocks: string[] = []
  for (let i = 0; i < clean.length; i += size) blocks.push(clean.slice(i, i + size).join(' '))
  return blocks
}

const styleSummary = (style: ProfileStyle) => {
  const opener = style.opener === 'question' ? 'يفتح بسؤال' : style.opener === 'scene' ? 'يفتح بمشهد من حياة القارئ' : 'يفتح بالتموضع'
  const length = style.sentence === 'short' ? 'فكرة واحدة لكل فقرة' : style.sentence === 'long' ? 'ثلاث جمل في الفقرة' : 'فكرتان في الفقرة'
  const formality = style.formality === 'literary' ? 'فصحى مصقولة' : 'فصحى مباشرة'
  const address = style.address === 'plural' ? 'يخاطب الجمع' : 'يخاطب المفرد'
  const closer = style.closer === 'question' ? 'يختم بسؤال' : style.closer === 'invitation' ? 'يختم بدعوة' : 'يختم بعبارة تقريرية'
  const order = style.order === 'proof-first' ? 'الدليل قبل الادعاء' : style.order === 'claim-first' ? 'الادعاء قبل الدليل' : 'الجمهور أولًا'
  const depth = style.depth === 'full' ? 'دليلان' : 'دليل واحد'
  return `${opener} · ${length} · ${formality} · ${address} · ${closer} · ${order} · ${depth}`
}

// No segment is asked for in the studio right now, so the rules path runs
// without one: nothing is printed for it and no line is left blank.
const NO_AUDIENCE: AudienceSegment = { id: '', name: '', age: '', summary: '', needs: [], objections: [], channels: [] }

export function assemble(input: AssembleInput): AssembleResult {
  const { fields, profile, market, type, objective, brandName, dnaVersionLabel } = input
  const audience = input.audience ?? NO_AUDIENCE
  const style = profile.style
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

  const verifiedFacts = facts.filter(f => f.verified && f.kind === 'fact')
  const proofRows = style.depth === 'full' ? verifiedFacts.slice(0, 2) : verifiedFacts.slice(0, 1)
  proofRows.forEach(row => trace.push({ source: `حقيقة موثّقة · ${row.title}`, detail: row.detail }))
  if (!proofRows.length) warnings.push('لا توجد حقائق موثّقة في ملف العلامة، والنص بلا دليل يمكن التحقق منه.')

  trace.push({ source: `نمط الكتابة · ${profile.name}`, detail: styleSummary(style) })
  trace.push({ source: `السوق · ${market.name}`, detail: `تغطية المعجم ${market.coverage}% · ${market.glossary.length} مصطلحات · ${market.phrases.length} عبارات معتمدة` })
  if (audience.name || audience.summary) trace.push({ source: `الجمهور · ${audience.name}`, detail: audience.summary })
  const notes = [
    audience.needs.length ? `يحتاج: ${audience.needs.join('، ')}` : '',
    audience.objections.length ? `يعترض على: ${audience.objections.join('، ')}` : '',
  ].filter(Boolean)
  if (notes.length) trace.push({ source: 'ملاحظات للمراجع · الجمهور', detail: notes.join(' · ') })
  trace.push({ source: 'إصدار الهوية', detail: dnaVersionLabel })

  if (profile.status !== 'approved') warnings.push(`نمط الكتابة «${profile.name}» غير معتمد بعد، والنص مبني عليه مؤقتًا.`)
  if (profile.marketId !== 'all' && profile.marketId !== market.id) {
    warnings.push(`النمط «${profile.name}» مكتوب لسوق آخر، وأنت تولّد محتوى ${market.name}. راجع المفردات قبل الاعتماد.`)
  }
  if (market.status !== 'complete') warnings.push(`معجم ${market.name} غير مكتمل (تغطية ${market.coverage}%)، والمصطلحات المحلية فيه جزئية.`)

  const audienceLine = [audience.name, audience.age].filter(Boolean).join(' · ')
  const proofLines = proofRows.map(row => `${row.title}: ${row.detail}`)
  const proofLine = proofLines[0] ? sentence(proofLines[0]) : ''
  const question = needsQuestion(audience, style)
  const cta = ctaFor(objective.id, brandName, type.id, style)
  const wantsQuestionRule = /سؤال/.test(sayRule) || profile.rules.some(r => r.kind === 'do' && /سؤال/.test(r.text))

  // How the piece opens, in the profile's own voice.
  let opener = ''
  if (style.opener === 'question' && question) opener = question
  else if (style.opener === 'scene' && audience.summary) opener = sentence(audience.summary)

  // Formality decides whether the lead is framed as the brand speaking.
  const lead = sentence(positioning || identity)
  const framedLead = style.formality === 'literary' && lead ? `في ${brandName}، ${lead}` : lead

  // How it closes.
  const closerIsQuestion = style.closer === 'question' && question && style.opener !== 'question' ? question : ''
  const closerIsInvitation = style.closer === 'invitation' || (style.closer === 'question' && !closerIsQuestion)
  const closer = closerIsInvitation ? `${cta}.` : closerIsQuestion
  const trailingQuestion = closerIsQuestion || (wantsQuestionRule && style.opener !== 'question' ? question : '')

  const size = style.sentence === 'short' ? 1 : style.sentence === 'long' ? 3 : 2

  // Which middle leads, and whether the proof comes before or after the claim.
  // Pure ordering of the brand's own lines — no fact is rewritten or invented.
  const diffLine = sentence(diff)
  const proofBlock = proofLines.map(row => sentence(row))
  const audienceBlock = style.opener === 'scene' ? '' : sentence(audience.summary)
  const substance = style.order === 'proof-first'
    ? [framedLead, ...proofBlock, diffLine]
    : style.order === 'claim-first'
      ? [framedLead, diffLine, ...proofBlock]
      : [audienceBlock, framedLead, diffLine, ...proofBlock]

  const sections = {
    audience: `لمن نكتب\n${[audienceLine, audience.summary].filter(Boolean).join('. ')}`,
    claim: `ما يميّزنا\n${group([diffLine || '—'], size).join('\n\n')}`,
    proof: `ما نعرفه ونستطيع إثباته\n${proofLines.length ? proofLines.join('\n') : '—'}`,
  } as const
  const hasAudience = !!(audience.name || audience.summary)
  const sectionOrder = (style.order === 'proof-first'
    ? [sections.proof, sections.claim, sections.audience]
    : style.order === 'claim-first'
      ? [sections.claim, sections.proof, sections.audience]
      : [sections.audience, sections.claim, sections.proof]).filter(section => hasAudience || section !== sections.audience)

  let title = ''
  let body = ''

  if (type.id === 'social') {
    title = ''
    body = group([opener, ...substance, trailingQuestion || closer], size).join('\n\n')
  } else if (type.id === 'article') {
    title = ''
    body = [
      group([opener, framedLead], size).join('\n\n'),
      ...sectionOrder,
      `الخلاصة\n${sentence(promise) || sentence(vision) || '—'}`,
      trailingQuestion || closer,
    ].filter(Boolean).join('\n\n')
  } else if (type.id === 'email') {
    title = ''
    body = [
      'أهلًا،',
      group([opener, ...substance], size).join('\n\n'),
      trailingQuestion || closer,
      `— ${brandName}`,
    ].filter(Boolean).join('\n\n')
  } else {
    title = ''
    body = [...group([...substance, trailingQuestion || closer], size)].join('\n\n')
  }

  // The headline comes from what the piece is about — the differentiator first,
  // then the positioning — never from the line the piece happens to end on.
  const core = firstClause(diff || positioning || promise || identity)
  title = core ? `${core} — ${brandName}` : (input.tagline || brandName)

  // Market lexicon: approved phrase pairs only. Whole phrases, so the swap is
  // grammatical by construction; a single-word synonym swap is not applied.
  const swapped: string[] = []
  const pairs = [...market.phrases].sort((a, b) => b.from.length - a.from.length)
  const localise = (text: string) => {
    let out = text
    pairs.forEach(pair => {
      if (!pair.from || !pair.to) return
      const swap = replaceWholeWord(out, pair.from, pair.to)
      if (swap.count > 0) {
        out = swap.text
        if (!swapped.includes(`${pair.from} → ${pair.to}`)) swapped.push(`${pair.from} → ${pair.to}`)
      }
    })
    return out
  }
  body = localise(body)
  title = localise(title)

  // Market-avoided vocabulary (for example Gulf words in an Egypt piece).
  const avoided = market.avoid.filter(word => word && body.includes(word))
  avoided.forEach(word => {
    body = replaceWholeWord(body, word, '').text.replace(/ {2,}/g, ' ').trim()
    warnings.push(`الكلمة «${word}» ممنوعة في محتوى ${market.name} وأُزيلت.`)
  })
  if (avoided.length) trace.push({ source: `قيود ${market.name}`, detail: `أُزيلت: ${avoided.join('، ')}` })
  if (swapped.length) trace.push({ source: `عبارات معتمدة · ${market.name}`, detail: swapped.join(' · ') })
  else if (!market.phrases.length) warnings.push(`لا توجد عبارات معتمدة لهذا السوق بعد، فالنص خرج بمفردات الهوية كما هي.`)

  // Banned words from the chosen profile. Checked mechanically, reported, removed.
  const hits = profile.banned.filter(word => word && body.includes(word))
  hits.forEach(word => {
    body = replaceWholeWord(body, word, '').text.replace(/ {2,}/g, ' ').trim()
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
    const swap = replaceWholeWord(body, term.term, term.local)
    if (approvedWord && swap.count > 0) {
      body = swap.text
      substituted.push(`${term.term} → ${term.local}`)
    } else if (body.includes(term.term)) {
      review.push(`${term.term} → ${term.local}`)
    }
  })
  if (substituted.length) trace.push({ source: `معجم ${market.name} · تبديل معتمد`, detail: substituted.join('، ') })
  if (review.length) warnings.push(`مصطلحات تحتاج قرارًا لهذا السوق: ${review.join('، ')}.`)

  return { ready: body.trim().length > 0, title: title || 'بلا عنوان', body: body.trim(), cta, trace, warnings }
}
