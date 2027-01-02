import { t as tr, t, useLang } from '../../i18n'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useSession } from '../../lib/session'
import { readStoredProfile } from '../../features/brand/profile'
import { MANAGED_BADGE_LABEL, MANAGED_BADGE_NOTE, isManagedPlan, planById } from '../../features/plan'
import { readActivePlan, readStoredPlanId } from '../../features/content/persist'
import { Bell, ChevronDown, CircleHelp, FileText, Menu, Plus, Search, UserRound, X, Building2 } from 'lucide-react'
import { navGroups, primaryItems } from '../../data/navigation'
import { loadStore } from '../../features/content/persist'
import { flushPending } from '../../lib/sync'
import { PRODUCT } from '../../data/product'

export function Header({onMenu}:{onMenu:()=>void}) {
  // اللغة: التبديل بيعيد رسم الهيدر والزرار نفسه.
  const { lang, setLang } = useLang()
  const [searchOpen,setSearchOpen]=useState(false)
  const [noticeOpen,setNoticeOpen]=useState(false)
  const [profileOpen,setProfileOpen]=useState(false)
  // An item that has no screen yet says so inside the app, in the same voice as
  // everything else — never a browser alert.
  const navigate=useNavigate()
  const location=useLocation()
  // The account, when there is one. With no session the block keeps exactly
  // what it showed before accounts existed.
  const {signedIn,user,workspaces,activeWorkspace,setActiveWorkspace,signOut,createWorkspace}=useSession()
  // «أضف براند»: مساحة عمل جديدة للحساب نفسه، بمستند فاضي. البراند الجديد
  // بيبقى المفتوح، والمبدّل اللي فوق بيعرض الاتنين بعده.
  const [addBrandOpen,setAddBrandOpen]=useState(false)
  const [brandName,setBrandName]=useState('')
  const [brandBusy,setBrandBusy]=useState(false)
  const [brandError,setBrandError]=useState('')
  const submitBrand=async()=>{
    if(brandBusy) return
    setBrandBusy(true); setBrandError('')
    // الحفظ المعلّق بيترفع قبل التحويل، فمستند البراند الحالي ما يضيعش.
    try { await flushPending() } catch { /* الشبكة: الكاش المحلي اتكتب */ }
    const result=await createWorkspace(brandName.trim()||'براند جديد')
    setBrandBusy(false)
    if('error' in result){ setBrandError(result.error); return }
    setAddBrandOpen(false); setBrandName(''); navigate('/dashboard')
  }
  const [switchOpen,setSwitchOpen]=useState(false)
  const accountEmail=signedIn?user?.email??null:null
  const accountWorkspace=signedIn?(activeWorkspace?.name||workspaces[0]?.name||'مساحة العمل'):null
  const initial=(signedIn?(user?.name?.trim()||user?.email||'م'):'م').trim().charAt(0)
  const workspaceName=accountWorkspace??'مساحتي'
  // The brand's own logo, when the workspace has one. The header sits outside
  // the data provider, so it reads the saved profile and listens for changes.
  const [logo,setLogo]=useState<string|undefined>(()=>readStoredProfile().logo)
  useEffect(()=>{const sync=()=>setLogo(readStoredProfile().logo);window.addEventListener('siyaq:profile',sync);return()=>window.removeEventListener('siyaq:profile',sync)},[])
  // شارة «تنفيذ كامل» جانب اسم الحساب لما تكون الباقة من كتالوج التنفيذ الكامل.
  // البحث في الهيدر بيدوّر في حاجتين موجودين فعلًا: شاشات المساحة، والقطع
  // المحفوظة في مساحة العمل. مفيش نتائج مصطنعة ولا اقتراحات متخيَّلة.
  const [q,setQ]=useState('')
  const query=q.trim()
  const screens=[...primaryItems,...navGroups.flatMap(g=>g.items)]
  const screenHits=query?screens.filter(s=>s.label.includes(query)).slice(0,5):[]
  const pieceHits=query?(loadStore()?.pieces??[]).filter(p=>`${p.title||''} ${p.typeLabel||''}`.includes(query)).slice(0,4):[]
  const [planId,setPlanId]=useState<string>(()=>readStoredPlanId())
  // undefined = السيرفر لسه ما قالش؛ null = قال مفيش باقة مفعّلة.
  const [activePlan,setActivePlan]=useState<string|null|undefined>(()=>readActivePlan())
  const managed=activePlan===undefined ? isManagedPlan(planId) : !!activePlan && isManagedPlan(activePlan)
  // البراند الأساسي = أول براند على الحساب (السيرفر بيرجّعهم بترتيب created_at
  // ASC). القايمة بتحكي عن نوع البراند مش عن صلاحية حد: اللي مش مدير بيفضل «عضو».
  const primaryBrandId = workspaces[0]?.id ?? ''
  const currentPlan=planById(activePlan===undefined ? planId : (activePlan ?? undefined))
  const planLabel=activePlan===undefined ? currentPlan.label : (activePlan ? currentPlan.label : 'مفيش باقة مفعّلة')
  const hasPlan=activePlan===undefined || !!activePlan
  useEffect(()=>{const sync=()=>{setPlanId(readStoredPlanId());setActivePlan(readActivePlan())};window.addEventListener('siyaq:workspace',sync);window.addEventListener('siyaq:plan',sync);return()=>{window.removeEventListener('siyaq:workspace',sync);window.removeEventListener('siyaq:plan',sync)}},[])
  return <header className="topbar">
    <div className="topbar-start">
      <button className="icon-button mobile-menu" onClick={onMenu} aria-label={t('فتح القائمة')}><Menu size={20}/></button>
      <div className="context-wrap">
        {workspaces.length>1
          ? <button className="context-button" onClick={()=>setSwitchOpen(v=>!v)} aria-expanded={switchOpen}>{logo?<span className="context-icon has-logo"><img src={logo} alt=""/></span>:<span className="context-icon"><Building2 size={16}/></span>}<span><small>{t('مساحة العمل')}</small><strong>{workspaceName}</strong></span><ChevronDown size={14}/></button>
          : <span className="context-button is-static">{logo?<span className="context-icon has-logo"><img src={logo} alt=""/></span>:<span className="context-icon"><Building2 size={16}/></span>}<span><small>{t('مساحة العمل')}</small><strong>{workspaceName}</strong></span></span>}
        {signedIn&&<button className="add-brand-button" onClick={()=>{setBrandError('');setAddBrandOpen(true)}} title={t('أضف براند')}><Plus size={14}/><span>{t('أضف براند')}</span></button>}
        {switchOpen&&workspaces.length>1&&<div className="dropdown workspace-switch">{workspaces.map(w=><button key={w.id} className={w.id===activeWorkspace?.id?'is-current':''} onClick={()=>{setActiveWorkspace(w.id);setSwitchOpen(false);navigate('/dashboard')}}><span>{w.name||'مساحة العمل'}</span><small>{w.id===primaryBrandId?'الأساسي':'فرعي'}</small></button>)}</div>}
      </div>
    </div>
    <div className="topbar-search-wrap">
      <div className="topbar-search">
        <Search size={16}/>
        <input value={q} onChange={e=>{setQ(e.target.value);setSearchOpen(true)}} onFocus={()=>setSearchOpen(true)} onBlur={()=>setTimeout(()=>setSearchOpen(false),140)} placeholder={t('ابحث في الشاشات والقطع')} aria-label={t('بحث في المساحة')}/>
        {q&&<button className="search-clear" onMouseDown={e=>e.preventDefault()} onClick={()=>{setQ('');setSearchOpen(false)}} aria-label={t('مسح البحث')}><X size={14}/></button>}
      </div>
      {searchOpen&&query&&<div className="search-results" onMouseDown={e=>e.preventDefault()}>
        {screenHits.map(item=>{const Icon=item.icon;return <button key={item.id} className="search-item" onClick={()=>{navigate(item.path);setQ('');setSearchOpen(false)}}><Icon size={15}/>{item.label}<small>{t('شاشة')}</small></button>})}
        {pieceHits.map(p=><button key={p.id} className="search-item" onClick={()=>{navigate(`/content-studio/${p.id}`);setQ('');setSearchOpen(false)}}><FileText size={15}/>{p.title||'—'}<small>{tr(p.typeLabel)}</small></button>)}
        {!screenHits.length&&!pieceHits.length&&<p className="search-empty">مفيش نتائج لـ«{query}»</p>}
      </div>}
    </div>
    <div className="topbar-end">
      <div className="lang-switch" role="group" aria-label={t('لغة الواجهة')}>
        <button type="button" className={lang==='ar'?'on':''} onClick={()=>setLang('ar')} aria-pressed={lang==='ar'}>{tr('ع')}</button>
        <button type="button" className={lang==='en'?'on':''} onClick={()=>setLang('en')} aria-pressed={lang==='en'}>EN</button>
      </div>
      
      <button className={`icon-button notification-trigger ${noticeOpen?'selected':''}`} onClick={()=>setNoticeOpen(!noticeOpen)} aria-label={t('التنبيهات')}><Bell size={19}/><i/></button>
      <a className="icon-button help-button" aria-label={`المساعدة: كيف يعمل ${PRODUCT.name}`} href={`${import.meta.env.BASE_URL}#how`} target="_blank" rel="noreferrer"><CircleHelp size={19}/></a>
      <div className="context-wrap"><button className="profile-button" onClick={()=>setProfileOpen(!profileOpen)}><span className="avatar">{initial}</span><span className="profile-name"><strong title={accountEmail??undefined}>{accountEmail??'مدير مساحة العمل'}</strong><small>{accountWorkspace??'مسؤول النظام'}</small></span><ChevronDown size={15}/></button>{profileOpen&&<div className="dropdown profile-dropdown">{signedIn&&<div className="dropdown-account"><strong>{accountEmail}</strong><small>{accountWorkspace}</small></div>}{!signedIn&&<button onClick={()=>{setProfileOpen(false);navigate('/auth?returnTo='+encodeURIComponent(location.pathname))}}>{t('تسجيل الدخول أو حساب جديد')}</button>}<button onClick={() => { setProfileOpen(false); navigate('/settings') }}>{t('إعدادات الحساب')}</button>{signedIn&&user?.admin&&<button onClick={()=>{setProfileOpen(false);navigate('/admin')}}>{t('إدارة الحسابات')}</button>}{signedIn?<button onClick={async()=>{setProfileOpen(false);await signOut();navigate('/')}}>{t('تسجيل الخروج')}</button>:<button onClick={()=>navigate('/welcome')}>{t('تسجيل الخروج')}</button>}</div>}</div>
    </div>
    
    {noticeOpen&&<div className="notification-popover"><div className="popover-heading"><strong>{t('التنبيهات')}</strong></div><p className="muted-note" style={{padding:'10px 2px'}}>{t('مفيش تنبيهات لسه. أول ما يبقى فيه حاجة محتاجة انتباهك هتظهر هنا.')}</p></div>}
    {addBrandOpen&&<div className="modal-backdrop" role="presentation" onClick={()=>setAddBrandOpen(false)}>
      <div className="modal add-brand-modal" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}>
        <div className="modal-head"><h3>{t('أضف براند')}</h3><button className="icon-button" onClick={()=>setAddBrandOpen(false)} aria-label={t('قفل')}><X size={16}/></button></div>
        <p className="muted-note">{t('براند جديد بيبدأ فاضي: هوية وجمهور ونبرة وأنماط ومحتوى من الأول، ومش نسخة من براند تاني. تقدر تبدّل بينهم من المبدّل فوق.')}</p>
        <label className="field"><span>{t('اسم البراند')}</span>
          <input value={brandName} onChange={e=>setBrandName(e.target.value)} placeholder={t('براند جديد')} maxLength={60} autoFocus/>
        </label>
        {brandError&&<p className="inline-warn">{brandError}</p>}
        <div className="modal-foot">
          <button className="button button-outline" onClick={()=>setAddBrandOpen(false)}>{t('إلغاء')}</button>
          <button className="button button-primary" onClick={()=>void submitBrand()} disabled={brandBusy}>{brandBusy?'بينشئ…':'أنشئ البراند'}</button>
        </div>
      </div>
    </div>}
  </header>
}
