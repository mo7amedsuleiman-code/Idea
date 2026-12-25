import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarDays, CheckCircle2, CircleDot, Clock, FileText, Info, PenLine, RefreshCw, Send, Sparkles, TriangleAlert } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { SectionTitle } from '../../components/ui/SectionTitle'
import { Modal } from '../brand/parts'
import { resolveGoalFramework } from './frameworks'
import { isApproved, isEditable, CHANNELS, CONTENT_TYPES, EXECUTION_TYPES, NOTES_MAX_CHARS, OBJECTIVES, executionLabel, executionStateLabel, executionStateOf, executionStateText, formatWhen, frameworkTitle, statusLabel, statusTone, workerGoalFor, type ExecutionType, type PieceFramework, type ShelfResult } from '../../data/content'
import { arabicDigits, dialectName, EGYPT_PROFILE_ID, marketDialectCode, profileTitle } from '../../data/brand'
import { useBrandData } from '../brand/store'
import { canApprove, canEditText, useCaps } from '../team/caps'
import { useSession } from '../../lib/session'
import { apiCall } from '../../lib/api'
import { modelSupportsMarket, tooLongFields } from './shelves'
import { quotaResetLabel } from './model'

type Edit = { title: string; body: string; cta: string }

const engineLabel = (engine?: string) =>
  engine === 'model' ? 'المحرك' : 'قواعد التطبيق'

const shelfTone = (status: ShelfResult['status']): 'warning' | 'info' | 'success' =>
  status === 'rejected' ? 'warning' : status === 'changed' ? 'info' : 'success'

export function Studio() {
  const store = useBrandData()
  const caps = useCaps()
  const session = useSession()
  const navigate = useNavigate()
  const { pieceId } = useParams<{ pieceId: string }>()

  // الافتراضي صريح مش ترتيب في مصفوفة: مصر هي السوق الافتراضي، والنمط المصري
  // المعتمد هو النمط الافتراضي. لو المساحة مفيهاش مصر (أو مفيهاش نمط مصري)
  // بنرجع للوراثة القديمة من الـDNA. الاختيار اليدوي في الجلسة بيكسب دايمًا.
  const DEFAULT_MARKET_ID = 'eg'
  const defaultMarket = store.markets.find(m => m.id === DEFAULT_MARKET_ID) ?? store.markets[0]
  // كل أنماط العلامة متاحة للتوليد: مفيش حالة اعتماد.
  const inheritedProfile = (() => {
    const approved = store.profiles
    const egypt = approved.find(p => p.id === EGYPT_PROFILE_ID)
      ?? approved.find(p => p.dialect === 'eg' && (!p.marketId || p.marketId === 'all' || p.marketId === DEFAULT_MARKET_ID))
    if (egypt) return egypt
    return approved.find(p => p.marketId && p.marketId !== 'all' && store.markets.some(m => m.id === p.marketId)) ?? approved[0]
  })()

  const [form, setForm] = useState({
    typeId: CONTENT_TYPES[0].id,
    objectiveId: OBJECTIVES[0].id,
    channelId: CHANNELS[0].id,
    profileId: inheritedProfile?.id ?? '',
    // السوق الافتراضي مصر. لو النمط الافتراضي مربوط بسوق موجود، سوقه هو.
    marketId: (() => {
      const linked = inheritedProfile?.marketId && inheritedProfile.marketId !== 'all'
        ? store.markets.find(m => m.id === inheritedProfile.marketId)
        : undefined
      return linked?.id ?? defaultMarket?.id ?? ''
    })(),
    brief: '',
    // «تعليمات أخرى»: اختياري، بيتحفظ مع القطعة، وبيتبعت كطلب جوه غلاف البيانات.
    notes: '',
    // '' means «تلقائي»: the code picks the framework. Only sent when picked.
    frameworkId: '',
  })
  const [activeId, setActiveId] = useState<string | null>(pieceId ?? null)
  const [edit, setEdit] = useState<Edit | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  // The keys of the fields that are still empty, so the screen can point at them.
  const [missing, setMissing] = useState<string[]>([])
  // The hour the engine's quota returns, when it is the reason nothing came out.
  const [quotaHour, setQuotaHour] = useState<string | null>(null)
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
  // شريط الطلب المطوي: بيتفتح بـ«تعديل الطلب» وبيقفل تاني. مفيش خطوة زيادة — نفس الحقول.
  const [requestOpen, setRequestOpen] = useState(false)
  // الإطار البديل اللي الشخص اختاره بعد التوليد: بيتطبّق بإعادة توليد صريحة،
  // مش بمجرد الاختيار — كل إعادة توليد بتصرف من حصة المحرك.
  const [frameworkOverride, setFrameworkOverride] = useState('')
  const [frameworks, setFrameworks] = useState<PieceFramework[]>([])
  const [frameworksLoading, setFrameworksLoading] = useState(false)
  // 'failed' means the list could not be read at all: the picker disappears and
  // nothing is said. 'ok' with an empty list means this goal has no frameworks.
  const [frameworksState, setFrameworksState] = useState<'idle' | 'ok' | 'failed'>('idle')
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
    ? 'تلقائي · المحرك يختار'
    : autoFramework
      ? `تلقائي · ${frameworkTitle(autoFramework)}`
      : 'تلقائي · مفيش إطار للهدف في نوع المحتوى ده'
  // الإطار ظاهر لأي حد على المنشور: الاسم التقني بيبان، ومصدره مكتوب تحته،
  // والاختيار البديل وإعادة التوليد لسه للمسوّقين بس.
  // «زيادة الثقة» belongs to marketing content only: a support reply or a UI
  // line has no trust framework to write with.
  const goalsForType = OBJECTIVES.filter(o => o.id !== 'trust' || type?.workerType === 'social' || type?.workerType === 'ads')

  useEffect(() => {
    setActiveId(pieceId ?? null)
  }, [pieceId])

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
    { key: 'type', label: 'نوع المحتوى' },
    { key: 'objective', label: 'الهدف' },
    { key: 'channel', label: 'القناة' },
    { key: 'market', label: 'السوق' },
    { key: 'profile', label: 'نمط الكتابة' },
    { key: 'brief', label: 'فكرة المحتوى أو الرسالة الأساسية' },
  ]
  // The check reads the same lists the selects render, not the raw ids. A value
  // left over from a list that has since changed is not a choice: the select
  // shows «اختر…» for it, and this says it is empty — the screen and the check
  // can never disagree about whether a field is filled.
  const chosenObjective = goalsForType.find(o => o.id === form.objectiveId)
  const chosenChannel = CHANNELS.find(c => c.id === form.channelId)
  const chosenMarket = store.markets.find(m => m.id === form.marketId)
  const chosenProfile = store.profiles.find(p => p.id === form.profileId)
  const gapsNow = () => {
    const empty: Record<string, boolean> = {
      type: !type,
      objective: !chosenObjective,
      channel: !chosenChannel,
      market: !chosenMarket,
      profile: !chosenProfile,
      brief: !form.brief.trim(),
    }
    return REQUIRED_FIELDS.filter(field => empty[field.key]).map(field => field.key)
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
    const match = store.profiles.find(p => p.dialect === market.dialect)
    if (match && match.id !== form.profileId) setForm(current => ({ ...current, profileId: match.id }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.marketId])

  const gaps = gapsNow()
  const gapLabels = REQUIRED_FIELDS.filter(field => gaps.includes(field.key)).map(field => field.label)
  // يوم النشر بالأرقام العربية: الـinput بيحتفظ بالقيمة، والشيب بيعرض الكلام.
  const dayLabel = (iso: string) =>
    new Intl.DateTimeFormat('ar-EG-u-nu-arab', { day: 'numeric', month: 'long' }).format(new Date(iso + 'T00:00:00'))

  const fieldClass = (key: string, extra = '') =>
    `field${extra ? ` ${extra}` : ''}${missing.includes(key) ? ' is-missing' : ''}`

  const generate = async () => {
    if (inFlight.current) return
    if (gaps.length) {
      setMissing(gaps)
      setError(!store.profiles.length && gaps.includes('profile')
        ? 'مفيش نمط كتابة في المساحة. اعمل نمط واعتمده من «أنماط الكتابة» الأول، وبعدين ولّد.'
        : `لسه ناقص: ${gapLabels.join('، ')}.`)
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
      const result = await store.createPiece(form)
      // المحرك فشل أو حصته خلصت: النص البديل بيتعرض، والرسالة بتقوله جنبه.
      // القفلة قبل كده كانت بترمي نص كامل المستخدم مستني يوصله.
      setQuotaHour(result.quota ? quotaResetLabel() : null)
      setFailure(result.failure ?? null)
      setWarnings(result.piece ? result.warnings : [])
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
      setQuotaHour(result.quota ? quotaResetLabel() : null)
      setFailure(result.failure ?? null)
      setWarnings(result.piece ? result.warnings : [])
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

  // لما تُفتح قطعة محفوظة، الفورم بيتعبّى من طلبها الحقيقي: «تعديل الطلب» بيفتح
  // اللي اتبعت فعلًا، مش قيم افتراضية. مرة واحدة لكل قطعة.
  const seededPiece = useRef<string | null>(null)
  useEffect(() => {
    if (!piece || seededPiece.current === piece.id) return
    seededPiece.current = piece.id
    setForm(current => ({
      ...current,
      typeId: piece.typeId,
      objectiveId: piece.objectiveId,
      channelId: piece.channelId,
      marketId: piece.marketId,
      profileId: piece.profileId,
      brief: piece.brief,
      notes: piece.notes ?? '',
      frameworkId: piece.framework && frameworks.some(f => f.id === piece.framework!.id) ? piece.framework.id : '',
    }))
    setRequestOpen(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [piece?.id])

  const dirty = !!piece && !!edit && (edit.title !== piece.title || edit.body !== piece.body || edit.cta !== piece.cta)
  // الحقول اللي مش هتتبعت للمحرك: المسودة مش قرار معتمد بعد.
  // طلبات التنفيذ: الباقة بتحدد المتاح، والحد بيتحسب من المنشورات نفسها.
  const execAllowances = EXECUTION_TYPES.map(type => store.executionLeft(type.id))
  const execIncluded = execAllowances.some(allowance => allowance.limit !== null)
  const execOpen = execAllowances.some(allowance => allowance.canRequest)
  const firstOpenKind = (EXECUTION_TYPES.find(type => store.executionLeft(type.id).canRequest)?.id ?? 'design')
  const execExhaustedNote = `خلص حد طلبات التنفيذ في باقتك (${store.plan.label}) هذا الشهر. بيتجدد مع الشهر الجديد، أو رقّي الباقة من «الاشتراك والاستهلاك».`
  const chosenLeft = store.executionLeft(execType)
  // الحقول اللي بتتبعت أطول من سقفها: الشاشة بتقولها قبل الإرسال، بدل ما القص يحصل في السر.
  const trimmedFields = tooLongFields(store.fields)

  return <div className="content-page">
    <div className="welcome-row">
      <div>
        <div className="eyebrow"><Sparkles size={14} /> إنشاء محتوى</div>
        <h1>إنشاء محتوى جديد</h1>
        <p>حدد الفكرة والقناة، وسيتولى «سياق» صياغتها وفق هوية علامتك.</p>
      </div>
    </div>

    {piece ? <>
      <section className="request-bar" aria-label="ملخص الطلب">
        <div className="request-chips">
          <span className="request-chip"><b>العلامة</b>{piece.brandName}</span>
          <span className="request-chip"><b>نوع المحتوى</b>{piece.typeLabel}</span>
          <span className="request-chip"><b>الهدف</b>{piece.objectiveLabel}</span>
          {piece.framework && <button type="button" className="request-chip is-framework" aria-expanded={frameworkOpen} onClick={() => setFrameworkOpen(open => !open)}>
            <b>إطارات تسويقية</b>{frameworkTitle(piece.framework)}
          </button>}
          <span className="request-chip"><b>القناة</b>{piece.channelLabel}</span>
          <span className="request-chip"><b>السوق</b>{piece.marketName}</span>
          <span className="request-chip"><b>نمط الكتابة</b>{piece.profileName}</span>
        </div>
        {piece.brief && <p className="request-brief">{piece.brief}</p>}
        {piece.notes && <p className="request-notes"><b>تعليمات أخرى:</b> {piece.notes}</p>}
        <div className="request-bar-actions">
          <button type="button" className="button button-outline button-small" aria-expanded={requestOpen} onClick={() => setRequestOpen(open => !open)}>
            <PenLine size={14} /> {requestOpen ? 'إغلاق الطلب' : 'تعديل الطلب'}
          </button>
        </div>
        {requestOpen && <div className="request-open">
          <SectionTitle title="الطلب" subtitle="كل حقل هنا يغيّر النص الناتج فعليًا." />
        {trimmedFields.length > 0 && <div className="form-alert trim-alert" role="status">
          <strong><TriangleAlert size={14} /> {trimmedFields.length === 1
            ? 'حقل واحد في الهوية أطول من اللي بيتبعت'
            : `${arabicDigits(trimmedFields.length)} حقول في الهوية أطول من اللي بيتبعت`}</strong>
          <span>{trimmedFields.map(field => `«${field.label}» ${arabicDigits(field.length)} حرفًا من ${arabicDigits(field.limit)}`).join(' · ')}</span>
          <span>اللي بيتبعت من القيمة هو الجمل الكاملة اللي تدخل في الحد، والباقي ما بيوصلش للمحرك. عشان تتبعت كاملة، اختصر القيمة من <Link className="link-button" to="/brand-intelligence">هوية علامتك التجارية</Link> أو اعتمد صيغة أقصر منها.</span>
        </div>}
        {missing.length > 0 && <div className="form-alert" role="alert">
          <strong><TriangleAlert size={14} /> كمّل الحقول دي الأول</strong>
          <span>{REQUIRED_FIELDS.filter(field => missing.includes(field.key)).map(field => field.label).join(' · ')}</span>
        </div>}
        <div className="form-grid">
          <label className="field"><span>العلامة التجارية</span>
            <select value={store.brandName} disabled><option>{store.brandName}</option></select>
          </label>
          <label className={fieldClass('type')} data-missing="type"><span>نوع المحتوى <i className="req">*</i></span>
            <select value={form.typeId} onChange={e => set({ typeId: e.target.value })}>
              {CONTENT_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
          <label className={fieldClass('objective')} data-missing="objective"><span>الهدف <i className="req">*</i></span>
            <select value={form.objectiveId} onChange={e => set({ objectiveId: e.target.value })}>
              {goalsForType.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </label>
          {(frameworksState === 'ok' || frameworksLoading) && <div className="field full-field"><span>إطارات تسويقية</span>
            {frameworks.length > 0
              ? <select value={form.frameworkId} onChange={e => set({ frameworkId: e.target.value })} disabled={frameworksLoading}>
                  <option value="">{autoFrameworkLabel}</option>
                  {frameworks.map(f => <option key={f.id} value={f.id}>{frameworkTitle(f)}</option>)}
                </select>
              : <p className="field-note framework-empty">{frameworksLoading ? 'بيقرأ الإطارات…' : autoFrameworkLabel}</p>}
            <small className="field-note">{form.frameworkId
              ? 'هيتكتب بالإطار اللي اخترته.'
              : 'ده الإطار التسويقي اللي المحرك هيستخدمه قبل التوليد. تقدر تغيّره من القايمة.'}</small>
          </div>}
          <label className={fieldClass('channel')} data-missing="channel"><span>القناة <i className="req">*</i></span>
            <select value={form.channelId} onChange={e => set({ channelId: e.target.value })}>
              {!chosenChannel && <option value="">اختر…</option>}
              {CHANNELS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
          <label className={fieldClass('market')} data-missing="market"><span>السوق <i className="req">*</i></span>
            <select value={form.marketId} onChange={e => { setMarketPicked(true); set({ marketId: e.target.value }) }}>
              {!chosenMarket && <option value="">اختر…</option>}
              {store.markets.map(m => <option key={m.id} value={m.id}>{m.name} · {dialectName(marketDialectCode(m))}</option>)}
            </select>
          </label>
          {chosenMarket && chosenProfile && chosenMarket.dialect !== chosenProfile.dialect && <div className="field full-field">
            <p className="inline-warn" role="status">السوق «{chosenMarket.name}» لهجته {dialectName(marketDialectCode(chosenMarket))}، والنمط المختار {profileTitle(chosenProfile)}. اختر نمطًا يطابق السوق، أو غيّر السوق.</p>
            <div className="form-actions">
              {store.profiles.filter(p => p.dialect === chosenMarket.dialect).length > 0
                ? <button type="button" className="button button-outline button-small" onClick={() => { const match = store.profiles.find(p => p.dialect === chosenMarket.dialect); if (match) set({ profileId: match.id }) }}>اختيار نمط يطابق السوق</button>
                : <span className="muted-note">مفيش نمط باللهجة دي — أنشئ نمطًا من «أنماط الكتابة».</span>}
            </div>
          </div>}
          <label className={fieldClass('profile', 'full-field')} data-missing="profile"><span>نمط الكتابة</span>
            <select value={form.profileId} onChange={e => { setProfilePicked(true); set({ profileId: e.target.value }) }}>
              {!inheritedProfile && <option value="">اختر نمط الكتابة…</option>}
              {store.profiles.map(p => <option key={p.id} value={p.id}>{profileTitle(p)}</option>)}
            </select>
            {inheritedProfile
              ? <small className="field-note">{profilePicked
                  ? <>مختار يدويًا لهذه الجلسة. <button type="button" className="link-button" onClick={() => { setProfilePicked(false); set({ profileId: inheritedProfile.id }) }}>رجوع لنمط العلامة</button></>
                  : 'ده نمط العلامة الافتراضي — غيّره من القائمة وقت ما تحتاج.'}</small>
              : <small className="field-note">دي كل أنماط العلامة، وكلها متاحة. <Link className="link-button" to="/writing-profiles">أضف نمطًا</Link> لو محتاج.</small>}
          </label>
          <label className={fieldClass('brief', 'full-field')} data-missing="brief"><span>فكرة المحتوى أو الرسالة الأساسية <i className="req">*</i></span>
            <textarea rows={4} value={form.brief} onChange={e => set({ brief: e.target.value })} placeholder="عن أي شيء المنشور؟ اكتب الفكرة أو المناسبة." />
            <small className="field-note">
              {modelReady
                ? 'اكتب الفكرة كما تشرحها لزميل — يخرج النص جاهزًا للمراجعة.'
                : 'هذا السوق يُصاغ بقواعد المنصة حاليًا، ويُذكر ذلك على المنشور.'}
            </small>
          </label>
          <label className="field full-field other-notes">
            <span>تعليمات أخرى <small className="field-optional">اختياري</small></span>
            <textarea rows={2} maxLength={NOTES_MAX_CHARS} value={form.notes}
              onChange={e => set({ notes: e.target.value })}
              placeholder="أي تفاصيل تحب المحرك يلتزم بها في النص ده؟" />
            <small className="field-note">بتتبعت كطلب منك، وفي حدود قواعد هويتك وقيودها. {arabicDigits(form.notes.trim().length)} من {arabicDigits(NOTES_MAX_CHARS)} حرفًا.</small>
          </label>
        </div>
        <p className="gen-disclosure">
          <Info size={13} />
          <span>يُرسل الطلب وبيانات علامتك إلى خدمة الذكاء الاصطناعي لكتابة النص، ويُحفظ الناتج في مسوداتك.</span>
        </p>
        <div className="form-actions">
          <span className="muted-note">{gapLabels.length ? `ناقص: ${gapLabels.join('، ')}` : type?.shape}</span>
          <button className="button button-primary" disabled={busy} onClick={generate}>
            <PenLine size={16} /> {busy ? 'جارٍ التوليد…' : 'توليد المنشور'}
          </button>
        </div>
        {busy && <p className="muted-note" role="status">جارٍ كتابة النص… قد يستغرق حتى دقيقتين، والزر معطّل حتى يصل الرد.</p>}
        {error && <div className="inline-warn">{error}</div>}
        {!piece && warnings.length > 0 && <ul className="warn-list">
          {warnings.map(w => <li key={w}><TriangleAlert size={12} /> {w}</li>)}
        </ul>}
        <p className="muted-note studio-note">
          المصدر: نسخة الهوية الحالية ({store.versionName(store.activeVersion?.id)})، ونمط الكتابة، ومعجم السوق. الاعتماد قرارك.
        </p>
        </div>}
      </section>

        {piece.framework && frameworkOpen && <div className="framework-body framework-body-bar">
              {piece.framework.category && <p><span>التصنيف</span>{piece.framework.category}</p>}
              {piece.framework.useWhen && <p><span>يُستخدم</span>{piece.framework.useWhen}</p>}
              {piece.framework.avoidWhen && <p><span>يُتجنّب</span>{piece.framework.avoidWhen}</p>}
              {piece.framework.structure && (piece.framework.structure.start || piece.framework.structure.middle || piece.framework.structure.end) && <div className="framework-structure">
                <span>الترتيب</span>
                <ol>
                  {piece.framework.structure.start && <li>{piece.framework.structure.start}</li>}
                  {piece.framework.structure.middle && <li>{piece.framework.structure.middle}</li>}
                  {piece.framework.structure.end && <li>{piece.framework.structure.end}</li>}
                </ol>
              </div>}
              {piece.framework.example && <div className="framework-example">
                <span>مثال</span>
                <p>{piece.framework.example}</p>
              </div>}
              {frameworkSourceLabel(piece.frameworkSource) && <p className="framework-source">{frameworkSourceLabel(piece.frameworkSource)}</p>}
              {frameworks.length > 0 && <div className="framework-override">
                <label className="field"><span>غيّر الإطار</span>
                  <select value={frameworkOverride || piece.framework.id} onChange={e => setFrameworkOverride(e.target.value)} disabled={busy}>
                    {frameworks.map(f => <option key={f.id} value={f.id}>{frameworkTitle(f)}</option>)}
                  </select>
                </label>
                <button
                  type="button"
                  className="button button-outline button-small"
                  disabled={busy || !frameworkOverride || frameworkOverride === piece.framework.id}
                  onClick={() => void regenerate(frameworkOverride)}
                ><RefreshCw size={14} /> أعد التوليد بالإطار ده</button>
                <small className="field-note">إعادة التوليد بتصرف من حصة المحرك، فمش بتتنفّذ غير لما تدوس.</small>
              </div>}
            </div>}

        {failure && <div className="quota-block engine-fail" role="alert">
          <TriangleAlert size={22} />
          <strong>المحرك ما رجّعش نص</strong>
          <span>{failure}</span>
          <small>{piece
            ? 'النص اللي ظاهر اتبنى بقواعد التطبيق من مواد علامتك، مش من المحرك — راجعه قبل الاعتماد. اللي كتبته في الطلب زي ما هو، و«حاول تاني» بيبعت نفس الطلب من جديد.'
            : 'ما اتولدش نص، والمنشور اللي كان مفتوح زي ما هو. اللي كتبته في الطلب زي ما هو، و«حاول تاني» بيبعت نفس الطلب من جديد.'}</small>
          {!piece && <button type="button" className="button button-outline button-small" onClick={generate} disabled={busy}>
            <RefreshCw size={14} /> {busy ? 'جارٍ التوليد…' : 'حاول تاني'}
          </button>}
        </div>}
        {quotaHour && <div className="quota-block" role="alert">
          <Clock size={22} />
          <strong>حصة المحرك خلصت لهذا اليوم</strong>
          <span>تعود الساعة {quotaHour} بتوقيتك.</span>
          <small>{piece
            ? 'النص اللي ظاهر اتبنى بقواعد التطبيق من مواد علامتك، مش من المحرك — راجعه قبل الاعتماد. اللي كتبته في الطلب زي ما هو، وأول ما الحصة ترجع «حاول تاني» هيجيب نص المحرك.'
            : 'مفيش نص جديد اتحفظ. اللي كتبته في الطلب زي ما هو، وأول ما الحصة ترجع «حاول تاني» هيبعت نفس الطلب.'}</small>
          {!piece && <button type="button" className="button button-outline button-small" onClick={generate} disabled={busy}>
            <RefreshCw size={14} /> {busy ? 'جارٍ التوليد…' : 'حاول تاني'}
          </button>}
        </div>}

      <div className="result-grid">
        <section className="panel piece-sheet">
          <div className="piece-toolbar">
            <div className="toolbar-chips">
              <Badge tone={statusTone[piece.status]}>{statusLabel[piece.status]}</Badge>
              {typeof piece.reviewScore === 'number' && <span className="toolbar-chip">{arabicDigits(piece.reviewScore)}٪</span>}
              {piece.engineFallback && <Badge tone="warning">نص بقواعد التطبيق</Badge>}
              <span className="toolbar-chip">نسخة {arabicDigits(piece.version)}</span>
              <label className="toolbar-chip is-date" title="تاريخ النشر المخطط: يوم واحد بلا وقت، وبيظهر في تقويم المحتوى.">
                <CalendarDays size={12} />
                <span>{piece.scheduledAt ? dayLabel(piece.scheduledAt) : 'تاريخ النشر'}</span>
                <input type="date" aria-label="تاريخ النشر المخطط" value={piece.scheduledAt || ''} disabled={!canEditText(caps)} onChange={e => store.schedulePiece(piece.id, e.target.value || null)} />
              </label>
            </div>
            <div className="piece-actions">
          <div className="piece-actions">
            {isEditable(piece.status) && <button className="button button-outline" disabled={!dirty} onClick={() => { store.updatePiece(piece.id, edit!); setWarnings([]) }}>حفظ التعديلات</button>}
            {isEditable(piece.status) && <button className="button button-outline icon-collapse" disabled={busy || !caps.generate} title={caps.generate ? undefined : 'محتاج صلاحية توليد'} onClick={() => void regenerate()}><RefreshCw size={15} /> <span className="btn-label">إعادة التوليد</span></button>}
            {piece.status === 'draft' && <button className="button button-outline icon-collapse" disabled={dirty || !canEditText(caps)} title={canEditText(caps) ? undefined : 'محتاج صلاحية توليد أو مراجعة'} onClick={() => store.submitPiece(piece.id)}><Send size={15} /> <span className="btn-label">إرسال للمراجعة</span></button>}
            {isEditable(piece.status) && <button className="button button-primary" disabled={dirty || !canApprove(caps)} title={canApprove(caps) ? undefined : 'محتاج صلاحية اعتماد'} onClick={() => { store.updatePiece(piece.id, edit!); store.approvePiece(piece.id) }}><CheckCircle2 size={15} /> اعتماد</button>}
            {/* A piece that was approved can be handed to the team for design,
                motion or publishing. The request names the approved text, and
                the plan decides whether it is offered and how much is left. */}
            {isApproved(piece.status) && (!piece.execution || executionStateOf(piece.execution) === 'delivered') && (execIncluded
              ? <button className="button button-primary" disabled={!execOpen} title={execOpen ? undefined : execExhaustedNote} onClick={() => { setExecFor(piece.id); setExecType(firstOpenKind) }}><Send size={15} /> {piece.execution ? 'طلب تنفيذ جديد' : 'طلب تنفيذ'}</button>
              : <span className="muted-note piece-execution">طلبات التنفيذ جزء من باقة «المنصة + تنفيذ كامل». <Link to="/billing">اعرف الباقات</Link></span>)}
            {isApproved(piece.status) && execIncluded && !execOpen && <span className="muted-note piece-execution">{execExhaustedNote}</span>}
            {piece.execution && <>
              <span className="muted-note piece-execution">طلب تنفيذ: {executionLabel(piece.execution.type)} · {executionStateText(piece.execution)} · {formatWhen(piece.execution.at)}</span>
              {executionStateOf(piece.execution) === 'requested' && <button className="button button-outline" onClick={() => store.setExecutionState(piece.id, 'in_progress')}>بدء التنفيذ</button>}
              {executionStateOf(piece.execution) !== 'delivered' && <label className="button button-outline file-button">
                رفع المخرج
                <input type="file" hidden onChange={e => { const f = e.target.files?.[0]; if (f) store.attachDeliverable(piece.id, f) }} />
              </label>}
              {piece.execution.deliverable && <a className="button button-outline" href={piece.execution.deliverable.url} download={piece.execution.deliverable.name}>تنزيل المخرج</a>}
            </>}
            {isApproved(piece.status) && <span className="piece-approved">اعتُمد في {formatWhen(piece.approvedAt)} بواسطة {piece.approvedBy} · <Link to="/content-library">في المكتبة <ArrowLeft size={12} /></Link></span>}
          </div>
            </div>
          </div>
          <p className="muted-note piece-schedule-note">تاريخ النشر المخطط: يوم واحد بلا وقت، وبيظهر في تقويم المحتوى.</p>
          {busy && <div className="journey-busy"><span className="journey-dot" /> بنفحص النص على هوية علامتك وقواعدك…</div>}
          {dirty && <p className="muted-note">لديك تعديلات غير محفوظة. احفظها قبل الإرسال أو الاعتماد.</p>}

          <div className="post-sheet">
          <div className="post-card">
            <div className="post-meta"><span>{piece.channelLabel}</span><span>{piece.typeLabel}</span><span>{piece.body.length} حرفًا</span></div>
            {piece.title && <p className="post-hook">{piece.title}</p>}
            <p className="post-body">{piece.body}</p>
            {piece.cta && <span className="post-cta">{piece.cta}</span>}
          </div>
          </div>

          <div className="piece-foot">
            <span>أُنشئت {formatWhen(piece.createdAt)} · آخر تحديث {formatWhen(piece.updatedAt)}</span>
            <span>هوية {piece.dnaVersionLabel}</span>
          </div>
        </section>

        <aside className="result-side">
          {shelves.length > 0 && <div className="side-card">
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
                      {shelf.status === 'rejected' ? 'محتاج مراجعة' : shelf.status === 'changed' ? 'عدّل حاجة' : 'تمام'}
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
          </div>}
          {piece.modelNotes && piece.modelNotes.length > 0 && <div className="engine-notes">
            <span className="engine-notes-title">ملاحظات المحرك</span>
            <ul>{piece.modelNotes.slice(0, 3).map(note => <li key={note}>{note}</li>)}</ul>
            {piece.modelNotes.length > 3 && <button type="button" className="link-button" onClick={() => setShelfOpen(true)}>
              و{arabicDigits(piece.modelNotes.length - 3)} كمان
            </button>}
          </div>}
          {piece.modelBrief && (piece.modelBrief.idea || piece.modelBrief.message || piece.modelBrief.objective) && <div className="model-brief">
            <span className="model-brief-title">قراءة المحرك للطلب</span>
            <div className="model-brief-line">
              {piece.modelBrief.idea && <span><b>الفكرة</b> {piece.modelBrief.idea}</span>}
              {piece.modelBrief.message && <span><b>الرسالة</b> {piece.modelBrief.message}</span>}
            </div>
            {(piece.modelBrief.missing.length > 0 || piece.modelBrief.risks.length > 0) && <div className="model-brief-flags">
              {piece.modelBrief.missing.map(item => <span key={`m-${item}`} className="brief-chip is-missing">ناقص: {item}</span>)}
              {piece.modelBrief.risks.map(item => <span key={`r-${item}`} className="brief-chip is-risk">خطر: {item}</span>)}
            </div>}
          </div>}
          {edit && <details className="edit-box">
            <summary>تعديل قبل الاعتماد</summary>
            <label className="field"><span>Hook</span>
              <input type="text" value={edit.title} disabled={!isEditable(piece.status)} onChange={e => setEdit({ ...edit, title: e.target.value })} />
            </label>
            <label className="field"><span>النص</span>
              <textarea ref={bodyRef} className="piece-body" rows={6} value={edit.body} disabled={!isEditable(piece.status)} onChange={e => setEdit({ ...edit, body: e.target.value })} />
            </label>
            <label className="field"><span>Call to Action</span>
              <input type="text" value={edit.cta} disabled={!isEditable(piece.status)} onChange={e => setEdit({ ...edit, cta: e.target.value })} />
            </label>
          </details>}
          <details className="trace-box">
            <summary>مصادر الصياغة والمراجعة ({piece.trace.length})</summary>
            <ul className="trace">
              {piece.trace.map(t => <li key={t.source + t.detail}><b>{t.source}</b><span>{t.detail}</span></li>)}
            </ul>
            <div className="history">
              {piece.history.slice(0, 4).map((h, i) => <div key={i}><span>{formatWhen(h.at)}</span>{h.action}{h.note ? ` — ${h.note}` : ''}</div>)}
            </div>
          </details>
        </aside>
      </div>
    </> : <div className="studio-grid">
      <section className="panel">
        <SectionTitle title="الطلب" subtitle="كل حقل هنا يغيّر النص الناتج فعليًا." />
        {trimmedFields.length > 0 && <div className="form-alert trim-alert" role="status">
          <strong><TriangleAlert size={14} /> {trimmedFields.length === 1
            ? 'حقل واحد في الهوية أطول من اللي بيتبعت'
            : `${arabicDigits(trimmedFields.length)} حقول في الهوية أطول من اللي بيتبعت`}</strong>
          <span>{trimmedFields.map(field => `«${field.label}» ${arabicDigits(field.length)} حرفًا من ${arabicDigits(field.limit)}`).join(' · ')}</span>
          <span>اللي بيتبعت من القيمة هو الجمل الكاملة اللي تدخل في الحد، والباقي ما بيوصلش للمحرك. عشان تتبعت كاملة، اختصر القيمة من <Link className="link-button" to="/brand-intelligence">هوية علامتك التجارية</Link> أو اعتمد صيغة أقصر منها.</span>
        </div>}
        {missing.length > 0 && <div className="form-alert" role="alert">
          <strong><TriangleAlert size={14} /> كمّل الحقول دي الأول</strong>
          <span>{REQUIRED_FIELDS.filter(field => missing.includes(field.key)).map(field => field.label).join(' · ')}</span>
        </div>}
        <div className="form-grid">
          <label className="field"><span>العلامة التجارية</span>
            <select value={store.brandName} disabled><option>{store.brandName}</option></select>
          </label>
          <label className={fieldClass('type')} data-missing="type"><span>نوع المحتوى <i className="req">*</i></span>
            <select value={form.typeId} onChange={e => set({ typeId: e.target.value })}>
              {CONTENT_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
          <label className={fieldClass('objective')} data-missing="objective"><span>الهدف <i className="req">*</i></span>
            <select value={form.objectiveId} onChange={e => set({ objectiveId: e.target.value })}>
              {goalsForType.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </label>
          {(frameworksState === 'ok' || frameworksLoading) && <div className="field full-field"><span>إطارات تسويقية</span>
            {frameworks.length > 0
              ? <select value={form.frameworkId} onChange={e => set({ frameworkId: e.target.value })} disabled={frameworksLoading}>
                  <option value="">{autoFrameworkLabel}</option>
                  {frameworks.map(f => <option key={f.id} value={f.id}>{frameworkTitle(f)}</option>)}
                </select>
              : <p className="field-note framework-empty">{frameworksLoading ? 'بيقرأ الإطارات…' : autoFrameworkLabel}</p>}
            <small className="field-note">{form.frameworkId
              ? 'هيتكتب بالإطار اللي اخترته.'
              : 'ده الإطار التسويقي اللي المحرك هيستخدمه قبل التوليد. تقدر تغيّره من القايمة.'}</small>
          </div>}
          <label className={fieldClass('channel')} data-missing="channel"><span>القناة <i className="req">*</i></span>
            <select value={form.channelId} onChange={e => set({ channelId: e.target.value })}>
              {!chosenChannel && <option value="">اختر…</option>}
              {CHANNELS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
          <label className={fieldClass('market')} data-missing="market"><span>السوق <i className="req">*</i></span>
            <select value={form.marketId} onChange={e => { setMarketPicked(true); set({ marketId: e.target.value }) }}>
              {!chosenMarket && <option value="">اختر…</option>}
              {store.markets.map(m => <option key={m.id} value={m.id}>{m.name} · {dialectName(marketDialectCode(m))}</option>)}
            </select>
          </label>
          {chosenMarket && chosenProfile && chosenMarket.dialect !== chosenProfile.dialect && <div className="field full-field">
            <p className="inline-warn" role="status">السوق «{chosenMarket.name}» لهجته {dialectName(marketDialectCode(chosenMarket))}، والنمط المختار {profileTitle(chosenProfile)}. اختر نمطًا يطابق السوق، أو غيّر السوق.</p>
            <div className="form-actions">
              {store.profiles.filter(p => p.dialect === chosenMarket.dialect).length > 0
                ? <button type="button" className="button button-outline button-small" onClick={() => { const match = store.profiles.find(p => p.dialect === chosenMarket.dialect); if (match) set({ profileId: match.id }) }}>اختيار نمط يطابق السوق</button>
                : <span className="muted-note">مفيش نمط باللهجة دي — أنشئ نمطًا من «أنماط الكتابة».</span>}
            </div>
          </div>}
          <label className={fieldClass('profile', 'full-field')} data-missing="profile"><span>نمط الكتابة</span>
            <select value={form.profileId} onChange={e => { setProfilePicked(true); set({ profileId: e.target.value }) }}>
              {!inheritedProfile && <option value="">اختر نمط الكتابة…</option>}
              {store.profiles.map(p => <option key={p.id} value={p.id}>{profileTitle(p)}</option>)}
            </select>
            {inheritedProfile
              ? <small className="field-note">{profilePicked
                  ? <>مختار يدويًا لهذه الجلسة. <button type="button" className="link-button" onClick={() => { setProfilePicked(false); set({ profileId: inheritedProfile.id }) }}>رجوع لنمط العلامة</button></>
                  : 'ده نمط العلامة الافتراضي — غيّره من القائمة وقت ما تحتاج.'}</small>
              : <small className="field-note">دي كل أنماط العلامة، وكلها متاحة. <Link className="link-button" to="/writing-profiles">أضف نمطًا</Link> لو محتاج.</small>}
          </label>
          <label className={fieldClass('brief', 'full-field')} data-missing="brief"><span>فكرة المحتوى أو الرسالة الأساسية <i className="req">*</i></span>
            <textarea rows={4} value={form.brief} onChange={e => set({ brief: e.target.value })} placeholder="عن أي شيء المنشور؟ اكتب الفكرة أو المناسبة." />
            <small className="field-note">
              {modelReady
                ? 'اكتب الفكرة كما تشرحها لزميل — يخرج النص جاهزًا للمراجعة.'
                : 'هذا السوق يُصاغ بقواعد المنصة حاليًا، ويُذكر ذلك على المنشور.'}
            </small>
          </label>
          <label className="field full-field other-notes">
            <span>تعليمات أخرى <small className="field-optional">اختياري</small></span>
            <textarea rows={2} maxLength={NOTES_MAX_CHARS} value={form.notes}
              onChange={e => set({ notes: e.target.value })}
              placeholder="أي تفاصيل تحب المحرك يلتزم بها في النص ده؟" />
            <small className="field-note">بتتبعت كطلب منك، وفي حدود قواعد هويتك وقيودها. {arabicDigits(form.notes.trim().length)} من {arabicDigits(NOTES_MAX_CHARS)} حرفًا.</small>
          </label>
        </div>
        <p className="gen-disclosure">
          <Info size={13} />
          <span>يُرسل الطلب وبيانات علامتك إلى خدمة الذكاء الاصطناعي لكتابة النص، ويُحفظ الناتج في مسوداتك.</span>
        </p>
        <div className="form-actions">
          <span className="muted-note">{gapLabels.length ? `ناقص: ${gapLabels.join('، ')}` : type?.shape}</span>
          <button className="button button-primary" disabled={busy} onClick={generate}>
            <PenLine size={16} /> {busy ? 'جارٍ التوليد…' : 'توليد المنشور'}
          </button>
        </div>
        {busy && <p className="muted-note" role="status">جارٍ كتابة النص… قد يستغرق حتى دقيقتين، والزر معطّل حتى يصل الرد.</p>}
        {error && <div className="inline-warn">{error}</div>}
        {!piece && warnings.length > 0 && <ul className="warn-list">
          {warnings.map(w => <li key={w}><TriangleAlert size={12} /> {w}</li>)}
        </ul>}
        <p className="muted-note studio-note">
          المصدر: نسخة الهوية الحالية ({store.versionName(store.activeVersion?.id)})، ونمط الكتابة، ومعجم السوق. الاعتماد قرارك.
        </p>
      </section>

      <section className="panel piece-panel">
        {failure && <div className="quota-block engine-fail" role="alert">
          <TriangleAlert size={22} />
          <strong>المحرك ما رجّعش نص</strong>
          <span>{failure}</span>
          <small>{piece
            ? 'النص اللي ظاهر اتبنى بقواعد التطبيق من مواد علامتك، مش من المحرك — راجعه قبل الاعتماد. اللي كتبته في الطلب زي ما هو، و«حاول تاني» بيبعت نفس الطلب من جديد.'
            : 'ما اتولدش نص، والمنشور اللي كان مفتوح زي ما هو. اللي كتبته في الطلب زي ما هو، و«حاول تاني» بيبعت نفس الطلب من جديد.'}</small>
          {!piece && <button type="button" className="button button-outline button-small" onClick={generate} disabled={busy}>
            <RefreshCw size={14} /> {busy ? 'جارٍ التوليد…' : 'حاول تاني'}
          </button>}
        </div>}
        {quotaHour && <div className="quota-block" role="alert">
          <Clock size={22} />
          <strong>حصة المحرك خلصت لهذا اليوم</strong>
          <span>تعود الساعة {quotaHour} بتوقيتك.</span>
          <small>{piece
            ? 'النص اللي ظاهر اتبنى بقواعد التطبيق من مواد علامتك، مش من المحرك — راجعه قبل الاعتماد. اللي كتبته في الطلب زي ما هو، وأول ما الحصة ترجع «حاول تاني» هيجيب نص المحرك.'
            : 'مفيش نص جديد اتحفظ. اللي كتبته في الطلب زي ما هو، وأول ما الحصة ترجع «حاول تاني» هيبعت نفس الطلب.'}</small>
          {!piece && <button type="button" className="button button-outline button-small" onClick={generate} disabled={busy}>
            <RefreshCw size={14} /> {busy ? 'جارٍ التوليد…' : 'حاول تاني'}
          </button>}
        </div>}
        <div className="empty-piece">
          <FileText size={22} />
          <strong>{pieceId ? 'المنشور غير موجود' : 'لا منشور بعد'}</strong>
          <span>{pieceId ? 'ربما حُذفت، أو أن الرابط لا يخص هذه المساحة.' : 'املأ الطلب ثم اضغط «توليد المنشور». يوصلك النص جاهز للمراجعة، ومعه نتيجة الفحص.'}</span>
        </div>
      </section>
    </div>}
    {execFor && <Modal title="طلب تنفيذ" onClose={() => setExecFor(null)} footer={<>
      <button className="button button-outline" onClick={() => setExecFor(null)}>إلغاء</button>
      <button className="button button-primary" disabled={!chosenLeft.canRequest} onClick={() => { store.requestExecution(execFor, execType); setExecFor(null) }}>تسجيل الطلب</button>
    </>}>
      <p className="muted-note">يُسجَّل الطلب من النص المعتمد، ويوصل للفريق في «طلبات التنفيذ». الباقة الحالية: {store.plan.label}.</p>
      <div className="field"><span>نوع التنفيذ</span>
        <div className="seg-control">
          {EXECUTION_TYPES.map(t => {
            const left = store.executionLeft(t.id)
            return <button key={t.id} type="button" className={`seg-option ${execType === t.id ? 'is-active' : ''}`} disabled={!left.canRequest}
              onClick={() => setExecType(t.id)}>{t.label}</button>
          })}
        </div>
      </div>
      <ul className="exec-allowance">
        {EXECUTION_TYPES.map(t => {
          const left = store.executionLeft(t.id)
          return <li key={t.id} className={left.canRequest ? '' : 'is-off'}>
            <span>{t.label}</span>
            <span>{left.limit === null
              ? 'مش ضمن الباقة'
              : left.limit === 'open'
                ? 'بلا حد'
                : `متبقي ${arabicDigits(left.remaining ?? 0)} من ${arabicDigits(left.limit)} هذا الشهر`}</span>
          </li>
        })}
      </ul>
    </Modal>}
  </div>
}
