import { t as tr, t, tf, num, getLang } from '../i18n'
import { useCallback, useEffect, useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { Badge } from '../components/ui/Badge'
import { SectionTitle } from '../components/ui/SectionTitle'
import { arabicDigits } from '../data/brand'
import { useBrandData } from './brand/store'
import { APP_PLANS, MANAGED_BADGE_LABEL, MANAGED_BADGE_NOTE, MANAGED_PLANS, planById } from './plan'
import { useSession } from '../lib/session'
import { useCaps } from './team/caps'
import { ApiError, apiCall, messageFor } from '../lib/api'

// طلب اشتراك بلا دفع إلكتروني: العميل بيطلب، الأدمن بيتواصل ويفعّل.
interface PlanRequestRow {
  id: string
  plan: string
  planLabel: string
  planPrice: string
  state: 'new' | 'contacted' | 'activated'
  note: string
  createdAt: string | null
  updatedAt: string | null
}

const planRequestStateLabel: Record<PlanRequestRow['state'], string> = {
  new: 'جديد',
  contacted: 'تم التواصل',
  activated: 'مفعّل',
}

const planRequestTone = (state: PlanRequestRow['state']) =>
  state === 'activated' ? 'success' as const : state === 'contacted' ? 'info' as const : 'warning' as const

// الشاشات اللي لسه مش مبنية: بتقول إنها قيد البناء وبس. مفيش أرقام ولا صفوف
// تجريبية ولا زرار بيدوس على الفاضي.
const BUILDING = ['projects', 'campaigns', 'analytics', 'integrations']

export function GenericPage({ title, path }: { title: string; path: string }) {
  const store = useBrandData()
  const { plan, usage } = store
  const session = useSession()
  const caps = useCaps()
  const workspaceId = session.activeWorkspace?.id ?? ''
  const [planRequest, setPlanRequest] = useState<PlanRequestRow | null>(null)
  const [requestBusy, setRequestBusy] = useState(false)
  const [requestError, setRequestError] = useState('')
  const isBilling = path.includes('billing')

  const designLeft = store.executionLeft('design')
  const motionLeft = store.executionLeft('motion')

  const requestPlan = async (planId: string) => {
    if (!session.token || !workspaceId) { setRequestError('محتاج تسجيل دخول عشان تبعت طلب الاشتراك.'); return }
    setRequestBusy(true); setRequestError('')
    try {
      const res = await apiCall<{ request: PlanRequestRow | null }>('/api/plan/request', { workspaceId, plan: planId, planLabel: planById(planId).label, planPrice: planById(planId).price }, { token: session.token })
      setPlanRequest(res.request ?? null)
      setRequestError('')
    } catch (err) {
      const api = err instanceof ApiError ? err : null
      setRequestError(api ? (api.status === 404 ? 'طلب الاشتراك محتاج نسخة الـworker الجديدة.' : api.message) : messageFor('unknown'))
    } finally {
      setRequestBusy(false)
    }
  }

  const loadPlanRequest = useCallback(async () => {
    if (!isBilling || !session.token || !workspaceId) return
    try {
      const res = await apiCall<{ request: PlanRequestRow | null }>('/api/plan/request/status', { workspaceId }, { token: session.token })
      setPlanRequest(res.request ?? null)
    } catch (err) {
      const api = err instanceof ApiError ? err : null
      // مسار لسه مش على الـworker: بنقولها بهدوء، والصفحة بتكمل شغلها.
      setRequestError(api && api.status === 404 ? 'طلب الاشتراك محتاج نسخة الـworker الجديدة.' : (api ? api.message : messageFor('unknown')))
    }
  }, [isBilling, session.token, workspaceId])
  useEffect(() => { void loadPlanRequest() }, [loadPlanRequest])

  // الباقة بتتغير من المدير بس: العضو بيشوف باقته من غير أزرار طلب.
  const planLocked = !caps.manager

  if (!isBilling) {
    const building = BUILDING.some(key => path.includes(key))
    return <div className="generic-page">
      <div className="welcome-row">
        <div>
          <div className="eyebrow"><SlidersHorizontal size={14} />{tr('مساحة العمل')}</div>
          <h1>{tr(title)}</h1>
          <p>{building ? t('هذه الشاشة قيد البناء.') : t('هذه الصفحة مش موجودة.')}</p>
        </div>
      </div>
      <section className="panel">
        <div className="tasks-empty" style={{ padding: '30px 8px', textAlign: 'center' }}>
          <SlidersHorizontal size={18} />
          <p style={{ margin: '8px 0 0' }}>{building ? t('لم تُبنَ هذه الشاشة بعد.') : t('الرابط ده مش تابع لشاشة في مساحة العمل.')}</p>
          <p className="muted-note" style={{ margin: '6px 0 0' }}>{building
            ? t('لا تُعرض هنا بيانات تجريبية. الشاشة بتظهر لما يبقى ليها بيانات حقيقية وراها.')
            : 'ارجع للرئيسية من القائمة، أو افتح الشاشة اللي تقصدها منها.'}</p>
        </div>
      </section>
    </div>
  }

  return <div className="generic-page">
    <div className="welcome-row">
      <div>
        <div className="eyebrow">{tr('مساحة العمل')}</div>
        <h1>{tr(title)}</h1>
        <p>{tr('تابع باقتك واستهلاك مساحة العمل والفواتير.')}</p>
      </div>
    </div>
    {planLocked && <div className="inline-warn">{tr('الباقة والاشتراك بيتغيروا من مدير المساحة. إنت شايف الباقة الحالية واستهلاكك بس.')}</div>}

    <div className="billing-cards">
      <div className="panel plan-card">
        <span className="muted-note">{tr('الباقة الحالية')}</span>
        <h2>{tr(plan.label)}{plan.managed && <span className="managed-badge">{tr(MANAGED_BADGE_LABEL)}</span>}</h2>
        <div className="plan-type-row"><Badge tone={plan.managed ? 'success' : 'neutral'}>{plan.managed ? t('منصة + تنفيذ') : t('منصة فقط')}</Badge><span>{tr(plan.price)}</span></div>
        {plan.managed && <p className="managed-note">{tr(MANAGED_BADGE_NOTE)}</p>}
        <ul className="plan-limits">
          <li><span>{tr('منشورات شهريًا')}</span><strong>{tr('بلا حد أعلى')}</strong></li>
          <li><span>{tr('طلبات تصميم')}</span><strong>{designLeft.limit === null ? t('مش ضمن الباقة') : designLeft.limit === 'open' ? t('بلا حد') : tf('{used} من {limit} هذا الشهر', { used: num(designLeft.used), limit: num(designLeft.limit) })}</strong></li>
          <li><span>{tr('مونتاج Reels')}</span><strong>{motionLeft.limit === null ? t('مش ضمن الباقة') : motionLeft.limit === 'open' ? t('بلا حد') : tf('{used} من {limit} هذا الشهر', { used: num(motionLeft.used), limit: num(motionLeft.limit) })}</strong></li>
          <li><span>{tr('النشر مع الفريق')}</span><strong>{plan.execution.publish === 'open' ? t('بلا حد') : t('مش ضمن الباقة')}</strong></li>
        </ul>
      </div>
      <div className="panel usage-card">
        <span className="muted-note">{tr('استهلاك الشهر الحالي')}</span>
        <h2>{tf('{n}٪', { n: num(usage.percentUsed) })}</h2>
        {usage.limit !== null && <div className="usage-track large"><i style={{ width: `${usage.percentUsed}%` }} /></div>}
        <p>{usage.limit === null
          ? tf('{n} منشور هذا الشهر، والباقة بلا حد أعلى.', { n: num(usage.used ?? 0) })
          : tf('{used} من {limit} منشور · متاح {pct}٪ حتى نهاية الشهر.', { used: num(usage.used), limit: num(usage.limit), pct: num(usage.percentAvailable) })}</p>
      </div>
    </div>

    {(planRequest || requestError) && <section className="panel plan-request-card">
      <SectionTitle title={tr('طلب الاشتراك')} subtitle={tr('الباقة مش بتتفعّل من هنا: الفريق بيراجع الطلب، بيبعت تعليمات الدفع، وبعد التحويل بيفعّل.')} />
      {requestError && <div className="inline-warn">{requestError}</div>}
      {planRequest && <div className="plan-request-rows">
        <div><span>{tr('الباقة المطلوبة')}</span><strong>{planRequest.planLabel || tr(planById(planRequest.plan).label)}</strong></div>
        <div><span>{tr('الحالة')}</span><Badge tone={planRequestTone(planRequest.state)}>{tr(planRequestStateLabel[planRequest.state])}</Badge></div>
        <div><span>{tr('اتطلب في')}</span><strong>{planRequest.createdAt ? new Date(planRequest.createdAt).toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'ar-EG-u-nu-arab', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}</strong></div>
      </div>}
      {planRequest?.note
        ? <div className="plan-request-note"><strong>{tr('تعليمات الدفع')}</strong><p>{planRequest.note}</p></div>
        : planRequest ? <p className="muted-note">{tr('تعليمات الدفع هتظهر هنا بعد ما الفريق يتواصل معاك.')}</p> : null}
    </section>}

    {plan.managed
      ? <section className="panel"><SectionTitle title={tr('تغيير الباقة')} subtitle={tr('باقتك من كتالوج «المنصة + تنفيذ كامل».')} /><p className="muted-note">{tr('الباقة دي بيديرها الفريق معاك: الترقية أو التغيير بيتظبط بالكلام معاهم، مش من هنا.')}</p></section>
      : <section className="panel"><SectionTitle title={tr('تغيير الباقة')} subtitle={tr('الباقة تحدد عدد المنشورات التي يمكن إنشاؤها كل شهر، وتُحسب من المنشورات الفعلية.')} />
        <div className="plan-choices">{APP_PLANS.map(p => <div className="plan-choice" key={p.id}>
          <strong>{tr(p.label)}</strong>
          <span>{tr('بلا حد أعلى للمنشورات')}</span>
          <span>{tr(p.price)}</span>
          <button className="button button-outline button-small" disabled={requestBusy || planLocked || p.id === plan.id} title={planLocked ? t('تغيير الباقة من مدير المساحة') : undefined} onClick={() => void requestPlan(p.id)}>{p.id === plan.id ? t('باقتك الحالية') : t('اطلب')}</button>
          <small className="plan-choice-note">{p.id === plan.id ? t('الباقة اللي إنت عليها دلوقتي.') : t('طلب بيروح للأدمن، وبيتفعّل بعد الدفع.')}</small>
        </div>)}</div>
      </section>}

    <section className="panel">
      <SectionTitle title={tr('المنصة + تنفيذ كامل')} subtitle={tr('الفريق بينفذ التصميم والمونتاج والنشر، وإنت بتعتمد. الطلب بيوصل للأدمن، وبعد التفعيل بيشتغل في حسابك.')} />
      <div className="plan-choices">
        {MANAGED_PLANS.map(p => <div className="plan-choice" key={p.id}>
          <strong>{tr(p.label)}</strong>
          <span>{p.execution.design
            ? tf(p.execution.motion ? 'طلب تصميم · مونتاج بلا حد شهري' : 'طلب تصميم · من غير مونتاج، بلا حد شهري', {})
            : t('نشر وإدارة مع الفريق · من غير تصميم أو مونتاج')}</span>
          <span>{tr(p.price)}</span>
          <button className="button button-outline button-small" disabled={requestBusy || planLocked || plan.id === p.id} title={planLocked ? t('تغيير الباقة من مدير المساحة') : undefined} onClick={() => void requestPlan(p.id)}>{plan.id === p.id ? t('باقتك الحالية') : t('اطلب')}</button>
          <small className="plan-choice-note">{plan.id === p.id ? t('الباقة اللي إنت عليها دلوقتي.') : t('طلب بيروح للأدمن، وبيتفعّل بعد الدفع.')}</small>
        </div>)}
      </div>
      <div className="form-actions">
        <span className="muted-note">{tr('الطلب بيروح للأدمن في «طلبات الاشتراك»، وبيرجعلك بتعليمات الدفع.')}</span>
        <button className="button button-primary" disabled={requestBusy || planLocked || plan.managed} title={planLocked ? t('تغيير الباقة من مدير المساحة') : undefined} onClick={() => void requestPlan(MANAGED_PLANS[0].id)}>{plan.managed ? t('إنت على باقة تنفيذ كامل') : t('اطلب باقة تنفيذ كامل')}</button>
      </div>
      {requestError && <div className="inline-warn">{requestError}</div>}
    </section>
  </div>
}
