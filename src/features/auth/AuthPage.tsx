import { PRODUCT, productTitle } from '../../data/product'
// /auth — the real account screen, built on the .pub-auth styles that were
// ported from the approved mockup (public.css), so it is the same product as
// the landing page and the dashboard, not a second design.
//
// Two tabs: a new account (email, password, invite code, workspace name) and a
// sign-in (email, password). The password is turned into the PBKDF2 digest in
// this browser before anything is sent — see lib/secret.ts — which takes a
// moment on a phone, so the button says what it is doing while it happens.

import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, ShieldAlert, Sparkles } from 'lucide-react'
import { BrandMark } from '../../components/BrandMark'
import { ApiError, apiCall, toApiError } from '../../lib/api'
import { deriveSecret, hasWebCrypto, normalizeEmail } from '../../lib/secret'
import { useSession } from '../../lib/session'
import { ALL_PLANS } from '../plan'
import { RecoveryCodes } from './RecoveryCodes'
import '../../styles/public.css'

type Mode = 'signup' | 'signin'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
// كوبي العمود الداكن: نفس الجملة على الديسكتوب (العمود الكامل) والموبايل (سطرين بس).
const BRAND_HEAD = 'هوية علامتك ومحتواك، جاهزين وقت ما تكون'
const BRAND_SUB = 'سجّل دخولك وكمّل شغلك من أي جهاز — كل تعديلاتك ومساحات عملك محفوظة ومتاحة في لحظتها'

const MIN_PASSWORD = 8

// Only a path on this site is a destination; anything else falls back to the
// dashboard, so a crafted ?returnTo= cannot walk someone off the site.
function safeReturn(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/dashboard'
  if (value.startsWith('/auth')) return '/dashboard'
  return value
}

export function AuthPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { signedIn, signIn, signUp } = useSession()
  const returnTo = safeReturn(params.get('returnTo'))

  const [mode, setMode] = useState<Mode>(params.get('tab') === 'signin' ? 'signin' : 'signup')
  // الباقة اللي جاي بيها من اللاندنج: بتتكتب في الحساب الجديد بدل ما تتوه.
  const chosenPlan = (() => {
    const id = params.get('plan')
    return id ? ALL_PLANS.find(candidate => candidate.id === id) ?? null : null
  })()
  const [planNote, setPlanNote] = useState('')
  const goToBilling = !!chosenPlan
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [invite, setInvite] = useState('')
  const [workspaceName, setWorkspaceName] = useState('')
  // رقم اختياري بس بنطلبه: بصيغة E.164، وكود الدولة الافتراضي +966.
  const [phone, setPhone] = useState('+966')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [field, setField] = useState<string | null>(null)
  const [codes, setCodes] = useState<string[] | null>(null)
  // The worker says whether signup is invite-gated right now (SIGNUP_MODE).
  // Until it answers, and if it never does, the field stays: that is the safe
  // default, because the server rejects an account without a valid code.
  const [inviteRequired, setInviteRequired] = useState(true)
  // استرجاع كلمة المرور: بريد + كود استرجاع من العشرة + كلمة مرور جديدة.
  const [resetOpen, setResetOpen] = useState(false)
  const [recoveryCode, setRecoveryCode] = useState('')
  const [resetDone, setResetDone] = useState(false)

  useEffect(() => {
    document.title = productTitle('الحساب')
    return () => { document.title = PRODUCT.title }
  }, [])

  useEffect(() => {
    let alive = true
    apiCall<{ signup?: string }>('/api/health', undefined, { method: 'GET', timeoutMs: 8000 })
      .then(health => { if (alive && typeof health.signup === 'string') setInviteRequired(health.signup !== 'open') })
      .catch(() => { /* the field stays; the server still decides */ })
    return () => { alive = false }
  }, [])

  // Already signed in: this screen has nothing to offer.
  useEffect(() => {
    if (signedIn && !codes) navigate(goToBilling ? '/billing' : returnTo, { replace: true })
  }, [signedIn, codes, returnTo, navigate, goToBilling])

  // The tab lives in the URL too, so a refresh or a shared link keeps the tab
  // the person was on, and the back button steps between the two.
  const switchMode = (next: Mode) => {
    setMode(next)
    setError(null)
    setField(null)
    const q = new URLSearchParams(params)
    q.set('tab', next)
    setParams(q, { replace: true })
  }

  const fail = (code: string, message: string, where?: string) => {
    setError(new ApiError(code, message, 0))
    setField(where ?? null)
  }

  const submitReset = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    setError(null)
    setField(null)
    const mail = normalizeEmail(email)
    if (!EMAIL.test(mail)) return fail('bad_email', 'صيغة البريد الإلكتروني غير صحيحة.', 'email')
    if (!recoveryCode.trim()) return fail('bad_recovery_code', 'اكتب كود الاسترجاع.', 'recovery')
    if (password.length < MIN_PASSWORD) return fail('short_password', `كلمة المرور ${MIN_PASSWORD} حروف على الأقل.`, 'password')
    setBusy(true)
    try {
      const secret = await deriveSecret(password, mail)
      await apiCall('/api/auth/reset', { email: mail, code: recoveryCode.trim().toUpperCase(), secret })
      setResetDone(true)
      setResetOpen(false)
      setPassword('')
      setRecoveryCode('')
      switchMode('signin')
    } catch (err) {
      const api = toApiError(err)
      setError(api)
      if (api.code === 'bad_recovery_code') setField('recovery')
      if (api.code === 'bad_reset') setField('recovery')
    } finally {
      setBusy(false)
    }
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    setError(null)
    setField(null)

    const mail = normalizeEmail(email)
    if (!EMAIL.test(mail)) return fail('bad_email', 'صيغة البريد الإلكتروني غير صحيحة.', 'email')
    if (password.length < MIN_PASSWORD) return fail('short_password', `كلمة المرور ${MIN_PASSWORD} حروف على الأقل.`, 'password')
    if (mode === 'signup') {
      if (inviteRequired && !invite.trim()) return fail('invite_required', 'التسجيل بالدعوة حاليًا. اكتب كود الدعوة.', 'invite')
      if (!workspaceName.trim()) return fail('bad_workspace_name', 'اكتب اسم مساحة العمل.', 'workspace')
      const digits = phone.replace(/[\s\-()]/g, '')
      if (!digits || digits === '+') return fail('phone_required', 'رقم التليفون مطلوب — بنتواصل بيه على واتساب في أمور الحساب والاشتراك.', 'phone')
      if (!/^\+[1-9][0-9]{7,14}$/.test(digits)) return fail('bad_phone', 'رقم التليفون مش مظبوط. اكتبه بكود الدولة، مثال +966501234567.', 'phone')
      if (!hasWebCrypto()) return fail('bad_secret', 'المتصفح هذا لا يدعم تشفير كلمة المرور. افتح الصفحة على اتصال آمن أو من متصفح آخر.')
    }

    setBusy(true)
    try {
      if (mode === 'signin') {
        await signIn(mail, password)
        navigate(returnTo, { replace: true })
        return
      }
      const result = await signUp({ email: mail, password, inviteCode: invite, workspaceName, phone: phone.replace(/[\s\-()]/g, ''), plan: chosenPlan?.id, planLabel: chosenPlan?.label, planPrice: chosenPlan?.price })
      // الأكواد بتتسجّل قبل أي انتظار: فيه effect بيدخل على طول لما الجلسة تبقى
      // موجودة، فلو استنينا الطلب الأول كانت شاشة الأكواد هتتخطى.
      if (result.recoveryCodes.length) setCodes(result.recoveryCodes)
      // الحساب بيفتح على «باقة البداية» دايمًا. الباقة اللي اختارها في اللاندنج
      // بتروح طلب للأدمن (السيرفر بيسجّله وقت التسجيل)، ومبتتفعّلش غير بعد الدفع.
      if (chosenPlan) {
        if (!result.planRequest) {
          // سيرفر قديم مش بيسجّل الطلب وقت التسجيل: بنسجّله هنا بدل ما يضيع.
          try {
            await apiCall('/api/plan/request', {
              workspaceId: result.workspace?.id ?? '',
              plan: chosenPlan.id,
              planLabel: chosenPlan.label,
              planPrice: chosenPlan.price,
            }, { token: result.token })
            setPlanNote(`حسابك فتح على «باقة البداية». طلب «${chosenPlan.label}» وصل للأدمن، وهيتواصل معاك بتعليمات الدفع.`)
          } catch {
            setPlanNote(`حسابك فتح على «باقة البداية». طلب «${chosenPlan.label}» ما وصلش — اطلبه من «الاشتراك والاستهلاك» بعد ما تدخل.`)
          }
        } else {
          setPlanNote(`حسابك فتح على «باقة البداية». طلب «${chosenPlan.label}» وصل للأدمن، وهيتواصل معاك بتعليمات الدفع.`)
        }
      }
      // No codes in the answer would leave an empty screen; go in instead.
      if (!result.recoveryCodes.length) navigate(chosenPlan ? '/billing' : returnTo, { replace: true })
    } catch (err) {
      const api = toApiError(err)
      setError(api)
      if (api.code === 'email_taken') setField('email')
      if (api.code === 'bad_credentials') setField('password')
      if (api.code.startsWith('invite_')) setField('invite')
    } finally {
      setBusy(false)
    }
  }

  return <div className="pub-page pub-auth">
    <div className="pub-form-side">
      <div className="pub-mobile-top">
        <Link className="pub-mobile-brand" to="/" aria-label={`${PRODUCT.name} — الصفحة الرئيسية`}>
          <span className="pub-logo"><BrandMark size={32} stroke={2.4} arm={8} /></span>
          <span className="pub-brand-copy"><strong>{PRODUCT.name}</strong></span>
        </Link>
        <p className="pub-mobile-head">{BRAND_HEAD}</p>
      </div>

      <div className="pub-card">
        <Link className="pub-auth-back" to="/"><ArrowRight size={14} /> العودة إلى الصفحة الرئيسية</Link>
        {codes
          ? <RecoveryCodes codes={codes} email={normalizeEmail(email)} onDone={() => navigate(goToBilling ? '/billing' : returnTo, { replace: true })} />
          : <>
            <div className="pub-tabs" role="tablist" aria-label="إنشاء حساب أو تسجيل الدخول">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                className={mode === 'signup' ? 'pub-tab active' : 'pub-tab'}
                onClick={() => switchMode('signup')}
              >إنشاء حساب</button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                className={mode === 'signin' ? 'pub-tab active' : 'pub-tab'}
                onClick={() => switchMode('signin')}
              >تسجيل الدخول</button>
            </div>

            <h1>{mode === 'signup' ? 'محتوى علامتك بلهجتها، لا بلهجةٍ أخرى' : 'ادخل إلى مساحة عملك'}</h1>
            <p className="pub-sub">
              {mode === 'signup'
                ? 'هوية علامتك مرة واحدة، وكل نص بعدها بضغطة واحدة: من Brief إلى Caption.'
                : 'بالبريد الإلكتروني وكلمة المرور اللذين أنشأت بهما الحساب.'}
            </p>

            {resetDone && <p className="pub-field-hint" role="status">تم تغيير كلمة المرور. سجّل الدخول بكلمة المرور الجديدة.</p>}

            {resetOpen ? <form onSubmit={submitReset} noValidate>
              <p className="pub-sub">اكتب بريدك، وكود استرجاع واحد من العشرة التي ظهرت عند إنشاء الحساب، وكلمة مرور جديدة. الكود يُستهلك مرة واحدة، والباقي يبقى صالحًا.</p>
              <div className={field === 'email' ? 'pub-field is-error' : 'pub-field'}>
                <span className="pub-field-label">البريد الإلكتروني</span>
                <input type="email" dir="auto" inputMode="email" autoComplete="email" aria-label="البريد الإلكتروني" placeholder="بريدك الإلكتروني" value={email} onChange={e => setEmail(e.target.value)} />
              </div>
              <div className={field === 'recovery' ? 'pub-field is-error' : 'pub-field'}>
                <span className="pub-field-label">كود الاسترجاع</span>
                <input type="text" dir="ltr" autoComplete="off" aria-label="كود الاسترجاع" placeholder="XXXX-XXXX" value={recoveryCode} onChange={e => setRecoveryCode(e.target.value)} />
              </div>
              <div className={field === 'password' ? 'pub-field is-error' : 'pub-field'}>
                <span className="pub-field-label">كلمة المرور الجديدة</span>
                <input type={showPassword ? 'text' : 'password'} dir="ltr" autoComplete="new-password" aria-label="كلمة المرور الجديدة" value={password} onChange={e => setPassword(e.target.value)} />
                <span className="pub-field-hint">{MIN_PASSWORD} حروف على الأقل، وتُشفّر في متصفحك قبل الإرسال.</span>
              </div>
              {error && <p className="pub-error" role="alert">{error.message}</p>}
              <button className="pub-submit" type="submit" disabled={busy}>{busy ? 'جارٍ التغيير…' : 'تغيير كلمة المرور'}</button>
              <button type="button" className="pub-link-button" onClick={() => { setResetOpen(false); setError(null); setField(null) }}>رجوع لتسجيل الدخول</button>
            </form> : <form onSubmit={submit} noValidate>
              <div className={field === 'email' ? 'pub-field is-error' : 'pub-field'}>
                <span className="pub-field-label">البريد الإلكتروني</span>
                <input
                  type="email"
                  dir="auto"
                  inputMode="email"
                  autoComplete="email"
                  aria-label="البريد الإلكتروني"
                  placeholder="بريدك الإلكتروني"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
              </div>

              <div className={field === 'password' ? 'pub-field is-error' : 'pub-field'}>
                <span className="pub-field-label">كلمة المرور</span>
                <span className="pub-input-wrap">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    aria-label="كلمة المرور"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="pub-eye"
                    aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    onClick={() => setShowPassword(v => !v)}
                  >{showPassword ? <EyeOff size={15} /> : <Eye size={15} />}</button>
                </span>
                {mode === 'signup' && <span className="pub-field-hint">{MIN_PASSWORD} حروف على الأقل، وتُشفّر في متصفحك قبل الإرسال.</span>}
                {mode === 'signin' && <button type="button" className="pub-link-button" onClick={() => { setResetOpen(true); setError(null); setField(null) }}>نسيت كلمة المرور؟</button>}
              </div>

              {mode === 'signup' && inviteRequired && <div className={field === 'invite' ? 'pub-field is-error' : 'pub-field'}>
                <span className="pub-field-label">كود الدعوة</span>
                <input
                  type="text"
                  dir="auto"
                  autoComplete="off"
                  aria-label="كود الدعوة"
                  placeholder="كود الدعوة"
                  value={invite}
                  onChange={e => setInvite(e.target.value)}
                />
                <span className="pub-field-hint">التسجيل بالدعوة حاليًا. الكود يصل من إدارة المنصة.</span>
              </div>}

              {mode === 'signup' && <div className={field === 'workspace' ? 'pub-field is-error' : 'pub-field'}>
                <span className="pub-field-label">اسم مساحة العمل</span>
                <input
                  type="text"
                  aria-label="اسم مساحة العمل"
                  placeholder="مساحة علامتي"
                  value={workspaceName}
                  onChange={e => setWorkspaceName(e.target.value)}
                />
                <span className="pub-field-hint">يظهر في أعلى مساحة العمل، ويمكن تغييره بعدين.</span>
              </div>}

              {mode === 'signup' && <div className={field === 'phone' ? 'pub-field is-error' : 'pub-field'}>
                <span className="pub-field-label">رقم التليفون</span>
                <input
                  type="tel"
                  dir="ltr"
                  autoComplete="tel"
                  aria-label="رقم التليفون"
                  placeholder="+966501234567"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                />
                <span className="pub-field-hint">بكود الدولة. رقم التواصل الرسمي — بنبعت عليه أمور الحساب والاشتراك على واتساب.</span>
              </div>}

              {mode === 'signup' && (planNote || chosenPlan) && <p className="pub-plan-note" role="status">
                {planNote || (chosenPlan
                  ? `الباقة اللي اخترتها: «${chosenPlan.label}». الحساب بيفتح على «باقة البداية»، والطلب بيروح للأدمن وبيتفعّل بعد الدفع.`
                  : '')}
              </p>}

              {error && <div className="pub-alert" role="alert">
                <ShieldAlert size={15} />
                <span>{error.message}</span>
              </div>}

              <button type="submit" className="pub-submit" disabled={busy}>
                {busy
                  ? (mode === 'signup' ? 'جارٍ إنشاء الحساب…' : 'جارٍ الدخول…')
                  : (mode === 'signup' ? 'افتح الحساب' : 'دخول')}
                {!busy && <ArrowLeft size={16} />}
              </button>
            </form>}

            <p className="pub-switch">
              {mode === 'signup'
                ? <>لديك حساب بالفعل؟ <button type="button" onClick={() => switchMode('signin')}>سجّل الدخول</button></>
                : <>ليس لديك حساب؟ <button type="button" onClick={() => switchMode('signup')}>أنشئ حسابًا</button></>}
            </p>

            <div className="pub-next">
              <span className="pub-next-title">ما يفعله الحساب</span>
              <ol>
                <li><b>١</b> مساحة عمل باسم علامتك، تعود إليها من أي جهاز.</li>
                <li><b>٢</b> عشر أكواد استرجاع بدل بريد التأكيد.</li>
                <li><b>٣</b> النسخة المحلية تبقى تعمل إن انقطع الاتصال.</li>
              </ol>
            </div>
          </>}
      </div>
    </div>

    <aside className="pub-aside">
      <Link className="pub-aside-brand" to="/" aria-label={`${PRODUCT.name} — الصفحة الرئيسية`}>
        <span className="pub-logo"><BrandMark size={34} stroke={2.4} arm={8} /></span>
        <span className="pub-brand-copy"><strong>{PRODUCT.name}</strong><small>{PRODUCT.tagline}</small></span>
      </Link>

      <div className="pub-aside-main">
        <h2>{BRAND_HEAD}</h2>
        <p>{BRAND_SUB}</p>
        <ul className="pub-points">
          <li><i><Check size={12} strokeWidth={3} /></i> اسم مساحة العمل وعلامتك محفوظة باسم حسابك</li>
          <li><i><Check size={12} strokeWidth={3} /></i> أكواد استرجاع بدل بريد التأكيد</li>
          <li><i><Check size={12} strokeWidth={3} /></i> كلمة المرور تُشفّر في متصفحك ولا تُرسل كما هي</li>
        </ul>
      </div>

      <div className="pub-aside-foot">
        <span className="pub-eyebrow" style={{ background: 'rgba(255,255,255,.1)', color: 'var(--nav-text)' }}>
          <Sparkles size={12} /> التسجيل بالدعوة حاليًا
        </span>
      </div>
    </aside>
  </div>
}
