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
      <button className="icon-button mobile-menu" onClick={onMenu} aria-label="فتح القائمة"><Menu size={20}/></button>
      <div className="context-wrap">
        {workspaces.length>1
          ? <button className="context-button" onClick={()=>setSwitchOpen(v=>!v)} aria-expanded={switchOpen}>{logo?<span className="context-icon has-logo"><img src={logo} alt=""/></span>:<span className="context-icon"><Building2 size={16}/></span>}<span><small>مساحة العمل</small><strong>{workspaceName}</strong></span><ChevronDown size={14}/></button>
          : <span className="context-button is-static">{logo?<span className="context-icon has-logo"><img src={logo} alt=""/></span>:<span className="context-icon"><Building2 size={16}/></span>}<span><small>مساحة العمل</small><strong>{workspaceName}</strong></span></span>}
        {signedIn&&<button className="add-brand-button" onClick={()=>{setBrandError('');setAddBrandOpen(true)}} title="أضف براند"><Plus size={14}/><span>أضف براند</span></button>}
        {switchOpen&&workspaces.length>1&&<div className="dropdown workspace-switch">{workspaces.map(w=><button key={w.id} className={w.id===activeWorkspace?.id?'is-current':''} onClick={()=>{setActiveWorkspace(w.id);setSwitchOpen(false);navigate('/dashboard')}}><span>{w.name||'مساحة العمل'}</span><small>{w.id===primaryBrandId?'الأساسي':'فرعي'}</small></button>)}</div>}
      </div>
    </div>
    <div className="topbar-search-wrap">
      <div className="topbar-search">
        <Search size={16}/>
        <input value={q} onChange={e=>{setQ(e.target.value);setSearchOpen(true)}} onFocus={()=>setSearchOpen(true)} onBlur={()=>setTimeout(()=>setSearchOpen(false),140)} placeholder="ابحث في الشاشات والقطع" aria-label="بحث في المساحة"/>
        {q&&<button className="search-clear" onMouseDown={e=>e.preventDefault()} onClick={()=>{setQ('');setSearchOpen(false)}} aria-label="مسح البحث"><X size={14}/></button>}
      </div>
      {searchOpen&&query&&<div className="search-results" onMouseDown={e=>e.preventDefault()}>
        {screenHits.map(item=>{const Icon=item.icon;return <button key={item.id} className="search-item" onClick={()=>{navigate(item.path);setQ('');setSearchOpen(false)}}><Icon size={15}/>{item.label}<small>شاشة</small></button>})}
        {pieceHits.map(p=><button key={p.id} className="search-item" onClick={()=>{navigate(`/content-studio/${p.id}`);setQ('');setSearchOpen(false)}}><FileText size={15}/>{p.title||'—'}<small>{p.typeLabel}</small></button>)}
        {!screenHits.length&&!pieceHits.length&&<p className="search-empty">مفيش نتائج لـ«{query}»</p>}
      </div>}
    </div>
    <div className="topbar-end">
      
      <button className={`icon-button notification-trigger ${noticeOpen?'selected':''}`} onClick={()=>setNoticeOpen(!noticeOpen)} aria-label="التنبيهات"><Bell size={19}/><i/></button>
      <a className="icon-button help-button" aria-label={`المساعدة: كيف يعمل ${PRODUCT.name}`} href={`${import.meta.env.BASE_URL}#how`} target="_blank" rel="noreferrer"><CircleHelp size={19}/></a>
      <div className="context-wrap"><button className="profile-button" onClick={()=>setProfileOpen(!profileOpen)}><span className="avatar">{initial}</span><span className="profile-name"><strong title={accountEmail??undefined}>{accountEmail??'مدير مساحة العمل'}</strong><small>{accountWorkspace??'مسؤول النظام'}</small></span>{managed&&<span className="managed-badge" title="باقة المنصة + تنفيذ كامل">{MANAGED_BADGE_LABEL}</span>}<ChevronDown size={15}/></button>{profileOpen&&<div className="dropdown profile-dropdown">{signedIn&&<div className="dropdown-account"><strong>{accountEmail}</strong><small>{accountWorkspace}</small><div className="dropdown-plan"><span>الباقة</span><strong>{planLabel}</strong>{hasPlan&&<span className={`badge badge-${managed?'success':'neutral'}`}>{managed?'منصة + تنفيذ':'منصة فقط'}</span>}</div>{managed&&<><span className="managed-badge">{MANAGED_BADGE_LABEL}</span><small className="managed-note">{MANAGED_BADGE_NOTE}</small></>}</div>}{!signedIn&&<button onClick={()=>{setProfileOpen(false);navigate('/auth?returnTo='+encodeURIComponent(location.pathname))}}>تسجيل الدخول أو حساب جديد</button>}<button onClick={() => { setProfileOpen(false); navigate('/billing') }}>الاشتراك والباقة</button><button onClick={() => { setProfileOpen(false); navigate('/settings') }}>إعدادات الحساب</button>{signedIn&&user?.admin&&<button onClick={()=>{setProfileOpen(false);navigate('/admin')}}>إدارة الحسابات</button>}{signedIn?<button onClick={async()=>{setProfileOpen(false);await signOut();navigate('/')}}>تسجيل الخروج</button>:<button onClick={()=>navigate('/welcome')}>تسجيل الخروج</button>}</div>}</div>
    </div>
    
    {noticeOpen&&<div className="notification-popover"><div className="popover-heading"><strong>التنبيهات</strong></div><p className="muted-note" style={{padding:'10px 2px'}}>مفيش تنبيهات لسه. أول ما يبقى فيه حاجة محتاجة انتباهك هتظهر هنا.</p></div>}
    {addBrandOpen&&<div className="modal-backdrop" role="presentation" onClick={()=>setAddBrandOpen(false)}>
      <div className="modal add-brand-modal" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}>
        <div className="modal-head"><h3>أضف براند</h3><button className="icon-button" onClick={()=>setAddBrandOpen(false)} aria-label="قفل"><X size={16}/></button></div>
        <p className="muted-note">براند جديد بيبدأ فاضي: هوية وجمهور ونبرة وأنماط ومحتوى من الأول، ومش نسخة من براند تاني. تقدر تبدّل بينهم من المبدّل فوق.</p>
        <label className="field"><span>اسم البراند</span>
          <input value={brandName} onChange={e=>setBrandName(e.target.value)} placeholder="براند جديد" maxLength={60} autoFocus/>
        </label>
        {brandError&&<p className="inline-warn">{brandError}</p>}
        <div className="modal-foot">
          <button className="button button-outline" onClick={()=>setAddBrandOpen(false)}>إلغاء</button>
          <button className="button button-primary" onClick={()=>void submitBrand()} disabled={brandBusy}>{brandBusy?'بينشئ…':'أنشئ البراند'}</button>
        </div>
      </div>
    </div>}
  </header>
}
