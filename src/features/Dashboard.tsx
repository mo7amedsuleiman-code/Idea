import { t as tr, getLang, num, t, tf, useLang , tn } from '../i18n'
import { ArrowDownLeft, Check, CheckCircle2, Clock3, FileText, Pencil, PenLine, Plus, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { Badge } from '../components/ui/Badge'
import { SectionTitle } from '../components/ui/SectionTitle'
import { arabicDigits, dialectLabel } from '../data/brand'
import { formatWhen, executionLabel, executionStateText, isApproved } from '../data/content'
import { useBrandData } from './brand/store'
import { BrandProfileCard } from './brand/ProfileCard'
import { WelcomePopup } from './WelcomePopup'

const count = (n: number) => (n === 0 ? '—' : arabicDigits(n))

const fieldCount = (n: number) => (n === 1 ? t('حقل واحد') : n === 2 ? t('حقلان') : tf('{n} حقول', { n: num(n) }))

const dayKey = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

// قيمة حقل من الهوية، بالمعرّف الأول وبالاسم بعده — الهوية ممكن تكون اتكتبت
// من الاستوديو أو اتسحبت من ملف، والمعرّفات واحدة في الحالتين.
const fieldValue = (fields: { id: string; tab: string; label: string; value: string }[], id: string, tab: string, label: string) => {
  const row = fields.find(f => f.id === id) || fields.find(f => f.tab === tab && f.label.includes(label))
  return row?.value?.trim() || ''
}

export function Dashboard() {
  // تبديل اللغة بيعيد رسم الشاشة كلها.
  useLang()
  // رسالة الترحيب بتظهر مرة واحدة في الجلسة، فوق الشاشة، من غير ما توقف الشغل.

  const store = useBrandData()
  const plan = store.plan
  // الباقة المفعّلة بتيجي من السيرفر. من غيرها الكارت بيقول الحقيقة بدل ما
  // يعرض باقة البداية وحدها كأنه باقته.
  const planAssigned = store.planAssigned
  const usage = store.usage
  const limit = usage.limit
  const pieces = store.pieces

  const approved = pieces.filter(p => isApproved(p.status)).length
  const drafts = pieces.filter(p => p.status === 'draft' || p.status === 'idea').length
  const review = pieces.filter(p => p.status === 'review')
  const scheduled = pieces.filter(p => p.scheduledAt && p.status !== 'published').length
  const published = pieces.filter(p => p.status === 'published').length

  // الخمس خطوات: كل رقم فيها مقروء من الشغل المحفوظ، ومفيش رقم مزوّق.
  const steps = [
    { n: num(1), title: 'هوية العلامة', sub: 'النبرة والجمهور', to: '/brand-intelligence',
      state: store.fields.length ? (store.completion === 100 ? t('جاهزة') : tf('{n}٪ مكتملة', { n: num(store.completion) })) : t('لسه فاضية') },
    { n: num(2), title: 'الإنشاء', sub: 'منشورات ونصوص', to: '/content-studio',
      state: drafts ? tn(drafts, 'مسودة واحدة', '{n} مسودات') : t('مفيش مسودات') },
    { n: num(3), title: 'المراجعة', sub: 'قرارك قبل الاعتماد', to: '/approvals',
      state: review.length ? tf('{n} بانتظارك', { n: num(review.length) }) : t('مفيش حاجة') },
    { n: num(4), title: 'الاعتماد', sub: 'نصوص جاهزة للتنفيذ', to: '/approvals',
      state: approved ? tf('{n} معتمد', { n: num(approved) }) : t('مفيش معتمد') },
    { n: num(5), title: 'الجدولة', sub: 'متى تخرج', to: '/calendar',
      state: scheduled ? tf('{n} مجدول', { n: num(scheduled) }) : published ? tf('{n} منشور', { n: num(published) }) : t('مفيش مجدول') },
  ]

  // الشرائح اللي الشخص بيكتبها بنفسه (أو يقبلها من الاقتراح) بتتخزن كأسطر في
  // تاب الجمهور بمعرّف f-aud-seg-، مش في حقل «الجمهور المستهدف». البانر لازم
  // يقرا الاتنين: شريحة موجودة في التاب ما ينفعش تطلع «—» بره.
  const segmentNames = store.fields
    .filter(field => field.id.startsWith('f-aud-seg-') && field.label.trim())
    .map(field => field.label.trim())
  const audienceSummary = fieldValue(store.fields, 'f-audience', 'audience', 'الجمهور') || segmentNames.join(' · ')
  // نفس الحاجات اللي بتتبعت للمحرك في الطبقات بتظهر هنا كمان: القطاع ونمط
  // الكتابة ولهجة السوق. الفاضي بيقول «—» بدل ما يخترع قيمة.
  // نمط الكتابة الافتراضي: اللي بيطابق لهجة السوق، وإلا أول نمط معتمد — نفس
  // اللي الاستوديو بيفتح عليه.
  const marketCode = store.markets.find(market => market.id === store.workspaceMarketId)?.dialect ?? ''
  const activeProfile = store.profiles.find(profile => profile.status === 'approved' && profile.dialect === marketCode)
    ?? store.profiles.find(profile => profile.status === 'approved')
    ?? null
  const marketRow = store.markets.find(market => market.id === store.workspaceMarketId) ?? null
  const dnaRows = [
    { label: tr('القطاع'), value: fieldValue(store.fields, 'f-sector', 'identity', 'القطاع') },
    { label: tr('نبرة العلامة'), value: fieldValue(store.fields, 'f-tone', 'voice', 'نبرة') },
    { label: tr('الجمهور المستهدف'), value: audienceSummary },
    { label: tr('نمط الكتابة'), value: activeProfile?.name ?? '' },
    { label: tr('لهجة السوق'), value: marketRow ? `${tr(marketRow.name)} · ${tr(dialectLabel((marketRow.language as 'ar' | 'en') ?? 'ar', marketRow.dialect ?? ''))}` : '' },
    { label: tr('كلمات ممنوعة'), value: fieldValue(store.fields, 'f-banned', 'voice', 'ممنوعة') },
  ]

  // الرسم بيعُد القطع الحقيقية في آخر سبعة أيام. مفيش بيانات = حالة فاضية،
  // مش خط متخيَّل.
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (6 - i))
    return d
  })
  const chartData = days.map(d => ({
    name: new Intl.DateTimeFormat(getLang() === 'en' ? 'en-GB' : 'ar-EG', { weekday: 'short' }).format(d),
    value: pieces.filter(p => dayKey(p.createdAt) === dayKey(d.toISOString())).length,
  }))

  const reviewTasks = pieces.filter(p => p.status === 'review')
  const executionTasks = pieces.filter(p => isApproved(p.status) && p.execution && p.execution.state !== 'delivered')
  const deliveredCount = pieces.filter(p => p.execution?.state === 'delivered').length
  const tasks = [...executionTasks, ...reviewTasks]

  const headline = review.length
    ? tf(review.length === 1 ? '{n} قطعة في انتظارك.' : '{n} قطع في انتظارك.', { n: num(review.length) })
    : tr('مفيش حاجة في انتظارك.')

  return <div className="dashboard-page">
    <WelcomePopup />
    <div className="home-head">
      <div>
        <div className="eyebrow">{t('مساحة عملك')}</div>
        <h1>{headline}</h1>
        <p>{t('كل قطعة تُراجَع على هوية علامتك قبل أن تُعتمد.')}</p>
      </div>
      <Link className="button button-primary" to="/content-studio"><Plus size={17} />{t('إنشاء محتوى جديد')}</Link>
    </div>

    <section className="dna-hero">
      <div className="dna-hero-main">
        <div className="dna-top"><span>{t('هوية العلامة')}{store.brandName ? ` · ${tr(store.brandName)}` : ''}</span><Link className="dna-edit" to="/brand-intelligence"><Pencil size={13} />{t('تعديل')}</Link></div>
        <strong className="dna-score">{tf('{n}٪', { n: num(store.completion) })}</strong>
        <span className="dna-state">{store.fields.length ? (store.completion === 100 ? t('جاهزة للتوليد') : t('ناقصة')) : t('لسه مفيش حقول')}</span>
        <div className="dna-bar"><i style={{ width: `${store.completion}%` }} /></div>
        <div className="dna-actions">
          <Link className="button dna-button dna-button-solid" to="/content-studio">{t('ابدأ التوليد من الهوية')}</Link>
          <Link className="button dna-button dna-button-ghost" to="/brand-intelligence">{t('تعديل الهوية')}</Link>
        </div>
      </div>
      <dl className="dna-facts">
        {dnaRows.map(row => <div key={tr(row.label)}>
          <dt>{tr(row.label)}</dt>
          <dd>{row.value || '—'}</dd>
        </div>)}
      </dl>
    </section>

    <div className="home-steps">
      {steps.map(step => <Link className="home-step" key={step.n} to={step.to}>
        <span className="home-step-n">{step.n}</span>
        <h4>{tr(step.title)}</h4>
        <p>{tr(step.sub)}</p>
        <span className="home-step-state">{step.state}</span>
      </Link>)}
    </div>

    <div className="home-main">
      <section className="panel review-panel">
        <div className="panel-heading">
          <div><h3>{t('المراجعة والاعتماد')}</h3><p>{t('قطع محتاجة قرارك قبل ما تخرج')}</p></div>
          <Link className="text-button" to="/approvals">{t('كل المراجعات')}<ArrowDownLeft size={15} /></Link>
        </div>
        {review.length === 0
          ? <div className="empty-piece compact"><ShieldCheck size={20} /><strong>{t('مفيش حاجة بانتظار قرارك')}</strong><span>{t('أي قطعة تتبعت للمراجعة تظهر هنا بزرار تعديل واعتماد.')}</span></div>
          : <div className="review-list">{review.slice(0, 5).map(p => <div className="review-row" key={p.id}>
            <span className="review-platform">{tr(p.channels?.[0] || p.channelLabel || p.typeLabel || '')}</span>
            <div className="review-copy">
              <strong title={p.title || undefined}>{p.title || '—'}</strong>
              <small>{tr(p.typeLabel ?? '')} · {tr(p.profileName ?? '')}{p.scheduledAt ? ` · ${t('مجدول')} ${formatWhen(p.scheduledAt)}` : ` · ${formatWhen(p.updatedAt)}`}</small>
            </div>
            <Link className="button button-outline button-small" to={`/content-studio/${p.id}`}><PenLine size={14} />{t('تعديل')}</Link>
            <button className="button button-primary button-small" onClick={() => store.approvePiece(p.id)}><Check size={14} />{t('اعتماد')}</button>
          </div>)}</div>}
      </section>

      <section className="panel tasks-panel">
        <SectionTitle title={t('المهام المطلوبة')} subtitle={t('أشياء تحتاج إلى انتباهك')} action={<Badge tone={tasks.length ? 'warning' : 'success'}>{tasks.length ? tf('{n} بانتظار إجراء', { n: num(tasks.length) }) : t('لا شيء')}</Badge>} />
        <div className="task-list">
          {tasks.map(p => <Link className="task-row" key={p.id} to={p.execution ? `/content-studio/${p.id}` : '/content-library'}>
            <span className="task-priority high" />
            <div><strong>{p.title || '—'}</strong><small>{tr(p.typeLabel ?? '')} · {tr(p.profileName ?? '')}{p.execution ? ` · طلب تنفيذ: ${executionLabel(p.execution.type)} · ${executionStateText(p.execution)}` : ''}</small></div>
            <Badge tone={p.execution ? 'info' : 'warning'}>{p.execution ? t('تنفيذ') : t('مراجعة')}</Badge>
          </Link>)}
          {store.pendingFields.length > 0 && <Link className="task-row" to="/brand-intelligence">
            <span className="task-priority medium" />
            <div><strong>{t('اعتماد تعديلات الهوية')}</strong><small>{store.pendingFields.length === 1 ? tf('حقل واحد معدّل · {v}', { v: tr(store.versionName(store.activeVersion?.id)) }) : tf('{n} حقول معدّلة · {v}', { n: num(store.pendingFields.length), v: tr(store.versionName(store.activeVersion?.id)) })}</small></div>
            <Badge tone="info">{t('اعتماد')}</Badge>
          </Link>}
          {tasks.length === 0 && store.pendingFields.length === 0 && <p className="tasks-empty"><CheckCircle2 size={14} />{t('كل المهام مكتملة.')}</p>}
          {deliveredCount > 0 && <p className="muted-note" style={{ paddingTop: 10 }}>{tf('تم تسليم {n} مخرجًا — الملفات في مكتبة المحتوى.', { n: num(deliveredCount) })}</p>}
        </div>
      </section>

    </div>

    <div className="home-lower">
      <section className="panel chart-panel">
        <div className="panel-heading">
          <div><h3>{t('نشاط إنتاج المحتوى')}</h3><p>{t('المنشورات التي أُنشئت في آخر سبعة أيام')}</p></div>
        </div>
        {pieces.length === 0
          ? <div className="empty-piece compact"><FileText size={20} /><strong>{t('لا بيانات بعد')}</strong><span>{t('سيظهر هنا ما تولّد فعليًا من الاستوديو.')}</span></div>
          : <>
            <div className="chart-summary"><strong>{arabicDigits(pieces.length)}</strong><small>{t('منشور في المكتبة')}</small></div>
            <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 10, right: 10, left: -22, bottom: 0 }}><defs><linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--primary)" stopOpacity={0.18} /><stop offset="100%" stopColor="var(--primary)" stopOpacity={0.01} /></linearGradient></defs><CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'var(--subtle)', fontSize: 11 }} /><YAxis axisLine={false} tickLine={false} allowDecimals={false} domain={[0, (dataMax: number) => Math.max(1, dataMax)]} tick={{ fill: 'var(--subtle)', fontSize: 11 }} /><Tooltip contentStyle={{ border: '1px solid var(--border)', borderRadius: 10, fontFamily: 'inherit', fontSize: 12 }} /><Area type="monotone" dataKey="value" stroke="var(--primary)" strokeWidth={2.5} fill="url(#chartFill)" /></AreaChart></ResponsiveContainer></div>
          </>}
      </section>

      {/* الباقات اتشالت من واجهة العميل بقرار المالك لحد ما تتحدد الصيغة
          الجديدة. السطر ده واخد مكان الكارت: مفيش سعر، مفيش اسم باقة، ومفيش
          وعد بميعاد. الشغل نفسه شغال، ومفيش حد على عدد المنشورات. */}
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>{t('الباقات')}</h3>
            <p>{t('الباقات قيد التحديث')}</p>
          </div>
        </div>
        <p className="muted-note">{t('الباقات القديمة اتشالت وبنجهّز صيغة جديدة، وترجع هنا لما تتحدد. الشغل في مساحتك شغال زي ما هو، ومفيش حد على عدد المنشورات.')}</p>
      </section>
    </div>

    <div className="home-lower">
      <section className="panel activity-panel">
        <SectionTitle title={t('آخر الأنشطة')} subtitle={t('من سجل الهوية والمحتوى')} action={<Link className="text-button" to="/dna-versions">{t('نسخ الهوية')}<ArrowDownLeft size={15} /></Link>} />
        {store.audit.length === 0
          ? <p className="muted-note" style={{ paddingTop: 12 }}>{t('لا نشاط مسجّل بعد.')}</p>
          : <div className="activity-list">{store.audit.slice(0, 4).map(entry => <div className="activity-row" key={entry.id}>
            <div className="activity-icon info"><CheckCircle2 size={17} /></div>
            <div className="activity-copy"><strong>{entry.action}</strong><p>{store.versionNameByLabel(entry.target)}</p></div>
            <time>{entry.at}</time>
          </div>)}</div>}
      </section>
      <div className="home-profile"><BrandProfileCard /></div>
    </div>

    <p className="muted-note" style={{ display: 'flex', alignItems: 'center', gap: 6, paddingTop: 4 }}>
      <Clock3 size={13} /> {pieces.length ? tf('آخر تحديث للمحتوى {when}.', { when: formatWhen(pieces[0].updatedAt) }) : t('لا يوجد محتوى بعد — ابدأ من الاستوديو.')}
    </p>
  </div>
}
