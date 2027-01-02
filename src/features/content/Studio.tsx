import { t as tr, num, t, tf, useLang } from '../../i18n'
import { downloadScriptDocx, parseScript, setShotCell } from './script-docx'
import { ScriptTable } from './ScriptTable'
import { PRODUCT } from '../../data/product'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, CircleDot, Clock, Eye, FileText, Info, ListChecks, Mic, PenLine, Plus, RefreshCw, Send, Square, Trash2, TriangleAlert, X, Download } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Modal } from '../brand/parts'
import { resolveGoalFramework } from './frameworks'
import { formatsOnChannel, isApproved, isEditable, CHANNELS, CONTENT_TYPES, EXECUTION_TYPES, NOTES_MAX_CHARS, OBJECTIVES, executionLabel, executionStateLabel, executionStateOf, executionStateText, formatWhen, frameworkTitle, statusLabel, statusTone, workerGoalFor, type ExecutionType, type PieceFramework, type ShelfResult } from '../../data/content'
import { arabicDigits, dialectName, EGYPT_PROFILE_ID, marketDialectCode, profileTitle, speechOf } from '../../data/brand'
import { useBrandData } from '../brand/store'
import { canApprove, canEditText, useCaps } from '../team/caps'
import { useSession } from '../../lib/session'
import { apiCall } from '../../lib/api'
import { ENGINE_DIALECTS, EXAMPLES_CHARS, EXAMPLES_MAX, EXAMPLES_MIN, exampleText, explainApprovedExamples, manualExamples, modelSupportsMarket, tooLongFields, type LayerOverrides, type PromptPreview } from './shelves'
import { foreignLineSnippet, foreignProseLines, isForeignProse } from './language'
import { applyOverrides, buildLayers, OMIT_KEYS } from './layers'
import { RequestPanel } from './RequestPanel'
import { lastQuotaSentenceText } from './model'
import { FILLED_LABELS, fillRequestFromSentence, speechSupported, startDictation } from './agent'

type Edit = { title: string; body: string; cta: string }

const engineLabel = (engine?: string) =>
  engine === 'model' ? 'المحرك' : 'قواعد التطبيق'

const shelfTone = (status: ShelfResult['status']): 'warning' | 'info' | 'success' =>
  status === 'rejected' ? 'warning' : status === 'changed' ? 'info' : 'success'

export function Studio() {
  // تبديل اللغة بيعيد رسم الشاشة كلها.
  useLang()
  const store = useBrandData()
  const caps = useCaps()
  const session = useSession()
  const navigate = useNavigate()
  const { pieceId } = useParams<{ pieceId: string }>()
  // «ظبّط على البراند» من المكتبة: القطعة بتيجي في الاستعلام، والاستوديو يفتح
  // على وضع التظبيط بنصها — قطعة جديدة، مش تعديل على الأصل.
  const [searchParams] = useSearchParams()
  const retouchId = searchParams.get('retouch')
  const retouchApplied = useRef(false)
  // حذف المنشور من صفحته: خطوة تأكيد واحدة بتسمّي المنشور ونسخته.
  const [deleteOpen, setDeleteOpen] = useState(false)

  // سوق المساحة هو الافتراضي: اللي اتختار في «الأسواق واللهجات». مساحة ما
  // اختارتش سوقها بعد بتفتح على أول سوق زي الأول. الاختيار اليدوي في الجلسة
  // بيكسب دايمًا، وما بيتبدلش تحت إيد المستخدم.
  const workspaceMarket = store.markets.find(m => m.id === store.workspaceMarketId)
    ?? store.markets.find(m => m.id === 'eg')
    ?? store.markets[0]
  const workspaceDialect = workspaceMarket ? marketDialectCode(workspaceMarket) : ''
  // كل أنماط العلامة متاحة للتوليد: مفيش حالة اعتماد. النمط الافتراضي بيتبع
  // سوق المساحة: المربوط بالسوق الأول، وبعده اللي لهجته لهجة السوق، وبعدها
  // النمط المصري القديم كآخر حل.
  const inheritedProfile = (() => {
    const approved = store.profiles
    const linkedToMarket = workspaceMarket
      ? approved.find(p => p.marketId === workspaceMarket.id)
      : undefined
    if (linkedToMarket) return linkedToMarket
    const sameDialect = workspaceDialect
      ? approved.find(p => speechOf(p).dialect === workspaceDialect && (!p.marketId || p.marketId === 'all' || p.marketId === workspaceMarket?.id))
      : undefined
    if (sameDialect) return sameDialect
    const linked = approved.find(p => p.marketId && p.marketId !== 'all' && store.markets.some(m => m.id === p.marketId))
    if (linked) return linked
    return approved.find(p => p.id === EGYPT_PROFILE_ID) ?? approved[0]
  })()

  const [form, setForm] = useState({
    typeId: CONTENT_TYPES[0].id,
    // الشكل: بيتحدد لكل نوع. النوع اللي له أكتر من شكل بيبدأ فاضي — اختيار
    // الشكل قرار المستخدم، مش افتراض مننا. النوع اللي له شكل واحد بياخده على طول.
    formatId: CONTENT_TYPES[0].formats.length === 1 ? CONTENT_TYPES[0].formats[0].id : '',
    objectiveId: OBJECTIVES[0].id,
    // مفيش منصة افتراضية: المنصة بتحدد الأشكال المتاحة، فاختيارها قرار المستخدم.
    channelId: '',
    profileId: inheritedProfile?.id ?? '',
    // السوق الافتراضي مصر. لو النمط الافتراضي مربوط بسوق موجود، سوقه هو.
    marketId: (() => {
      const linked = inheritedProfile?.marketId && inheritedProfile.marketId !== 'all'
        ? store.markets.find(m => m.id === inheritedProfile.marketId)
        : undefined
      return linked?.id ?? workspaceMarket?.id ?? ''
    })(),
    brief: '',
    // وضع الطلب: «اكتب من بريف» أو «ظبّط نص جاهز». المسودة بتروح في حقلها،
    // والطلب بيقول «ظبّط» بدل «اكتب».
    mode: 'brief' as 'brief' | 'retouch',
    draft: '',
    // «تعليمات أخرى»: اختياري، بيتحفظ مع القطعة، وبيتبعت كطلب جوه غلاف البيانات.
    notes: '',
    // '' means «تلقائي»: the code picks the framework. Only sent when picked.
    frameworkId: '',
    // طول الريل المطلوب لما الطلب جاي من شاشة التفريغ. صفر = مفيش طول مطلوب،
    // وبلوك الشكل بيرجع لافتراضيه. المعاينة والتوليد بيبعتوا نفس الرقم ده.
    targetSeconds: 0,
  })
  // من شاشة التفريغ: فكرة Reel بتوصل هنا كطلب مكتوب بدل ما الشاشة تبدأ فاضية.
  // الفكرة بتتحوّل جملة طلب في نفس حقل البريف، والمقطع بياخد نوعه وشكله (Reel)،
  // والباقي (العلامة واللهجة والسوق) جاي من المساحة المفتوحة زي أي طلب تاني.
  useEffect(() => {
    if (pieceId) return
    let raw: string | null = null
    try { raw = localStorage.getItem('siyaq.transcribe.reel') } catch { return }
    if (!raw) return
    type ReelIdea = { title?: string; hook?: string; angle?: string; start?: string; end?: string }
    let idea: ReelIdea | null = null
    try { idea = JSON.parse(raw) as ReelIdea } catch { idea = null }
    try { localStorage.removeItem('siyaq.transcribe.reel') } catch { /* private mode */ }
    if (!idea) return
    // الجملة بتتبني من اللي الفكرة فعلاً بتملكه: الـHook، والزاوية، وتوقيت المقطع.
    // النقط والفواصل في آخر النص بتتشال عشان الجملة تطلع مرة واحدة نضيفة.
    const clean = (value?: string) => String(value || '').trim().replace(/[.،؛!]+$/, '')
    const hook = clean(idea.hook)
    const angle = clean(idea.angle) || clean(idea.title)
    const from = String(idea.start || '').trim()
    const to = String(idea.end || '').trim()
    const bits = [hook ? `اكتب Reel يبدأ بـ«${hook}»` : 'اكتب Reel']
    if (angle) bits.push(`الفكرة: ${angle}`)
    if (from && to) bits.push(`المقطع من ${from} إلى ${to}`)
    const sentence = `${bits.join('. ')}.`
    if (!sentence.trim()) return
    // الريل هو نفسه نوع السكريبت في الاستوديو، فالفكرة بتفتح على نفس النوع والشكل.
    const social = CONTENT_TYPES.find(t => t.id === 'social')
    setForm(prev => ({
      ...prev,
      mode: 'brief',
      brief: sentence,
      typeId: social ? social.id : prev.typeId,
      formatId: social && social.formats.some(f => f.id === 'reel') ? 'reel' : prev.formatId,
    }))
  }, [pieceId])
  // من شاشة التفريغ برضه: شكل مولّد (كاروسيل/بوستات/مقال) بيوصل كطلب مكتوب
  // بنوعه وشكله، مش بس أفكار الريلز.
  useEffect(() => {
    if (pieceId) return
    let raw: string | null = null
    try { raw = localStorage.getItem('siyaq.transcribe.handoff') } catch { return }
    if (!raw) return
    type Handoff = { typeId?: string; formatId?: string; objectiveId?: string; channelId?: string; brief?: string; targetSeconds?: number }
    let handoff: Handoff | null = null
    try { handoff = JSON.parse(raw) as Handoff } catch { handoff = null }
    try { localStorage.removeItem('siyaq.transcribe.handoff') } catch { /* private mode */ }
    const brief = String(handoff?.brief || '').trim()
    if (!brief) return
    const type = CONTENT_TYPES.find(t => t.id === handoff?.typeId)
    const format = type?.formats.find(f => f.id === handoff?.formatId)
    const objective = OBJECTIVES.find(o => o.id === handoff?.objectiveId)
    const channel = CHANNELS.find(c => c.id === handoff?.channelId)
    setForm(prev => ({
      ...prev,
      mode: 'brief',
      brief,
      ...(type ? { typeId: type.id } : {}),
      ...(format ? { formatId: format.id } : {}),
      ...(objective ? { objectiveId: objective.id } : {}),
      ...(channel ? { channelId: channel.id } : {}),
      ...(Number(handoff?.targetSeconds) > 0 ? { targetSeconds: Number(handoff?.targetSeconds) } : {}),
    }))
  }, [pieceId])
  const [activeId, setActiveId] = useState<string | null>(pieceId ?? null)
  const [edit, setEdit] = useState<Edit | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  // The keys of the fields that are still empty, so the screen can point at them.
  const [missing, setMissing] = useState<string[]>([])
  // The hour the engine's quota returns, when it is the reason nothing came out.
  const [quotaText, setQuotaText] = useState<string | null>(null)
  // The engine's own message when it failed. No piece is built then, and no
  // substitute text stands in for the engine's answer.
  const [failure, setFailure] = useState<string | null>(null)
  // The five shelves are the evidence behind the one status line. They stay
  // closed unless the person asks for them: a shelf that passed has nothing for
  // the reader to do.
  const [shelfOpen, setShelfOpen] = useState(false)
  // True once the person chose a pattern or a market themselves: an inherited
  // value follows the DNA, a chosen one stays.
  const [profilePicked, setProfilePicked] = useState(false)
  const [marketPicked, setMarketPicked] = useState(false)
  // The execution request: which piece, and the type being chosen.
  const [execFor, setExecFor] = useState<string | null>(null)
  const [execType, setExecType] = useState<ExecutionType>('design')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // One call at a time: a second click while the writer is still working would
  // spend the quota twice and race two pieces into the store.
  const inFlight = useRef(false)
  const [revealed, setRevealed] = useState(99)
  const [frameworkOpen, setFrameworkOpen] = useState(false)
  // الإطار البديل اللي الشخص اختاره بعد التوليد: بيتطبّق بإعادة توليد صريحة،
  // مش بمجرد الاختيار — كل إعادة توليد بتصرف من حصة المحرك.
  const [frameworkOverride, setFrameworkOverride] = useState('')
  const [frameworks, setFrameworks] = useState<PieceFramework[]>([])
  const [frameworksLoading, setFrameworksLoading] = useState(false)
  // 'failed' means the list could not be read at all: the picker disappears and
  // nothing is said. 'ok' with an empty list means this goal has no frameworks.
  const [frameworksState, setFrameworksState] = useState<'idle' | 'ok' | 'failed'>('idle')
  // الأمثلة المرجعية: اختياره بيخص الطلب ده وحده. مسودة مفتوحة = بيتحفظ معاها؛
  // طلب لسه ما اتولّدش = في الشاشة بس لحد التوليد. null = تلقائي.
  const [pendingExampleIds, setPendingExampleIds] = useState<string[] | null>(null)
  // شرايط «ما يُرسل للمحرك» وتعديلات القيم: بتخص الطلب ده، وببتتحفظ مع المسودة.
  const [pendingOmit, setPendingOmit] = useState<string[]>([])
  const [pendingOverrides, setPendingOverrides] = useState<LayerOverrides>({})
  const [preview, setPreview] = useState<PromptPreview | null>(null)
  const [previewBusy, setPreviewBusy] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const [showRequestPanel, setShowRequestPanel] = useState(false)
  // تجربة مؤقتة (A/B) لترتيب أجزاء الرسالة. الافتراضي هو الترتيب الحالي،
  // ولو حد سابها زي ما هي الطلب بيطلع زي النهاردة بالحرف.
  const [examplePicker, setExamplePicker] = useState(false)
  const [exampleQuery, setExampleQuery] = useState('')
  const bodyRef = useRef<HTMLTextAreaElement>(null)

  const piece = activeId ? store.pieceById(activeId) : undefined
  const type = CONTENT_TYPES.find(t => t.id === form.typeId)
  const shelves = piece?.shelves ?? []
  // What failed, in one list: the shelf's own rejected lines plus the run's
  // warnings. Everything else is a pass and stays out of the way.
  const flags = [...new Set([
    ...shelves.flatMap(shelf => shelf.rejected),
    ...(piece?.warnings ?? []),
  ])].filter(Boolean)
  const twoPasses = (shelves.find(shelf => shelf.id === 'review')?.changed.length ?? 0) > 0
  const modelReady = modelSupportsMarket(form.marketId)
  // الإطار اللي الكود هياخده للهدف والنوع الحاليين، قبل التوليد. نفس جدول
  // الوركر، والقايمة اللي رجعت منه هي اللي بتحكم.
  const autoFramework = resolveGoalFramework(workerGoalFor(form.objectiveId), frameworks)
  const autoFrameworkLabel = !workerGoalFor(form.objectiveId)
    ? t('تلقائي · المحرك يختار')
    : autoFramework
      ? tf('تلقائي · {name}', { name: frameworkTitle(autoFramework) })
      : t('تلقائي · مفيش إطار للهدف في نوع المحتوى ده')
  // الإطار ظاهر لأي حد على المنشور: الاسم التقني بيبان، ومصدره مكتوب تحته،
  // والاختيار البديل وإعادة التوليد لسه للمسوّقين بس.
  // «زيادة الثقة» belongs to marketing content only: a support reply or a UI
  // line has no trust framework to write with.
  const goalsForType = OBJECTIVES.filter(o => o.id !== 'trust' || type?.workerType === 'social' || type?.workerType === 'ads')

  useEffect(() => {
    setActiveId(pieceId ?? null)
  }, [pieceId])

  // «ظبّط على البراند»: القطعة المضافة من المكتبة بتيجي في الاستعلام، والاستوديو
  // يفتح على وضع التظبيط بنصها. مرة واحدة بس، عشان ما يمسحش تعديلات الشخص.
  useEffect(() => {
    if (!retouchId || retouchApplied.current) return
    const piece = store.pieceById(retouchId)
    if (!piece) return
    retouchApplied.current = true
    const draftText = (piece.body || piece.title || '').trim()
    const pieceType = CONTENT_TYPES.find(t => t.id === piece.typeId) ?? CONTENT_TYPES[0]
    const pieceChannel = CHANNELS.some(c => c.id === piece.channelId) ? piece.channelId : ''
    // شكل القطعة بيتاخد بس لو موجود على منصتها، وإلا الأشكال المتاحة هي اللي تختار.
    const pieceFormats = formatsOnChannel(pieceType, pieceChannel)
    const pieceFormatId = pieceFormats.some(f => f.id === piece.formatId)
      ? (piece.formatId as string)
      : (pieceFormats.length === 1 ? pieceFormats[0].id : '')
    setForm(current => ({
      ...current,
      mode: 'retouch' as const,
      draft: draftText,
      typeId: pieceType.id,
      formatId: pieceFormatId,
      objectiveId: OBJECTIVES.some(o => o.id === piece.objectiveId) ? piece.objectiveId : current.objectiveId,
      channelId: pieceChannel,
      marketId: store.markets.some(m => m.id === piece.marketId) ? piece.marketId : current.marketId,
      profileId: store.profiles.some(pr => pr.id === piece.profileId) ? piece.profileId : current.profileId,
    }))
  }, [retouchId, store])

  // مسودة مفتوحة: أمثلتها هي المحفوظة معاها. اختيار الطلب اللي لسه ما اتولّدش
  // ما بينفعش يفضل معلّق، وإلا طلب جديد كان هياخد اختيار طلب قديم.
  useEffect(() => {
    if (activeId) setPendingExampleIds(null)
    // طلب جديد بيبدأ من الافتراضي: كل الطبقات شغالة، ومفيش تعديلات.
    if (activeId) { setPendingOmit([]); setPendingOverrides({}); setPreview(null); setPreviewError('') }
  }, [activeId])

  useEffect(() => {
    if (!piece) { setEdit(null); return }
    setEdit({ title: piece.title, body: piece.body, cta: piece.cta })
    setFrameworkOpen(false)
    setFrameworkOverride('')
  }, [piece?.id, piece?.updatedAt])

  // The passage is shown one shelf at a time: the piece enters, stops at each
  // shelf, and comes out as a post. The results are real; only the reveal is paced.
  useEffect(() => {
    if (!piece?.shelves?.length) { setRevealed(99); return }
    setRevealed(0)
    const total = piece.shelves.length
    let n = 0
    const timer = window.setInterval(() => {
      n += 1
      setRevealed(n)
      if (n >= total) window.clearInterval(timer)
    }, 220)
    return () => window.clearInterval(timer)
  }, [piece?.id, piece?.version])

  useEffect(() => {
    if (!goalsForType.some(o => o.id === form.objectiveId)) {
      setForm(current => ({ ...current, objectiveId: 'auto', frameworkId: '' }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.typeId])

  // The picker's list. It is asked for only when the person says they work in
  // marketing; if the call fails for any reason the list stays empty, the
  // picker disappears, and generation carries on with the code's own choice.
  useEffect(() => {
    // القايمة بتتقرأ لأي حد: حقل الإطارات في الفورم والاختيار البديل تحت النتيجة
    // بقوا للكل، فمفيش سبب نمسح اختيار حد منهم.
    let cancelled = false
    setFrameworksLoading(true)
    setFrameworksState('idle')
    // The trust goal has frameworks of its own, written for any content type, so
    // it asks without a contentType: the worker then skips the type filter
    // instead of returning only the frameworks tagged for this one.
    const goal = workerGoalFor(form.objectiveId) ?? null
    apiCall<{ frameworks?: PieceFramework[] }>(
      '/api/frameworks',
      goal === 'trust' ? { goal } : { goal, contentType: type?.workerType ?? 'social' },
      { token: session.token },
    )
      .then(res => {
        if (cancelled) return
        const list = Array.isArray(res.frameworks) ? res.frameworks.filter(f => f && f.id && f.name) : []
        setFrameworks(list)
        setFrameworksState('ok')
        setForm(current => (current.frameworkId && !list.some(f => f.id === current.frameworkId) ? { ...current, frameworkId: '' } : current))
      })
      .catch(() => {
        if (cancelled) return
        setFrameworks([])
        setFrameworksState('failed')
        setForm(current => (current.frameworkId ? { ...current, frameworkId: '' } : current))
      })
      .finally(() => { if (!cancelled) setFrameworksLoading(false) })
    return () => { cancelled = true }
  }, [store.marketingExpert, form.objectiveId, form.typeId, session.token, type?.workerType])

  const grow = () => {
    const el = bodyRef.current
    if (!el) return
    el.style.height = 'auto'
    const chrome = el.offsetHeight - el.clientHeight
    el.style.height = `${el.scrollHeight + chrome}px`
  }

  useEffect(() => {
    grow()
    const frame = requestAnimationFrame(grow)
    document.fonts?.ready.then(grow).catch(() => undefined)
    return () => cancelAnimationFrame(frame)
  }, [edit?.body, piece?.id])

  // التعبئة من جملة واحدة: الكلام بيتحوّل نص في المتصفح، ونداء واحد بيملا
  // أربع خانات. النص اللي اتقال بيفضل ظاهر في الشريط، وما بيمسحش أي حاجة كتبها.
  const [agentText, setAgentText] = useState('')
  const [agentInterim, setAgentInterim] = useState('')
  const [listening, setListening] = useState(false)
  const [agentRetrying, setAgentRetrying] = useState(false)
  const [agentBusy, setAgentBusy] = useState(false)
  const [agentNote, setAgentNote] = useState<{ filled: string[]; question: string } | null>(null)
  const [agentError, setAgentError] = useState('')
  const micStop = useRef<null | (() => void)>(null)
  // «وقفت» بتظهر بس لما الشخص يدوس إيقاف بنفسه — مش لما المتصفح يقفل جلسة
  // بعد سكتة، لأن التسجيل بيعيد فتح جلسة جديدة لوحده.
  const [agentStopped, setAgentStopped] = useState(false)
  const speechOk = speechSupported()

  const stopMic = () => {
    micStop.current?.()
    micStop.current = null
    setListening(false)
    setAgentRetrying(false)
    setAgentInterim('')
    setAgentStopped(true)
  }

  const toggleMic = () => {
    if (listening) { stopMic(); return }
    setAgentError('')
    setAgentStopped(false)
    setListening(true)
    micStop.current = startDictation({
      initialText: agentText,
      onText: (finalText, interimText) => {
        if (finalText) setAgentText(finalText)
        setAgentInterim(interimText)
      },
      onStatus: status => {
        setAgentRetrying(status === 'retrying')
        if (status === 'listening') setListening(true)
      },
      onEnd: reason => {
        setListening(false)
        setAgentRetrying(false)
        setAgentInterim('')
        if (reason === 'user') setAgentStopped(true)
      },
      onError: code => {
        setListening(false)
        setAgentError(code === 'not-allowed' || code === 'service-not-allowed'
          ? 'المتصفح محتاج إذن المايك. اسمح به من إعدادات الموقع وجرّب تاني.'
          : code === 'no-speech'
            ? 'مسِمتش كلام. جرّب تاني واتكلم أوضح.'
            : code === 'unsupported'
              ? 'المايك شغال على كروم وEdge بس. املأ الحقول تحت بنفسك.'
              : 'تعذّر تحويل الكلام لنص. جرّب تاني أو املأ الحقول تحت.')
      },
    })
  }

  useEffect(() => () => { micStop.current?.() }, [])


  const spokenText = [agentText, agentInterim].filter(Boolean).join(' ').trim()

  const fillFromSentence = async () => {
    const sentence = spokenText
    if (!sentence || agentBusy) return
    setAgentBusy(true)
    setAgentError('')
    setAgentNote(null)
    try {
      const result = await fillRequestFromSentence(sentence, session.token ?? undefined)
      const picked = result.fields || { typeId: '', channelId: '', formatId: '', objectiveId: '' }
      // كل معرّف بيتأكد عندنا كمان: نوع موجود، منصة موجودة، شكل مسموح على
      // المنصة دي، وهدف متاح للنوع ده. اللي مش كده بيتشال وما بيتحطش.
      const nextType = CONTENT_TYPES.find(t => t.id === picked.typeId)
      const nextChannel = CHANNELS.find(c => c.id === picked.channelId)
      const allowedFormats = nextType ? formatsOnChannel(nextType, nextChannel?.id ?? '') : []
      const nextFormat = allowedFormats.find(f => f.id === picked.formatId)
      const nextObjective = OBJECTIVES.find(o => o.id === picked.objectiveId
        && (o.id !== 'trust' || nextType?.workerType === 'social' || nextType?.workerType === 'ads'))
      const patch: Partial<typeof form> = {}
      const filled: string[] = []
      if (nextType) { patch.typeId = nextType.id; filled.push('type') }
      if (nextChannel) { patch.channelId = nextChannel.id; filled.push('channel') }
      if (nextFormat) { patch.formatId = nextFormat.id; filled.push('format') }
      if (nextObjective) { patch.objectiveId = nextObjective.id; filled.push('objective') }
      // في وضع البريف بس: جملة العميل بتنزل خانة الفكرة لو فاضية. في وضع
      // التظبيط الخانة دي مسودة العميل، فما بنلمسهاش.
      if (form.mode === 'brief' && !form.brief.trim()) patch.brief = sentence
      if (Object.keys(patch).length) set(patch)
      setAgentNote({ filled, question: result.question || '' })
      if (!filled.length) setAgentError('مقدرتش أطلّع اختيار واضح من الجملة دي. املأ الحقول تحت بنفسك.')
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'تعذّر تعبئة الطلب. جرّب تاني.')
    } finally {
      setAgentBusy(false)
    }
  }

  const set = (patch: Partial<typeof form>) => {
    setForm(current => ({ ...current, ...patch }))
    // The mark is about the value the check saw. Once the person changes the
    // field, the mark goes; the next press checks again.
    setMissing([])
    setError('')
  }

  // Every field the store needs before it can build a piece. The list lives
  // here so an empty field is pointed at, never a button that looks dead.
  const REQUIRED_FIELDS: { key: string; label: string }[] = [
    { key: 'type', label: t('نوع المحتوى') },
    { key: 'channel', label: t('القناة') },
    { key: 'objective', label: t('الهدف') },
    { key: 'market', label: t('السوق') },
    { key: 'profile', label: t('نمط الكتابة') },
    { key: 'brief', label: t('فكرة المحتوى أو الرسالة الأساسية') },
  ]
  // The check reads the same lists the selects render, not the raw ids. A value
  // left over from a list that has since changed is not a choice: the select
  // shows «اختر…» for it, and this says it is empty — the screen and the check
  // can never disagree about whether a field is filled.
  // الأشكال اللي ليها معنى على المنصة المختارة. منصة بلا شكل لهذا النوع (أو مفيش
  // منصة لسه) بترجع كل أشكال النوع — مفيش طريق مسدود.
  const typeFormats = type ? formatsOnChannel(type, form.channelId) : []
  const chosenFormat = typeFormats.length === 1
    ? typeFormats[0]
    : typeFormats.find(f => f.id === form.formatId)
  // «الشكل» مطلوب بس لما النوع له أكتر من شكل. النوع اللي له شكل واحد مفيش
  // اختيار فيه أصلاً، فما بيتحسبش ناقص.
  const requiredFields: { key: string; label: string }[] = typeFormats.length > 1
    ? [...REQUIRED_FIELDS.slice(0, 2), { key: 'format', label: t('الشكل') }, ...REQUIRED_FIELDS.slice(2)]
    : REQUIRED_FIELDS
  const chosenObjective = goalsForType.find(o => o.id === form.objectiveId)
  const chosenChannel = CHANNELS.find(c => c.id === form.channelId)
  const chosenMarket = store.markets.find(m => m.id === form.marketId)
  const chosenProfile = store.profiles.find(p => p.id === form.profileId)

  // —— الأمثلة المرجعية ——
  // السياق من الطلب نفسه: مسودة مفتوحة بتقرا طلبها المحفوظ (نفس اللي إعادة
  // التوليد بتبعته)، والشاشة من غير مسودة بتقرا الفورم.
  const exampleContext = piece
    ? {
        typeId: piece.typeId,
        formatId: piece.formatId,
        marketId: piece.marketId,
        profileId: piece.profileId,
        profiles: store.profiles,
        brief: piece.brief,
        notes: piece.notes ?? '',
      }
    : {
        typeId: type?.id,
        formatId: chosenFormat?.id,
        marketId: form.marketId,
        profileId: form.profileId,
        profiles: store.profiles,
        brief: form.brief,
        notes: form.notes,
      }
  const chosenExampleIds = piece ? (piece.exampleIds ?? null) : pendingExampleIds
  const autoExamplePicks = explainApprovedExamples(store.pieces, exampleContext).filter(pick => pick.selected)
  const manualExamplePicks = chosenExampleIds ? manualExamples(store.pieces, chosenExampleIds, store.profiles) : []
  const shownExamples = chosenExampleIds ? manualExamplePicks : autoExamplePicks
  // لهجة الطلب نفسه: لهجة النمط المختار. أمثلة بلهجة تانية بتظهر معلّمة، لأن
  // المحرك بيقلّد أسلوبها — مثال مصري على طلب سعودي بيطلع نص مصري.
  const requestVoice = (() => {
    const profile = store.profiles.find(p => p.id === exampleContext.profileId)
    const dialect = profile ? speechOf(profile).dialect : ''
    return ENGINE_DIALECTS.includes(dialect) && dialect !== 'general' ? dialect : ''
  })()
  const voiceOf = (item: { profileId?: string }) => {
    const profile = store.profiles.find(p => p.id === item.profileId)
    const dialect = profile ? speechOf(profile).dialect : ''
    return ENGINE_DIALECTS.includes(dialect) && dialect !== 'general' ? dialect : ''
  }
  // لغة الطلب من نمط الكتابة: مساحة من غير نمط = عربي (الافتراضي في التطبيق).
  // الأمثلة اللي نصها مش عربي بتتعلم وتتقفل لما الطلب عربي، لأن المحرك بيقلدها.
  const requestIsArabic = (() => {
    const profile = store.profiles.find(p => p.id === exampleContext.profileId)
    return (profile ? speechOf(profile).language : 'ar') !== 'en'
  })()
  const exampleChars = shownExamples.reduce((sum, pick) => sum + pick.chars, 0)
  // منشور معتمد بس، والأحدث الأول في القايمة.
  const approvedForExamples = store.pieces
    .filter(item => isApproved(item.status) && exampleText(item))
    .sort((a, b) => Date.parse(b.approvedAt ?? b.updatedAt) - Date.parse(a.approvedAt ?? a.updatedAt))
  // الاختيار بيتقفل على منشور خلص (معتمد أو منشور): إعادة التوليد مش متاحة له أصلاً.
  const examplesLocked = !!piece && !isEditable(piece.status)
  const exampleDropped = chosenExampleIds ? chosenExampleIds.length - manualExamplePicks.length : 0
  const setExamples = (ids: string[] | null) => {
    if (piece) {
      if (isEditable(piece.status)) store.setPieceExamples(piece.id, ids)
      return
    }
    setPendingExampleIds(ids)
  }
  const removeExample = (id?: string) => {
    const ids = shownExamples
      .map(pick => pick.id)
      .filter((value): value is string => !!value && value !== id)
    setExamples(ids)
  }
  const addExample = (id: string) => {
    if (shownExamples.some(pick => pick.id === id)) return
    setExamples([...shownExamples.map(pick => pick.id).filter((value): value is string => !!value), id])
  }

  const currentOmit = piece ? (piece.omit ?? []) : pendingOmit
  const currentOverrides = piece ? (piece.overrides ?? {}) : pendingOverrides
  const layerValues = (() => {
    const built = applyOverrides(buildLayers({
      fields: store.fields,
      brandName: store.brandName,
      market: chosenMarket,
      profile: chosenProfile,
      channelLabel: chosenChannel?.label,
      shape: type?.shape,
    }), currentOverrides)
    return {
      examples: (shownExamples || []).map(pick => pick.title).filter(Boolean).join(' · '),
      identity: [built.core.name, built.core.sector, built.core.about].filter(Boolean).join(' · '),
      tone: [built.voice.tone, built.voice.messages].filter(Boolean).join(' · '),
      dialect: [built.market.marketName, built.market.dialect, built.market.formality].filter(Boolean).join(' · '),
      audience: [built.audience.audienceName, built.audience.summary].filter(Boolean).join(' · '),
      restrictions: [built.restrictions.banned, built.restrictions.avoid, built.restrictions.rules].filter(Boolean).join(' · '),
      framework: form.frameworkId || '',
    } as Record<string, string>
  })()
  const toggleOmit = (key: string, on: boolean) => {
    const next = on ? currentOmit.filter(item => item !== key) : [...currentOmit.filter(item => item !== key), key]
    if (piece) { if (isEditable(piece.status)) store.setPieceOmit(piece.id, next) } else setPendingOmit(next)
    setPreview(null)
  }
  const setOverride = (key: string, value: string | null) => {
    if (piece) { if (isEditable(piece.status)) store.setPieceOverride(piece.id, key, value) } else {
      setPendingOverrides((current: LayerOverrides) => {
        const next: LayerOverrides = { ...current }
        const field = key as keyof LayerOverrides
        if (value === null) delete next[field]
        else next[field] = value
        return next
      })
    }
    setPreview(null)
  }
  const runPreview = async () => {
    setPreviewBusy(true); setPreviewError('')
    try {
      const result = await store.previewPrompt({ ...form, formatId: chosenFormat?.id ?? '', exampleIds: pendingExampleIds ?? undefined, omit: currentOmit, overrides: currentOverrides, mode: form.mode, draft: form.draft })
      if (result.preview) setPreview(result.preview)
      else setPreviewError((result.warnings || []).join(' '))
    } catch (err) {
      setPreviewError((err as { message?: string }).message || 'تعذّر تجهيز المعاينة. جرّب تاني.')
    } finally {
      setPreviewBusy(false)
    }
  }

  const gapsNow = () => {
    const empty: Record<string, boolean> = {
      type: !type,
      format: !chosenFormat,
      objective: !chosenObjective,
      channel: !chosenChannel,
      market: !chosenMarket,
      profile: !chosenProfile,
      brief: form.mode === 'retouch' ? form.draft.trim().length < 20 : !form.brief.trim(),
    }
    return requiredFields.filter(field => empty[field.key]).map(field => field.key)
  }
  // A pattern that was deleted must not stay chosen: the studio falls back to the
  // pattern inherited from the identity, or to «اختر…», instead of pointing at
  // something that no longer exists.
  useEffect(() => {
    if (!form.profileId) return
    if (store.profiles.some(p => p.id === form.profileId)) return
    setForm(current => ({ ...current, profileId: inheritedProfile?.id ?? '' }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.profiles.length])

  // A market and a pattern that disagree produce text in the wrong dialect. When
  // the market moves and the pattern was inherited, the pattern follows it.
  useEffect(() => {
    if (profilePicked) return
    const market = store.markets.find(m => m.id === form.marketId)
    if (!market) return
    const match = store.profiles.find(p => speechOf(p).dialect === marketDialectCode(market))
    if (match && match.id !== form.profileId) setForm(current => ({ ...current, profileId: match.id }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.marketId])

  // سوق المساحة اتغيّر وهو في الاستوديو (أو اتظبط من تاب تاني): الحقل بيتبعه
  // طول ما المستخدم ما اختارش سوق بنفسه. الاختيار اليدوي بيقفل التتبّع ده.
  useEffect(() => {
    if (marketPicked || !store.workspaceMarketId) return
    if (form.marketId === store.workspaceMarketId) return
    setForm(current => ({ ...current, marketId: store.workspaceMarketId }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.workspaceMarketId])

  // مفيش لهجة مختارة = مفيش توليد. المحرك ما بيكتبش سعودي بالنيابة عن حد.
  const selectedProfile = store.profiles.find(p => p.id === form.profileId) ?? null
  const spokenSelected = selectedProfile ? speechOf(selectedProfile) : null
  const needsDialect = !!spokenSelected && spokenSelected.language === 'ar'
    && !['sa', 'eg', 'ae', 'jo', 'general'].includes(spokenSelected.dialect)
    && !(spokenSelected.dialect === 'other' && (spokenSelected.dialectOther ?? '').trim())

  const gaps = gapsNow()
  const gapLabels = requiredFields.filter(field => gaps.includes(field.key)).map(field => field.label)
  const fieldClass = (key: string, extra = '') =>
    `field${extra ? ` ${extra}` : ''}${missing.includes(key) ? ' is-missing' : ''}`

  const generate = async () => {
    if (inFlight.current) return
    if (needsDialect) {
      setError('اختار لهجة الكتابة الأول من «أنماط الكتابة» — من غير لهجة مفيش توليد.')
      return
    }
    if (gaps.length) {
      setMissing(gaps)
      setError(!store.profiles.length && gaps.includes('profile')
        ? 'مفيش نمط كتابة في المساحة. اعمل نمط واعتمده من «أنماط الكتابة» الأول، وبعدين ولّد.'
        : tf('لسه ناقص: {list}.', { list: gapLabels.join(t('، ')) }))
      const first = document.querySelector(`[data-missing="${gaps[0]}"]`)
      if (first) {
        first.scrollIntoView({ behavior: 'smooth', block: 'center' })
        const input = first.querySelector('input,select,textarea') as HTMLElement | null
        if (input) window.setTimeout(() => input.focus({ preventScroll: true }), 350)
      }
      return
    }
    setMissing([])
    setError('')
    inFlight.current = true
    setBusy(true)
    try {
      const result = await store.createPiece({ ...form, formatId: chosenFormat?.id ?? '', exampleIds: pendingExampleIds ?? undefined, omit: currentOmit, overrides: currentOverrides, mode: form.mode, draft: form.draft })
      // المحرك فشل أو حصته خلصت: النص البديل بيتعرض، والرسالة بتقوله جنبه.
      // القفلة قبل كده كانت بترمي نص كامل المستخدم مستني يوصله.
      setQuotaText(result.quota ? lastQuotaSentenceText() : null)
      setFailure(result.failure ?? null)
      // السبب بيتعرض حتى لو مفيش منشور: قبل كده التحذير كان بيتبلّع لما التوليد
      // يقف قبل المحرك، فالزر كان بيبان ميت من غير كلمة. وحد الباقة ليه سطره
      // عند الزر، فما بيتكررش تحت.
      setWarnings(result.capped ? [] : (result.warnings ?? []))
      if (result.piece) {
        setActiveId(result.piece.id)
        navigate(`/content-studio/${result.piece.id}`, { replace: true })
      }
    } catch (err) {
      // A failed request used to disappear here: the button looked dead.
      setError('حصل خطأ أثناء التوليد: ' + (err instanceof Error ? err.message : String(err)))
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  const regenerate = async (frameworkId?: string) => {
    if (!piece || inFlight.current) return
    inFlight.current = true
    setBusy(true)
    try {
      const result = await store.regeneratePiece(piece.id, frameworkId ?? null)
      setQuotaText(result.quota ? lastQuotaSentenceText() : null)
      setFailure(result.failure ?? null)
      setWarnings(result.warnings ?? [])
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  // من فين جه الإطار: هدف اختاره الشخص، اختياره هو، نوع المحتوى، ولا اختيار
  // تلقائي لما الهدف «عام». الجملة دي بتظهر جوه تفاصيل الإطار بس.
  const frameworkSourceLabel = (source?: string | null) => {
    if (source === 'goal') return 'اتختار من الهدف اللي اخترته.'
    if (source === 'explicit') return 'الإطار اللي اخترته بنفسك.'
    if (source === 'type') return 'الهدف مالوش إطار في نوع المحتوى ده، فاتاخد إطار النوع.'
    if (source === 'auto') return 'الهدف «عام»، فالإطار اتاختار تلقائيًا.'
    return ''
  }

  const dirty = !!piece && !!edit && (edit.title !== piece.title || edit.body !== piece.body || edit.cta !== piece.cta)
  // سكريبت ريل وصل من التفريغ: بيتعرض ويتعدّل من الجدول نفسه — عمودين بس.
  // «الكلام» بيفضل مقروء، عشان ده اللي بيتقال في الفيديو مش نص بنكتبه هنا.
  const transcriptReel = !!piece && piece.formatId === 'reel' && piece.origin === 'transcript'
  const cellsEditable = !!piece && transcriptReel && isEditable(piece.status) && canEditText(caps) && !!edit
  const scriptText = transcriptReel && edit ? edit.body : (piece?.body ?? '')
  // الحقول اللي مش هتتبعت للمحرك: المسودة مش قرار معتمد بعد.
  // طلبات التنفيذ: الباقة بتحدد المتاح، والحد بيتحسب من المنشورات نفسها.
  // طلب التعديل مش جزء من طلبات التنفيذ اللي الباقة بتحدها: ليه زراره على القطعة.
  const EXECUTION_OFFERED = EXECUTION_TYPES.filter(type => type.id !== 'edit')
  const execAllowances = EXECUTION_OFFERED.map(type => store.executionLeft(type.id))
  const execIncluded = execAllowances.some(allowance => allowance.limit !== null)
  const execOpen = execAllowances.some(allowance => allowance.canRequest)
  const firstOpenKind = (EXECUTION_OFFERED.find(type => store.executionLeft(type.id).canRequest)?.id ?? 'design')
  const execExhaustedNote = 'خلص حد طلبات التنفيذ هذا الشهر. بيتجدد مع الشهر الجديد.'
  const chosenLeft = store.executionLeft(execType)
  // حد الباقة: السبب بيتقال عند الزر نفسه، مش جوه نتيجة مش موجودة.
  const usage = store.usage
  const capNote = usage.reached && usage.limit !== null
    ? `حد المنشورات الشهري وقف التوليد: ${arabicDigits(usage.used)} منشور هذا الشهر. التوليد يرجع مع الشهر الجديد.`
    : ''
  // الحقول اللي بتتبعت أطول من سقفها: الشاشة بتقولها قبل الإرسال، بدل ما القص يحصل في السر.
  const trimmedFields = tooLongFields(store.fields)

  return <div className="content-page">
    <div className="welcome-row">
      <div>
        <div className="eyebrow">{t('إنشاء محتوى')}</div>
        <h1>{t('إنشاء محتوى جديد')}</h1>
        <p>{tf('حدد الفكرة والقناة، وسيتولى «{name}» صياغتها وفق هوية علامتك.', { name: PRODUCT.name })}</p>
      </div>
    </div>

    <div className="studio-grid">
      <section className="panel">
        <SectionTitle title={t('الطلب')} subtitle={t('كل حقل هنا يغيّر النص الناتج فعليًا.')} />
        {trimmedFields.length > 0 && <div className="form-alert trim-alert" role="status">
          <strong><TriangleAlert size={14} /> {trimmedFields.length === 1
            ? 'حقل واحد في الهوية أطول من اللي بيتبعت'
            : `${arabicDigits(trimmedFields.length)} حقول في الهوية أطول من اللي بيتبعت`}</strong>
          <span>{trimmedFields.map(field => `«${field.label}» ${arabicDigits(field.length)} حرفًا من ${arabicDigits(field.limit)}`).join(' · ')}</span>
          <span>{t('اللي بيتبعت من القيمة هو الجمل الكاملة اللي تدخل في الحد، والباقي ما بيوصلش للمحرك. عشان تتبعت كاملة، اختصر القيمة من')}<Link className="link-button" to="/brand-intelligence">{t('هوية علامتك التجارية')}</Link>{t('أو اعتمد صيغة أقصر منها.')}</span>
        </div>}
        {missing.length > 0 && <div className="form-alert" role="alert">
          <strong><TriangleAlert size={14} />{t('كمّل الحقول دي الأول')}</strong>
          <span>{requiredFields.filter(field => missing.includes(field.key)).map(field => field.label).join(' · ')}</span>
        </div>}
        <div className="agent-strip">
          {speechOk && <button type="button" className={`agent-mic${listening ? ' is-on' : ''}`} onClick={toggleMic} aria-label={listening ? 'أوقف الكلام' : 'ابدأ الكلام'}>
            {listening ? <Square size={15} /> : <Mic size={17} />}
          </button>}
          <div className="agent-body">
            <p className="agent-label">{spokenText ? tr('اللي اتقال') : tr('احكي طلبك مرة واحدة')}</p>
            <p className={`agent-said${spokenText ? '' : ' is-empty'}`}>
              {agentText.trim() || (agentInterim ? '' : (speechOk ? t('احكي طلبك، أو املأ الحقول بنفسك تحت.') : t('املأ الحقول بنفسك تحت. المايك شغال على كروم وEdge بس.')))}
              {agentInterim && <span className="agent-interim">{agentInterim}</span>}
            </p>
            {listening && !agentRetrying && <p className="agent-live">{t('بيسمع… اتكلم عادي، والسكتة مش بتوقف التسجيل. دوس الزرار تاني لما تخلص.')}</p>}
            {listening && agentRetrying && <p className="agent-live">{t('بيحاول يكمل… استنى لحظة وكمّل كلامك.')}</p>}
            {!listening && agentStopped && <p className="agent-stopped">{t('وقفت. اللي اتقال محفوظ زي ما هو، وتقدر تكمل بالمايك تاني.')}</p>}
          </div>
          <div className="agent-acts">
            <button type="button" className="button button-primary button-small" disabled={!spokenText || agentBusy} onClick={() => { void fillFromSentence() }}> {agentBusy ? tr('بعبّي…') : tr('املا الطلب')}
            </button>
          </div>
        </div>
        {agentNote && agentNote.filled.length > 0 && <div className="agent-filled" role="status">
          <CheckCircle2 size={14} />
          <span>
            عمّرت: {agentNote.filled.map(key => FILLED_LABELS[key] ?? key).join('، ')}.
            {agentNote.question ? <> <span className="agent-ask">{agentNote.question}</span></> : null}
            {' '}راجع الاختيارات قبل التوليد، وتقدر تغيّرها زي أي حقل.
          </span>
        </div>}
        {agentError && <p className="inline-warn" role="status">{agentError}</p>}
        <div className="form-grid">
          <label className="field"><span>{t('العلامة التجارية')}</span>
            <select value={store.brandName} disabled><option>{tr(store.brandName)}</option></select>
          </label>
          <label className={fieldClass('type')} data-missing="type"><span>{t('نوع المحتوى')} <i className="req">*</i></span>
            <select value={form.typeId} onChange={e => {
              const next = CONTENT_TYPES.find(t => t.id === e.target.value)
              // الشكل بيتبع النوع والمنصة: شكل واحد متاح بيتاخد، وأكتر من شكل بيرجع فاضي.
              const nextFormats = next ? formatsOnChannel(next, form.channelId) : []
              set({ typeId: e.target.value, formatId: nextFormats.length === 1 ? nextFormats[0].id : '' })
            }}>
              {CONTENT_TYPES.map(ct => <option key={ct.id} value={ct.id}>{tr(ct.label)}</option>)}
            </select>
          </label>
          <label className={fieldClass('channel')} data-missing="channel"><span>{t('القناة')} <i className="req">*</i></span>
            <select value={form.channelId} onChange={e => {
              // المنصة بتحدد الأشكال: شكل مش موجود عليها بيتشال، وشكل واحد متاح بيتاخد.
              const nextFormats = type ? formatsOnChannel(type, e.target.value) : []
              const keep = nextFormats.some(f => f.id === form.formatId)
                ? form.formatId
                : (nextFormats.length === 1 ? nextFormats[0].id : '')
              set({ channelId: e.target.value, formatId: keep })
            }}>
              {!chosenChannel && <option value="">{t('اختر…')}</option>}
              {CHANNELS.map(c => <option key={c.id} value={c.id}>{tr(c.label)}</option>)}
            </select>
          </label>
          {typeFormats.length > 0 && <label className={fieldClass('format')} data-missing="format"><span>{t('الشكل')} {typeFormats.length > 1 && <i className="req">*</i>}</span>
            <select value={chosenFormat?.id ?? ''} onChange={e => set({ formatId: e.target.value })}>
              {typeFormats.length > 1 && !chosenFormat && <option value="">{t('اختر…')}</option>}
              {typeFormats.map(f => <option key={f.id} value={f.id}>{tr(f.label)}</option>)}
            </select>
            {typeFormats.length > 1 && <small className="field-note">{typeFormats.length === (type?.formats.length ?? 0)
              ? tr(type?.formatHint ?? '')
              : typeFormats.map(f => `${tr(f.label)}: ${tr(f.shape ?? '')}`).join(t('، '))}</small>}
          </label>}
          <label className={fieldClass('objective')} data-missing="objective"><span>{t('الهدف')} <i className="req">*</i></span>
            <select value={form.objectiveId} onChange={e => set({ objectiveId: e.target.value })}>
              {goalsForType.map(o => <option key={o.id} value={o.id}>{tr(o.label)}</option>)}
            </select>
          </label>
          {(frameworksState === 'ok' || frameworksLoading) && <div className="field full-field"><span>{t('إطارات تسويقية')}</span>
            {frameworks.length > 0
              ? <select value={form.frameworkId} onChange={e => set({ frameworkId: e.target.value })} disabled={frameworksLoading}>
                  <option value="">{autoFrameworkLabel}</option>
                  {frameworks.map(f => <option key={f.id} value={f.id}>{frameworkTitle(f)}</option>)}
                </select>
              : <p className="field-note framework-empty">{frameworksLoading ? t('بيقرأ الإطارات…') : autoFrameworkLabel}</p>}
            <small className="field-note">{form.frameworkId
              ? t('هيتكتب بالإطار اللي اخترته.')
              : t('ده الإطار التسويقي اللي المحرك هيستخدمه قبل التوليد. تقدر تغيّره من القايمة.')}</small>
          </div>}
          <label className={fieldClass('market')} data-missing="market"><span>{t('السوق')} <i className="req">*</i></span>
            <select value={form.marketId} onChange={e => { setMarketPicked(true); set({ marketId: e.target.value }) }}>
              {!chosenMarket && <option value="">{t('اختر…')}</option>}
              {store.markets.map(m => <option key={m.id} value={m.id}>{tr(m.name)} · {tr(dialectName(marketDialectCode(m)))}</option>)}
            </select>
          </label>
          {chosenMarket && chosenProfile && marketDialectCode(chosenMarket) !== speechOf(chosenProfile).dialect && <div className="field full-field">
            <p className="inline-warn" role="status">{tf('السوق «{m}» لهجته {d}، والنمط المختار {p}. النص هيتكتب بلهجة النمط، ومصطلحات السوق هتتبعت كمرجع — لو مش ده المقصود، اختار نمطًا يطابق السوق أو غيّر السوق.', { m: chosenMarket.name, d: dialectName(marketDialectCode(chosenMarket)), p: profileTitle(chosenProfile) })}</p>
            <div className="form-actions">
              {store.profiles.filter(p => speechOf(p).dialect === marketDialectCode(chosenMarket)).length > 0
                ? <button type="button" className="button button-outline button-small" onClick={() => { const match = store.profiles.find(p => speechOf(p).dialect === marketDialectCode(chosenMarket)); if (match) set({ profileId: match.id }) }}>{t('اختيار نمط يطابق السوق')}</button>
                : <span className="muted-note">{t('مفيش نمط باللهجة دي — أنشئ نمطًا من «أنماط الكتابة».')}</span>}
            </div>
          </div>}
          <label className={fieldClass('profile', 'full-field')} data-missing="profile"><span>{t('نمط الكتابة')}</span>
            <select value={form.profileId} onChange={e => { setProfilePicked(true); set({ profileId: e.target.value }) }}>
              {!inheritedProfile && <option value="">{t('اختر نمط الكتابة…')}</option>}
              {store.profiles.map(p => <option key={p.id} value={p.id}>{tr(profileTitle(p))}</option>)}
            </select>
            {inheritedProfile
              ? <small className="field-note">{profilePicked
                  ? <>{t('مختار يدويًا لهذه الجلسة.')}<button type="button" className="link-button" onClick={() => { setProfilePicked(false); set({ profileId: inheritedProfile.id }) }}>{t('رجوع لنمط العلامة')}</button></>
                  : t('ده نمط العلامة الافتراضي — غيّره من القائمة وقت ما تحتاج.')}</small>
              : <small className="field-note">{t('دي كل أنماط العلامة، وكلها متاحة.')}<Link className="link-button" to="/writing-profiles">{t('أضف نمطًا')}</Link>{t('لو محتاج.')}</small>}
          </label>
          <div className="field full-field request-mode">
            <span>{t('إيه اللي عندك؟')}</span>
            <div className="seg-pair" role="group" aria-label={t('وضع الطلب')}>
              <button type="button" className={`seg-option${form.mode === 'brief' ? ' is-active' : ''}`} onClick={() => set({ mode: 'brief' })}>{t('اكتب من بريف')}</button>
              <button type="button" className={`seg-option${form.mode === 'retouch' ? ' is-active' : ''}`} onClick={() => set({ mode: 'retouch' })}>{t('ظبّط نص جاهز')}</button>
            </div>
            <small className="field-note">{form.mode === 'retouch'
              ? t('عندك نص مكتوب وجاهز؟ الصقه، والمحرك يعيد صياغته بصوت العلامة ولهجة سوقها وجمهورها — بنفس المعنى والأرقام والطول.')
              : t('بتكتب من الأول: قول الفكرة، والمحرك يكتب النص كامل.')}</small>
          </div>
          {form.mode === 'retouch'
            ? <label className={fieldClass('brief', 'full-field')} data-missing="brief"><span>{t('النص الجاهز')} <i className="req">*</i></span>
                <textarea rows={8} maxLength={6000} value={form.draft} onChange={e => set({ draft: e.target.value })} placeholder={t('الصق النص اللي عندك هنا — مقال، بوست، رسالة، أي حاجة.')} />
                <small className="field-note">
                  {tr('المعنى والحقائق والأرقام تفضل زي ما هي، والطول يفضل قريب من الأصل.')} {num(form.draft.trim().length)} {tr('من')} {num(6000)} {tr('حرفًا.')}
                  {form.draft.trim().length > 0 && form.draft.trim().length < 20 ? ` ${tr('النص قصير جدًا — محتاج ٢٠ حرفًا على الأقل.')}` : ''}
                </small>
              </label>
            : <label className={fieldClass('brief', 'full-field')} data-missing="brief"><span>{t('فكرة المحتوى أو الرسالة الأساسية')} <i className="req">*</i></span>
                <textarea rows={4} value={form.brief} onChange={e => set({ brief: e.target.value })} placeholder={t('عن أي شيء المنشور؟ اكتب الفكرة أو المناسبة.')} />
                <small className="field-note">
                  {modelReady
                    ? t('اكتب الفكرة كما تشرحها لزميل — يخرج النص جاهزًا للمراجعة.')
                    : t('هذا السوق يُصاغ بقواعد المنصة حاليًا، ويُذكر ذلك على المنشور.')}
                </small>
              </label>}
          <label className="field full-field other-notes">
            <span>{t('تعليمات أخرى')} <small className="field-optional">{t('اختياري')}</small></span>
            <textarea rows={2} maxLength={NOTES_MAX_CHARS} value={form.notes}
              onChange={e => set({ notes: e.target.value })}
              placeholder={t('أي تفاصيل تحب المحرك يلتزم بها في النص ده؟')} />
            <small className="field-note">{tr('بتتبعت كطلب منك، وفي حدود قواعد هويتك وقيودها.')} {num(form.notes.trim().length)} {tr('من')} {num(NOTES_MAX_CHARS)} {tr('حرفًا.')}</small>
          </label>
        </div>
        {modelReady && <div className="examples-block">
          <div className="examples-head">
            <div>
              <h3><ListChecks size={14} />{t('الأمثلة المرجعية')}</h3>
              <p>{t('منشورات معتمدة من علامتك تُرسَل إلى المحرك ليقلّد أسلوبها. ليست محتوى للنشر، ولا يُنشر نصها.')}</p>
            </div>
            {chosenExampleIds
              ? <button type="button" className="link-button" onClick={() => setExamples(null)} disabled={examplesLocked}>{t('رجوع للاختيار التلقائي')}</button>
              : <span className="examples-mode">{t('تلقائي')}</span>}
          </div>

          <p className="examples-mode-line">{chosenExampleIds
            ? (piece
                ? t('اختيارك محفوظ مع هذه المسودة، وهو ما يُرسَل عند إعادة التوليد.')
                : t('اختيارك محفوظ مع هذا الطلب وحده. الطلب الجديد يبدأ من الاختيار التلقائي.'))
            : t('الأقرب إلى هذا الطلب: السوق واللهجة أولًا، ثم النوع والشكل وكلمات الطلب.')}</p>

          {shownExamples.length === 0
            ? <p className="examples-empty">{approvedForExamples.length === 0
                ? t('لا توجد منشورات معتمدة بعد. الأمثلة تُؤخذ من المكتبة بعد الاعتماد، ويُرسَل الطلب بلا أمثلة حتى ذلك الحين.')
                : approvedForExamples.length < EXAMPLES_MIN
                  ? t('مفيش مثال معتمد بيتبعت مع الطلب دلوقتي.')
                  : chosenExampleIds
                    ? t('لا يوجد مثال مختار الآن، ويُرسَل الطلب بلا أمثلة أسلوب.')
                    : tr('لا يوجد مثال مطابق الآن، ويُرسَل الطلب بلا أمثلة أسلوب.')}</p>
            : <ul className="example-list">
              {shownExamples.map((pick, index) => <li key={pick.id ?? `example-${index}`} className="example-card">
                <div className="example-card-top">
                  <span className="example-index">{arabicDigits(index + 1)}</span>
                  <strong>{pick.title || t('من غير عنوان')}</strong>
                  <span className="example-chars">{num(pick.chars)} {tr('حرفًا')}</span>
                  <button type="button" className="icon-button" aria-label={`إزالة المثال: ${pick.title || arabicDigits(index + 1)}`}
                    title={examplesLocked ? 'منشور منتهٍ: أمثلته محفوظة معه' : 'إزالة من الأمثلة'}
                    disabled={examplesLocked} onClick={() => removeExample(pick.id)}><X size={14} /></button>
                </div>
                <p className="example-card-body">{pick.text}</p>
                <div className="example-card-foot">
                  <span className="example-meta">{tr(store.markets.find(m => m.id === pick.market)?.name ?? (pick.market || 'من غير سوق'))}{pick.voice ? ` · ${tr(dialectName(pick.voice))}` : ''}</span>
                  {requestVoice && pick.voice && pick.voice !== requestVoice && <span className="example-flag">{t('لهجة مختلفة عن الطلب')}</span>}
                  {!chosenExampleIds && <span className="example-why">{pick.reasons.map(r => tr(r)).join(' · ')}</span>}
                </div>
              </li>)}
            </ul>}

          {exampleDropped > 0 && <p className="examples-warn">{tf('{n} من اختيارك لم يعد معتمدًا، فخرج من الأمثلة.', { n: num(exampleDropped) })}</p>}

          <div className="examples-foot">
            <span className="examples-count">
              {num(shownExamples.length)} {tr('من')} {num(EXAMPLES_MAX)} {tr('أمثلة')} · {num(exampleChars)} {tr('من')} {num(EXAMPLES_CHARS)} {tr('حرفًا')}
            </span>
            <button type="button" className="button button-outline button-small"
              disabled={examplesLocked || shownExamples.length >= EXAMPLES_MAX}
              title={shownExamples.length >= EXAMPLES_MAX ? 'الحد خمسة أمثلة — أزل واحدًا قبل الإضافة' : undefined}
              onClick={() => { setExampleQuery(''); setExamplePicker(true) }}>
              <Plus size={14} />{t('أضف مثالًا')}</button>
          </div>
          {shownExamples.length === 1 && <p className="examples-hint">{t('مثال واحد معتمد بيتبعت كمرجع للأسلوب، والمحرك بيتقاله إنه مثال واحد مش قالب.')}</p>}
          {shownExamples.length >= EXAMPLES_MAX && <p className="examples-hint">{t('الحد خمسة أمثلة: أزل مثالًا قبل إضافة غيره.')}</p>}
        </div>}

        {modelReady && <div className="request-disclosure">
          <button type="button" className="request-disclosure-toggle" onClick={() => setShowRequestPanel(v => !v)}>
            <Eye size={14} />{t('شوف اللي هيتبعت للمحرك')}</button>
          {showRequestPanel && <RequestPanel
          values={layerValues}
          omit={currentOmit}
          onToggle={toggleOmit}
          overrides={currentOverrides}
          onOverride={setOverride}
          onPreview={() => { void runPreview() }}
          preview={preview}
          busy={previewBusy}
          error={previewError}
          locked={examplesLocked}
          />}
        </div>}

        <p className="gen-disclosure">
          <Info size={13} />
          <span>{t('يُرسل الطلب وبيانات علامتك إلى خدمة الذكاء الاصطناعي لكتابة النص، ويُحفظ الناتج في مسوداتك.')}</span>
        </p>
        <div className="form-actions">
          <span className="muted-note">{gapLabels.length ? tf('ناقص: {list}', { list: gapLabels.join(t('، ')) }) : type?.shape}</span>
          <button className="button button-primary" disabled={busy || needsDialect} onClick={generate} title={needsDialect ? 'اختار لهجة الكتابة الأول' : undefined}>
            <PenLine size={16} /> {busy ? t('جارٍ التوليد…') : t('توليد المنشور')}
          </button>
        </div>
        {capNote && <div className="inline-warn cap-note" role="status">
          <strong><Clock size={13} />{t('حد المنشورات الشهري:')}</strong>
          <span>{capNote}</span>
        </div>}
        {needsDialect && <div className="inline-warn" role="alert">{t('اختار لهجة الكتابة الأول:')}<Link to="/brand-intelligence">{t('من «أنماط الكتابة»')}</Link>{t('— سعودي، إماراتي، مصري، أردني، أو «عامة» للفصحى المبسّطة. «الخليجية» مش لهجة واحدة، فاختار الدولة. ومفيش توليد قبل ما تختار.')}</div>}
        {busy && <p className="muted-note" role="status">{t('جارٍ كتابة النص… قد يستغرق حتى دقيقتين، والزر معطّل حتى يصل الرد.')}</p>}
        {error && <div className="inline-warn">{error}</div>}
        {!piece && warnings.length > 0 && <ul className="warn-list">
          {warnings.map(w => <li key={w}><TriangleAlert size={12} /> {w}</li>)}
        </ul>}
        <p className="muted-note studio-note">
          {tf('المصدر: نسخة الهوية الحالية ({v})، ونمط الكتابة، ومعجم السوق. الاعتماد قرارك.', { v: tr(store.versionName(store.activeVersion?.id)) })}
        </p>
      </section>

      <section className={`panel piece-panel${piece ? ' has-piece' : ''}`}>
        {/* A failed run says so whether or not a piece is open: on the piece
            page the button is «إعادة التوليد», and a failure that only renders
            when no piece exists made that button look dead. */}
        {failure && <div className="quota-block engine-fail" role="alert">
          <TriangleAlert size={22} />
          <strong>{t('المحرك ما رجّعش نص')}</strong>
          <span>{failure}</span>
          <small>{piece
            ? t('النص اللي ظاهر اتبنى بقواعد التطبيق من مواد علامتك، مش من المحرك — راجعه قبل الاعتماد. اللي كتبته في الطلب زي ما هو، و«حاول تاني» بيبعت نفس الطلب من جديد.')
            : 'ما اتولدش نص، والمنشور اللي كان مفتوح زي ما هو. اللي كتبته في الطلب زي ما هو، و«حاول تاني» بيبعت نفس الطلب من جديد.'}</small>
          {!piece && <button type="button" className="button button-outline button-small" onClick={generate} disabled={busy}>
            <RefreshCw size={14} /> {busy ? 'جارٍ التوليد…' : 'حاول تاني'}
          </button>}
        </div>}
        {quotaText && <div className="quota-block" role="alert">
          <Clock size={22} />
          <strong>{quotaText}</strong>
          <small>{piece
            ? t('النص اللي ظاهر اتبنى بقواعد التطبيق من مواد علامتك، مش من المحرك — راجعه قبل الاعتماد. اللي كتبته في الطلب زي ما هو، وأول ما الحصة ترجع «حاول تاني» هيجيب نص المحرك.')
            : 'مفيش نص جديد اتحفظ. اللي كتبته في الطلب زي ما هو، وأول ما الحصة ترجع «حاول تاني» هيبعت نفس الطلب.'}</small>
          {!piece && <button type="button" className="button button-outline button-small" onClick={generate} disabled={busy}>
            <RefreshCw size={14} /> {busy ? 'جارٍ التوليد…' : 'حاول تاني'}
          </button>}
        </div>}
        {!piece ? <div className="empty-piece">
          <FileText size={22} />
          <strong>{pieceId ? t('المنشور غير موجود') : t('لا منشور بعد')}</strong>
          <span>{pieceId ? t('ربما حُذفت، أو أن الرابط لا يخص هذه المساحة.') : t('املأ الطلب ثم اضغط «توليد المنشور». يوصلك النص جاهز للمراجعة، ومعه نتيجة الفحص.')}</span>
        </div> : <>
          <div className="piece-head">
            <div>
              <Badge tone={statusTone[piece.status]}>{tr(statusLabel[piece.status])}</Badge>
              {piece.title && <h3>{piece.title}</h3>}
              <p>{tr(piece.typeLabel)} · {tr(piece.objectiveLabel)} · {tr(piece.channelLabel)} · {tr(piece.marketName)} · {tr(piece.profileName)}</p>
            </div>
            <div className="piece-head-side">
              {piece.engineFallback && <Badge tone="warning">{t('نص بقواعد التطبيق')}</Badge>}
              <span className="piece-version">{tf('نسخة {n}', { n: num(piece.version) })}</span>
            </div>
          </div>

          {piece.framework && <div className="framework-line">
            <button type="button" className="framework-toggle" aria-expanded={frameworkOpen} onClick={() => setFrameworkOpen(open => !open)}>{t('إطارات تسويقية:')}<strong>{frameworkTitle(piece.framework)}</strong>
            </button>
            {frameworkOpen && <div className="framework-body">
              {piece.framework.category && <p><span>{t('التصنيف')}</span>{piece.framework.category}</p>}
              {piece.framework.useWhen && <p><span>{t('يُستخدم')}</span>{piece.framework.useWhen}</p>}
              {piece.framework.avoidWhen && <p><span>{t('يُتجنّب')}</span>{piece.framework.avoidWhen}</p>}
              {piece.framework.structure && (piece.framework.structure.start || piece.framework.structure.middle || piece.framework.structure.end) && <div className="framework-structure">
                <span>{t('الترتيب')}</span>
                <ol>
                  {piece.framework.structure.start && <li>{piece.framework.structure.start}</li>}
                  {piece.framework.structure.middle && <li>{piece.framework.structure.middle}</li>}
                  {piece.framework.structure.end && <li>{piece.framework.structure.end}</li>}
                </ol>
              </div>}
              {piece.framework.example && <div className="framework-example">
                <span>{t('مثال')}</span>
                <p>{piece.framework.example}</p>
              </div>}
              {frameworkSourceLabel(piece.frameworkSource) && <p className="framework-source">{frameworkSourceLabel(piece.frameworkSource)}</p>}
              {frameworks.length > 0 && <div className="framework-override">
                <label className="field"><span>{t('غيّر الإطار')}</span>
                  <select value={frameworkOverride || piece.framework.id} onChange={e => setFrameworkOverride(e.target.value)} disabled={busy}>
                    {frameworks.map(f => <option key={f.id} value={f.id}>{frameworkTitle(f)}</option>)}
                  </select>
                </label>
                <button
                  type="button"
                  className="button button-outline button-small"
                  disabled={busy || !frameworkOverride || frameworkOverride === piece.framework.id}
                  onClick={() => void regenerate(frameworkOverride)}
                ><RefreshCw size={14} />{t('أعد التوليد بالإطار ده')}</button>
                <small className="field-note">{t('إعادة التوليد بتصرف من حصة المحرك، فمش بتتنفّذ غير لما تدوس.')}</small>
              </div>}
            </div>}
          </div>}

          {busy && <div className="journey-busy"><span className="journey-dot" />{t('بنفحص النص على هوية علامتك وقواعدك…')}</div>}

          {shelves.length > 0 && <>
            {/* One line above the text. Everything that passed is summarised
                here; only what failed is spelled out below it. */}
            <div className={`piece-status ${flags.length ? 'has-flags' : 'is-clean'}`} role="status">
              {flags.length ? <TriangleAlert size={15} /> : <CheckCircle2 size={15} />}
              <span>
                {flags.length ? `${arabicDigits(flags.length)} ملاحظة محتاجة نظرك` : 'مطابق للهوية'}
                {typeof piece.reviewScore === 'number' ? ` · ${arabicDigits(piece.reviewScore)}٪` : ''}
                {twoPasses ? ' · مروران على المحرك' : ''}
                {piece.engine === 'assembler' ? ' · من قواعد التطبيق' : ''}
              </span>
              <button type="button" className="status-toggle" aria-expanded={shelfOpen} onClick={() => setShelfOpen(open => !open)}>
                {shelfOpen ? 'إخفاء التفاصيل' : 'التفاصيل'}
              </button>
            </div>

            {flags.length > 0 && <ul className="piece-flags">
              {flags.slice(0, 4).map(item => <li key={item}><TriangleAlert size={12} /> {item}</li>)}
              {flags.length > 4 && <li className="piece-flags-more">
                <button type="button" className="link-button" onClick={() => setShelfOpen(true)}>و{arabicDigits(flags.length - 4)} كمان — افتح التفاصيل</button>
              </li>}
            </ul>}

            {shelfOpen && piece.engineNote && <p className="muted-note piece-engine-note">{piece.engineNote}</p>}
            {shelfOpen && <ol className="shelves">
              {shelves.slice(0, revealed).map(shelf => <li key={shelf.id} className={`shelf shelf-${shelf.status}`}>
                <span className="shelf-mark"><CircleDot size={13} /></span>
                <div className="shelf-body">
                  <div className="shelf-top">
                    <strong>{shelf.name}</strong>
                    <Badge tone={shelfTone(shelf.status)}>
                      {shelf.status === 'rejected' ? t('محتاج مراجعة') : shelf.status === 'changed' ? t('عدّل حاجة') : t('تمام')}
                    </Badge>
                  </div>
                  <span className="shelf-detail">{shelf.detail}</span>
                  {shelf.changed.length > 0 && <ul className="shelf-list changed">
                    {shelf.changed.map(item => <li key={item}>{item}</li>)}
                  </ul>}
                  {shelf.rejected.length > 0 && <ul className="shelf-list rejected">
                    {shelf.rejected.map(item => <li key={item}>{item}</li>)}
                  </ul>}
                </div>
              </li>)}
            </ol>}
          </>}

          {piece.modelBrief && (piece.modelBrief.idea || piece.modelBrief.message || piece.modelBrief.objective) && <div className="model-brief">
            <span className="model-brief-title">{t('قراءة المحرك للطلب')}</span>
            <div className="model-brief-line">
              {piece.modelBrief.idea && <span><b>{t('الفكرة')}</b> {piece.modelBrief.idea}</span>}
              {piece.modelBrief.message && <span><b>{t('الرسالة')}</b> {piece.modelBrief.message}</span>}
            </div>
            {(piece.modelBrief.missing.length > 0 || piece.modelBrief.risks.length > 0) && <div className="model-brief-flags">
              {piece.modelBrief.missing.map(item => <span key={`m-${item}`} className="brief-chip is-missing">{tf('ناقص: {x}', { x: tr(item) })}</span>)}
              {piece.modelBrief.risks.map(item => <span key={`r-${item}`} className="brief-chip is-risk">خطر: {item}</span>)}
            </div>}
          </div>}

          {(() => {
            const foreign = foreignProseLines(piece.body)
            if (!foreign.length) return null
            return <div className="inline-warn lang-guard" role="alert">
              <strong><TriangleAlert size={14} />{t('النص فيه كلام مش عربي — مش هيتعمد قبل ما يتصلّح')}</strong>
              <ul className="lang-guard-lines">
                {foreign.map(line => <li key={line.line}>سطر {arabicDigits(line.line)}: «{foreignLineSnippet(line.text)}»</li>)}
              </ul>
              <span>{t('الطلب كان بلهجة عربية، والسطور دي مش عربية. اكتبها عربي أو شيلها، وبعدها «اعتماد» هيشتغل. لو ده اسم براند أو منتج في سطر لوحده، مش هيظهر هنا.')}</span>
            </div>
          })()}
          {transcriptReel && <p className="muted-note script-arrived">{t('السكريبت وصل من التفريغ زي ما اتولّد — مفيش إعادة كتابة. عدّل «على الشاشة» و«اللقطة» لو محتاج، وبعدها اعتمده.')}</p>}
          {piece.formatId === 'reel' && parseScript(scriptText).shots.length > 0
            ? <ScriptTable
              text={scriptText}
              title={piece.title}
              targetSeconds={piece.targetSeconds}
              lockedNote={transcriptReel ? t('عمود «الكلام» للقراءة بس: ده اللي بيتقال في الفيديو، فمش بيتعدّل من هنا. عدّل «على الشاشة» و«اللقطة».') : undefined}
              onCell={cellsEditable
                ? (index, column, value) => setEdit(current => (current ? { ...current, body: setShotCell(current.body, index, column, value) } : current))
                : undefined}
            />
            : <div className="post-card">
              <div className="post-meta"><span>{tr(piece.channelLabel)}</span><span>{tr(piece.typeLabel)}</span><span>{piece.body.length} حرفًا</span></div>
              {piece.title && <p className="post-hook">{piece.title}</p>}
              <p className="post-body">{piece.body}</p>
              {piece.cta && <span className="post-cta">{piece.cta}</span>}
            </div>}

          {/* سكريبت الريل: ياخده معاه للتصوير. نسخ، أو Word بجدول مشاهد. */}
          {piece.formatId === 'reel' && <div className="script-take">
            <span className="script-take-title">{t('نفّذ فكرتك بنفسك')}</span>
            <div className="script-take-actions">
              <button type="button" className="button button-outline button-small" onClick={() => { void navigator.clipboard?.writeText([piece.title, piece.body, piece.cta].filter(Boolean).join('\n')) }}>{t('نسخ السكريبت')}</button>
              <button type="button" className="button button-primary button-small" onClick={() => { void downloadScriptDocx([piece.title, piece.body, piece.cta].filter(Boolean).join('\n'), `سكريبت ريل — ${piece.title || 'ريل'}.docx`, { brand: store.brandName }) }}>
                <Download size={14} />{t('تنزيل Word')}</button>
            </div>
          </div>}

          {piece.modelNotes && piece.modelNotes.length > 0 && <div className="engine-notes">
            <span className="engine-notes-title">{t('ملاحظات المحرك')}</span>
            <ul>{piece.modelNotes.slice(0, 3).map(note => <li key={note}>{note}</li>)}</ul>
            {piece.modelNotes.length > 3 && <button type="button" className="link-button" onClick={() => setShelfOpen(true)}>
              و{arabicDigits(piece.modelNotes.length - 3)} كمان
            </button>}
          </div>}

          {/* سكريبت التفريغ بيتعدّل من الجدول: صندوق النص الحر بيتشال عشان
              «الكلام» يفضل مقروء بس زي ما هو مطلوب. */}
          {edit && !transcriptReel && <details className="edit-box">
            <summary>{t('تعديل قبل الاعتماد')}</summary>
            <label className="field"><span>Hook</span>
              <input type="text" value={edit.title} disabled={!isEditable(piece.status)} onChange={e => setEdit({ ...edit, title: e.target.value })} />
            </label>
            <label className="field"><span>{t('النص')}</span>
              <textarea ref={bodyRef} className="piece-body" rows={6} value={edit.body} disabled={!isEditable(piece.status)} onChange={e => setEdit({ ...edit, body: e.target.value })} />
            </label>
            <label className="field"><span>Call to Action</span>
              <input type="text" value={edit.cta} disabled={!isEditable(piece.status)} onChange={e => setEdit({ ...edit, cta: e.target.value })} />
            </label>
          </details>}


          <label className="field piece-schedule"><span>{t('تاريخ النشر المخطط')}</span>
            <input type="date" value={piece.scheduledAt || ''} disabled={!canEditText(caps)} onChange={e => store.schedulePiece(piece.id, e.target.value || null)} />
            <small className="field-note">{t('يوم واحد بلا وقت. بيظهر في تقويم المحتوى.')}</small>
          </label>

          <div className="piece-actions">
            {isEditable(piece.status) && <button className="button button-outline" disabled={!dirty} onClick={() => { store.updatePiece(piece.id, edit!); setWarnings([]) }}>{t('حفظ التعديلات')}</button>}
            {isEditable(piece.status) && <button className="button button-outline" disabled={busy || !caps.generate} title={caps.generate ? undefined : 'محتاج صلاحية توليد'} onClick={() => void regenerate()}><RefreshCw size={15} />{t('إعادة التوليد')}</button>}
            {piece.status === 'draft' && <button className="button button-outline" disabled={dirty || !canEditText(caps)} title={canEditText(caps) ? undefined : 'محتاج صلاحية توليد أو مراجعة'} onClick={() => store.submitPiece(piece.id)}><Send size={15} />{t('إرسال للمراجعة')}</button>}
            {isEditable(piece.status) && <button className="button button-primary" disabled={dirty || !canApprove(caps)} title={canApprove(caps) ? undefined : 'محتاج صلاحية اعتماد'} onClick={() => { store.updatePiece(piece.id, edit!); store.approvePiece(piece.id) }}><CheckCircle2 size={15} />{t('اعتماد')}</button>}
            {/* A piece that was approved can be handed to the team for design,
                motion or publishing. The request names the approved text, and
                the plan decides whether it is offered and how much is left. */}
            {isApproved(piece.status) && (!piece.execution || executionStateOf(piece.execution) === 'delivered') && (execIncluded
              ? <button className="button button-primary" disabled={!execOpen} title={execOpen ? undefined : execExhaustedNote} onClick={() => { setExecFor(piece.id); setExecType(firstOpenKind) }}><Send size={15} /> {piece.execution ? 'طلب تنفيذ جديد' : 'طلب تنفيذ'}</button>
              : <span className="muted-note piece-execution">{t('طلبات التنفيذ بتتظبط مع الفريق.')}</span>)}
            {isApproved(piece.status) && execIncluded && !execOpen && <span className="muted-note piece-execution">{execExhaustedNote}</span>}
            {piece.execution && <>
              <span className="muted-note piece-execution">طلب تنفيذ: {executionLabel(piece.execution.type)} · {executionStateText(piece.execution)} · {formatWhen(piece.execution.at)}</span>
              {executionStateOf(piece.execution) === 'requested' && <button className="button button-outline" onClick={() => store.setExecutionState(piece.id, 'in_progress')}>{t('بدء التنفيذ')}</button>}
              {executionStateOf(piece.execution) !== 'delivered' && <label className="button button-outline file-button">{t('رفع المخرج')}<input type="file" hidden onChange={e => { const f = e.target.files?.[0]; if (f) store.attachDeliverable(piece.id, f) }} />
              </label>}
              {piece.execution.deliverable && <a className="button button-outline" href={piece.execution.deliverable.url} download={piece.execution.deliverable.name}>{t('تنزيل المخرج')}</a>}
            </>}
            {isApproved(piece.status) && <span className="piece-approved">{tf('اعتُمد في {when} بواسطة {who}', { when: formatWhen(piece.approvedAt), who: piece.approvedBy ?? '' })} · <Link to="/content-library">{t('في المكتبة')}<ArrowLeft size={12} /></Link></span>}
            {/* الحذف متاح لكل منشور، مش للمضاف يدويًا بس: من غير كده مفيش طريقة
                يخرج بيها منشور من المكتبة. */}
            <button className="button button-outline" onClick={() => setDeleteOpen(true)}><Trash2 size={15} />{t('حذف المنشور')}</button>
          </div>
          {dirty && <p className="muted-note">{t('لديك تعديلات غير محفوظة. احفظها قبل الإرسال أو الاعتماد.')}</p>}

          <div className="piece-foot">
            <span>{tf('أُنشئت {a} · آخر تحديث {b}', { a: formatWhen(piece.createdAt), b: formatWhen(piece.updatedAt) })}</span>
            <span>{tf('هوية {v}', { v: tr(piece.dnaVersionLabel) })}</span>
          </div>

          <details className="trace-box">
            <summary>{tf('مصادر الصياغة والمراجعة ({n})', { n: num(piece.trace.length) })}</summary>
            <ul className="trace">
              {piece.trace.map(row => <li key={row.source + row.detail}><b>{tr(row.source)}</b><span>{tr(row.detail)}</span></li>)}
            </ul>
            <div className="history">
              {piece.history.slice(0, 4).map((h, i) => <div key={i}><span>{formatWhen(h.at)}</span>{tr(h.action)}{h.note ? ` — ${tr(h.note)}` : ''}</div>)}
            </div>
          </details>
        </>}
      </section>
    </div>

    {piece && deleteOpen && <Modal
      title={t('حذف منشور من المكتبة')}
      onClose={() => setDeleteOpen(false)}
      footer={<>
        <button className="button button-outline" onClick={() => setDeleteOpen(false)}>{t('إلغاء')}</button>
        <button className="button button-danger" onClick={() => {
          store.deletePiece(piece.id)
          setDeleteOpen(false)
          navigate('/content-library')
        }}>{t('حذف نهائي')}</button>
      </>}
    >
      <p>{tf('هيتحذف «{title}» نهائيًا من المكتبة، ونسخته ({v}) تروح معاه. الحذف ما بيترجعش.', { title: piece.title || t('من غير عنوان'), v: tr(piece.dnaVersionLabel) })}</p>
    </Modal>}
    {examplePicker && <Modal title={t('أضف من منشوراتك المعتمدة')} onClose={() => setExamplePicker(false)} footer={<>
      <span className="muted-note">يُرسَل مع الطلب: {num(shownExamples.length)} {tr('من')} {num(EXAMPLES_MAX)} {tr('أمثلة')} · {num(exampleChars)} {tr('من')} {num(EXAMPLES_CHARS)} {tr('حرفًا')}</span>
      <button className="button button-outline" onClick={() => setExamplePicker(false)}>{t('تم')}</button>
    </>}>
      <p className="muted-note">{t('المعتمد فقط يظهر هنا، والمسودات لا تُستخدم كأمثلة. الأمثلة تُرسَل ليقلّد المحرك أسلوبها، لا لتُنشر.')}</p>
      <input className="example-search" type="text" value={exampleQuery} onChange={e => setExampleQuery(e.target.value)} placeholder={t('ابحث بالعنوان أو النص')} />
      <ul className="example-picker-list">
        {approvedForExamples
          .filter(item => { const query = exampleQuery.trim(); return !query || exampleText(item).includes(query) })
          .map(item => {
            const chars = exampleText(item).length
            const added = shownExamples.some(pick => pick.id === item.id)
            const atCount = shownExamples.length >= EXAMPLES_MAX
            const overChars = !added && exampleChars + chars > EXAMPLES_CHARS
            return <li key={item.id} className={`example-picker-row${added ? ' is-added' : ''}`}>
              <div className="example-picker-main">
                <strong>{item.title || 'من غير عنوان'}</strong>
                <span className="example-picker-meta">{tr(item.typeLabel)}{item.formatLabel ? ` · ${tr(item.formatLabel)}` : ''} · {tr(item.marketName)}{voiceOf(item) ? ` · ${dialectName(voiceOf(item))}` : ''} · {formatWhen(item.approvedAt ?? item.updatedAt)}</span>
                {requestVoice && voiceOf(item) && voiceOf(item) !== requestVoice && <span className="example-flag">{t('لهجة مختلفة عن الطلب')}</span>}
                {requestIsArabic && isForeignProse(exampleText(item)) && <span className="example-flag">{t('مستبعد: نصه مش عربي والطلب عربي')}</span>}
                <p className="example-picker-body">{exampleText(item)}</p>
              </div>
              <div className="example-picker-side">
                <span className="example-chars">{arabicDigits(chars)} حرفًا</span>
                {added
                  ? <span className="example-picker-added">{t('مضاف')}</span>
                  : <button type="button" className="button button-outline button-small" disabled={atCount || overChars || (requestIsArabic && isForeignProse(exampleText(item)))}
                      title={requestIsArabic && isForeignProse(exampleText(item)) ? 'المثال ده نصه مش عربي، وبيتشال من أي طلب عربي' : atCount ? 'الحد خمسة أمثلة — أزل واحدًا قبل الإضافة' : overChars ? 'إضافته تتجاوز حد الحروف' : undefined}
                      onClick={() => addExample(item.id)}><Plus size={13} />{t('أضف')}</button>}
              </div>
            </li>
          })}
      </ul>
      {approvedForExamples.length === 0 && <p className="muted-note">{t('لا توجد منشورات معتمدة بعد.')}</p>}
    </Modal>}
    {execFor && <Modal title={t('طلب تنفيذ')} onClose={() => setExecFor(null)} footer={<>
      <button className="button button-outline" onClick={() => setExecFor(null)}>{t('إلغاء')}</button>
      <button className="button button-primary" disabled={!chosenLeft.canRequest} onClick={() => { store.requestExecution(execFor, execType); setExecFor(null) }}>{t('تسجيل الطلب')}</button>
    </>}>
      <p className="muted-note">{t('يُسجَّل الطلب من النص المعتمد، ويوصل للفريق في «طلبات التنفيذ».')}</p>
      <div className="field"><span>{t('نوع التنفيذ')}</span>
        <div className="seg-control">
          {EXECUTION_OFFERED.map(t => {
            const left = store.executionLeft(t.id)
            return <button key={t.id} type="button" className={`seg-option ${execType === t.id ? 'is-active' : ''}`} disabled={!left.canRequest}
              onClick={() => setExecType(t.id)}>{t.label}</button>
          })}
        </div>
      </div>
      <ul className="exec-allowance">
        {EXECUTION_OFFERED.map(t => {
          const left = store.executionLeft(t.id)
          return <li key={t.id} className={left.canRequest ? '' : 'is-off'}>
            <span>{t.label}</span>
            <span>{left.limit === null
              ? 'بيتظبط مع الفريق'
              : left.limit === 'open'
                ? 'بلا حد'
                : `متبقي ${arabicDigits(left.remaining ?? 0)} من ${arabicDigits(left.limit)} هذا الشهر`}</span>
          </li>
        })}
      </ul>
    </Modal>}
  </div>
}
