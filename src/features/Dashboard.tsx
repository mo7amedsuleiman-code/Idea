import { ArrowDownLeft, CheckCircle2, Clock3, FileText, PenLine, Plus, ShieldCheck, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { StatCard } from '../components/ui/StatCard'
import { Badge } from '../components/ui/Badge'
import { SectionTitle } from '../components/ui/SectionTitle'
import { arabicDigits } from '../data/brand'
import { formatWhen, executionLabel, executionStateLabel } from '../data/content'
import { useBrandData } from './brand/store'
import { BrandProfileCard } from './brand/ProfileCard'

const count = (n: number) => (n === 0 ? '—' : arabicDigits(n))

const fieldCount = (n: number) => (n === 1 ? 'حقل واحد' : n === 2 ? 'حقلان' : `${arabicDigits(n)} حقول`)

const dayKey = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

export function Dashboard() {
  const store = useBrandData()
  // The plan's allowance is a number or null (a plan the catalogue leaves open),
  // and the numbers below are read off this one local so the two branches stay
  // typed apart.
  const plan = store.plan
  const usage = store.usage
  const limit = usage.limit
  const pieces = store.pieces

  const approved = pieces.filter(p => p.status === 'approved').length
  const drafts = pieces.filter(p => p.status === 'draft').length
  const review = pieces.filter(p => p.status === 'review').length

  // The chart counts real pieces per day for the last seven days. With nothing
  // stored it shows an empty state instead of a made-up curve.
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (6 - i))
    return d
  })
  const chartData = days.map(d => ({
    name: new Intl.DateTimeFormat('ar-EG', { weekday: 'short' }).format(d),
    value: pieces.filter(p => dayKey(p.createdAt) === dayKey(d.toISOString())).length,
  }))

  const dnaTabs = [
    { id: 'identity', label: 'الهوية والتموضع', ids: ['identity', 'positioning'] },
    { id: 'audience', label: 'الجمهور المستهدف', ids: ['audience'] },
    { id: 'voice', label: 'نبرة التواصل', ids: ['voice'] },
  ].map(tab => {
    const rows = store.fields.filter(f => tab.ids.includes(f.tab))
    const approvedRows = rows.filter(f => f.status === 'approved').length
    return { ...tab, done: approvedRows, total: rows.length }
  })

  const healthTone = store.pendingFields.length ? 'warning' : 'success'
  const healthLabel = store.pendingFields.length ? 'يحتاج اعتمادًا' : 'معتمد'

  // What needs attention: pieces waiting for review, and approved pieces whose
  // execution was requested and not yet reported back.
  const reviewTasks = pieces.filter(p => p.status === 'review')
  const executionTasks = pieces.filter(p => p.status === 'approved' && p.execution && p.execution.state !== 'delivered')
  const deliveredCount = pieces.filter(p => p.execution?.state === 'delivered').length
  const tasks = [...executionTasks, ...reviewTasks]

  return <div className="dashboard-page">
    <div className="welcome-row">
      <div>
        <div className="eyebrow"><Sparkles size={14} /> مساحة عملك</div>
        <h1>أهلاً بك{store.brandName ? `، مساحة عمل ${store.brandName}` : ''}</h1>
        <p>{pieces.length ? `آخر تحديث للمحتوى ${formatWhen(pieces[0].updatedAt)}.` : 'لا يوجد محتوى بعد — ابدأ من الاستوديو.'}</p>
      </div>
      <Link className="button button-primary" to="/content-studio"><Plus size={17} /> إنشاء محتوى جديد</Link>
    </div>

    <BrandProfileCard />

    <div className="stats-grid">
      <StatCard label="إجمالي المحتوى" value={count(pieces.length)} change={approved ? `${arabicDigits(approved)} معتمد` : 'لا شيء معتمد بعد'} icon={FileText} />
      <StatCard label="مسودات" value={count(drafts)} change={drafts ? 'قيد العمل' : 'لا مسودات'} icon={PenLine} tone="violet" />
      <StatCard label="بانتظار المراجعة" value={count(review)} change={review ? 'تحتاج قرارك' : 'كل المهام مكتملة'} icon={Clock3} tone="amber" />
      <StatCard label="معتمد" value={count(approved)} change={approved ? 'جاهز للنشر' : 'لم يُعتمد شيء بعد'} icon={ShieldCheck} tone="green" />
    </div>

    <section className="panel">
      <div className="panel-heading">
        <div>
          <h3>الباقة والاستهلاك</h3>
          <p>{plan.label} · {limit === null ? 'بلا حد أعلى للمنشورات' : `${arabicDigits(limit)} منشور شهريًا`}</p>
        </div>
        <Link className="text-button" to="/billing">تغيير الباقة <ArrowDownLeft size={15} /></Link>
      </div>
      <div className="chart-summary">
        <strong>{arabicDigits(usage.used)}</strong>
        <small>{limit === null ? 'منشور هذا الشهر' : `من ${arabicDigits(limit)} منشور هذا الشهر`}</small>
      </div>
      {limit !== null && <div className="usage-track large"><i style={{ width: `${usage.percentUsed}%` }} /></div>}
      <p className="muted-note">
        {usage.reached
          ? `وصلت إلى حد ${plan.label}. غيّر الباقة من صفحة الاشتراك لتكمل الشهر.`
          : limit === null
            ? 'باقتك بلا حد أعلى: كل منشور يُنشأ يُحسب في هذا الشهر.'
            : `متاح ${arabicDigits(usage.percentAvailable)}٪ · يتبقى ${arabicDigits(usage.remaining ?? 0)} منشور حتى نهاية الشهر.`}
      </p>
    </section>

    <div className="dashboard-grid">
      <section className="panel chart-panel">
        <div className="panel-heading">
          <div><h3>نشاط إنتاج المحتوى</h3><p>المنشورات التي أُنشئت في آخر سبعة أيام</p></div>
        </div>
        {pieces.length === 0
          ? <div className="empty-piece compact"><FileText size={20} /><strong>لا بيانات بعد</strong><span>سيظهر هنا ما تولّد فعليًا من الاستوديو.</span></div>
          : <>
            <div className="chart-summary"><strong>{arabicDigits(pieces.length)}</strong><small>منشور في المكتبة</small></div>
            <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 10, right: 10, left: -22, bottom: 0 }}><defs><linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--primary)" stopOpacity={0.18} /><stop offset="100%" stopColor="var(--primary)" stopOpacity={0.01} /></linearGradient></defs><CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'var(--subtle)', fontSize: 11 }} /><YAxis axisLine={false} tickLine={false} allowDecimals={false} domain={[0, (dataMax: number) => Math.max(1, dataMax)]} tick={{ fill: 'var(--subtle)', fontSize: 11 }} /><Tooltip contentStyle={{ border: '1px solid var(--border)', borderRadius: 10, fontFamily: 'inherit', fontSize: 12 }} /><Area type="monotone" dataKey="value" stroke="var(--primary)" strokeWidth={2.5} fill="url(#chartFill)" /></AreaChart></ResponsiveContainer></div>
          </>}
      </section>

      <section className="panel brand-health">
        <div className="panel-heading"><div><h3>حالة هوية العلامة</h3><p>{store.brandName} · {store.activeVersion?.label}</p></div></div>
        {store.fields.length === 0
          ? <p className="muted-note" style={{ paddingTop: 12 }}>ملف العلامة فاضي لسه. ابدأ جلسة اكتشاف، وبعد أول اعتماد هيظهر هنا مكتمل كام في المية.</p>
          : <div className="health-score">
            <div className="donut" style={{ background: `conic-gradient(var(--primary) 0 ${store.completion}%, var(--border) ${store.completion}% 100%)` }}>
              <div><strong>{arabicDigits(store.completion)}٪</strong><small>مكتمل</small></div>
            </div>
            <div className="health-copy">
              <Badge tone={healthTone}>{healthLabel}</Badge>
              <p>{store.pendingFields.length ? `${fieldCount(store.pendingFields.length)} معدّل بانتظار الاعتماد.` : 'لا تعديلات معلّقة على الهوية.'}</p>
            </div>
          </div>}
        {store.fields.length > 0 && <div className="health-list">
          {dnaTabs.map(tab => <div key={tab.id}>
            <span><i className={`health-dot ${tab.done === tab.total ? 'dot-green' : 'dot-amber'}`} /> {tab.label}</span>
            <strong>{tab.done === tab.total ? 'مكتمل' : `${arabicDigits(tab.done)}/${arabicDigits(tab.total)}`}</strong>
          </div>)}
        </div>}
        <Link className="text-button" to="/brand-intelligence">مراجعة ملف العلامة <ArrowDownLeft size={15} /></Link>
      </section>
    </div>

    <div className="lower-grid">
      <section className="panel activity-panel">
        <SectionTitle title="آخر الأنشطة" subtitle="من سجل الهوية والمحتوى" action={<Link className="text-button" to="/dna-versions">سجل الإصدارات <ArrowDownLeft size={15} /></Link>} />
        {store.audit.length === 0
          ? <p className="muted-note" style={{ paddingTop: 12 }}>لا نشاط مسجّل بعد.</p>
          : <div className="activity-list">{store.audit.slice(0, 4).map(entry => <div className="activity-row" key={entry.id}>
            <div className="activity-icon info"><CheckCircle2 size={17} /></div>
            <div className="activity-copy"><strong>{entry.action}</strong><p>{entry.target}</p></div>
            <time>{entry.at}</time>
          </div>)}</div>}
      </section>

      <section className="panel tasks-panel">
        <SectionTitle title="المهام المطلوبة" subtitle="أشياء تحتاج إلى انتباهك" action={<Badge tone={tasks.length ? 'warning' : 'success'}>{tasks.length ? `${arabicDigits(tasks.length)} بانتظار إجراء` : 'لا شيء'}</Badge>} />
        <div className="task-list">
          {tasks.map(p => <Link className="task-row" key={p.id} to={p.execution ? `/content-studio/${p.id}` : '/content-library'}>
            <span className="task-priority high" />
            <div><strong>{p.title || '—'}</strong><small>{p.typeLabel} · {p.profileName}{p.execution ? ` · طلب تنفيذ: ${executionLabel(p.execution.type)} · ${executionStateLabel[p.execution.state]}` : ''}</small></div>
            <Badge tone={p.execution ? 'info' : 'warning'}>{p.execution ? 'تنفيذ' : 'مراجعة'}</Badge>
          </Link>)}
          {store.pendingFields.length > 0 && <Link className="task-row" to="/brand-intelligence">
            <span className="task-priority medium" />
            <div><strong>اعتماد تعديلات الهوية</strong><small>{fieldCount(store.pendingFields.length)} معدّل · {store.activeVersion?.label}</small></div>
            <Badge tone="info">اعتماد</Badge>
          </Link>}
          {tasks.length === 0 && store.pendingFields.length === 0 && <p className="tasks-empty"><CheckCircle2 size={14} /> كل المهام مكتملة.</p>}
          {deliveredCount > 0 && <p className="muted-note" style={{ paddingTop: 10 }}>تم تسليم {arabicDigits(deliveredCount)} مخرجًا — الملفات في مكتبة المحتوى.</p>}
        </div>
      </section>
    </div>
  </div>
}
