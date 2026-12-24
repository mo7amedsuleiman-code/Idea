import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useSession } from '../../lib/session'
import { readStoredProfile } from '../../features/brand/profile'
import { MANAGED_BADGE_LABEL, MANAGED_BADGE_NOTE, isManagedPlan, planById } from '../../features/plan'
import { readStoredPlanId } from '../../features/content/persist'
import { Bell, ChevronDown, CircleHelp, Menu, Search, UserRound, X, Building2 } from 'lucide-react'

export function Header({onMenu}:{onMenu:()=>void}) {
  const [searchOpen,setSearchOpen]=useState(false)
  const [noticeOpen,setNoticeOpen]=useState(false)
  const [profileOpen,setProfileOpen]=useState(false)
  // An item that has no screen yet says so inside the app, in the same voice as
  // everything else — never a browser alert.
  const [soonNote,setSoonNote]=useState('')
  const soon=(label:string)=>{ setSoonNote(`${label} لسه مش جاهز في النسخة دي.`); window.setTimeout(()=>setSoonNote(current=>current===`${label} لسه مش جاهز في النسخة دي.`?'':current),4000) }
  const navigate=useNavigate()
  const location=useLocation()
  // The account, when there is one. With no session the block keeps exactly
  // what it showed before accounts existed.
  const {signedIn,user,workspaces,signOut}=useSession()
  const accountEmail=signedIn?user?.email??null:null
  const accountWorkspace=signedIn?(workspaces[0]?.name||'مساحة العمل'):null
  const initial=(signedIn?(user?.name?.trim()||user?.email||'م'):'م').trim().charAt(0)
  const workspaceName=accountWorkspace??'مساحتي'
  // The brand's own logo, when the workspace has one. The header sits outside
  // the data provider, so it reads the saved profile and listens for changes.
  const [logo,setLogo]=useState<string|undefined>(()=>readStoredProfile().logo)
  useEffect(()=>{const sync=()=>setLogo(readStoredProfile().logo);window.addEventListener('siyaq:profile',sync);return()=>window.removeEventListener('siyaq:profile',sync)},[])
  // شارة «تنفيذ كامل» جانب اسم الحساب لما تكون الباقة من كتالوج التنفيذ الكامل.
  const [planId,setPlanId]=useState<string>(()=>readStoredPlanId())
  const managed=isManagedPlan(planId)
  const currentPlan=planById(planId)
  useEffect(()=>{const sync=()=>setPlanId(readStoredPlanId());window.addEventListener('siyaq:workspace',sync);window.addEventListener('siyaq:plan',sync);return()=>{window.removeEventListener('siyaq:workspace',sync);window.removeEventListener('siyaq:plan',sync)}},[])
  return <header className="topbar">
    <div className="topbar-start">
      <button className="icon-button mobile-menu" onClick={onMenu} aria-label="فتح القائمة"><Menu size={20}/></button>
      <div className="context-wrap"><span className="context-button is-static">{logo?<span className="context-icon has-logo"><img src={logo} alt=""/></span>:<span className="context-icon"><Building2 size={16}/></span>}<span><small>مساحة العمل</small><strong>{workspaceName}</strong></span></span></div>
    </div>
    <div className="topbar-end">
      
      <button className={`icon-button notification-trigger ${noticeOpen?'selected':''}`} onClick={()=>setNoticeOpen(!noticeOpen)} aria-label="التنبيهات"><Bell size={19}/><i/></button>
      <button className="icon-button help-button" aria-label="المساعدة" onClick={() => soon('المساعدة')}><CircleHelp size={19}/></button>
      <div className="context-wrap"><button className="profile-button" onClick={()=>setProfileOpen(!profileOpen)}><span className="avatar">{initial}</span><span className="profile-name"><strong title={accountEmail??undefined}>{accountEmail??'مدير مساحة العمل'}</strong><small>{accountWorkspace??'مسؤول النظام'}</small></span>{managed&&<span className="managed-badge" title="باقة المنصة + تنفيذ كامل">{MANAGED_BADGE_LABEL}</span>}<ChevronDown size={15}/></button>{profileOpen&&<div className="dropdown profile-dropdown">{signedIn&&<div className="dropdown-account"><strong>{accountEmail}</strong><small>{accountWorkspace}</small><div className="dropdown-plan"><span>الباقة</span><strong>{currentPlan.label}</strong><span className={`badge badge-${managed?'success':'neutral'}`}>{managed?'منصة + تنفيذ':'منصة فقط'}</span></div>{managed&&<><span className="managed-badge">{MANAGED_BADGE_LABEL}</span><small className="managed-note">{MANAGED_BADGE_NOTE}</small></>}</div>}{!signedIn&&<button onClick={()=>{setProfileOpen(false);navigate('/auth?returnTo='+encodeURIComponent(location.pathname))}}>تسجيل الدخول أو حساب جديد</button>}<button onClick={() => { setProfileOpen(false); soon('الملف الشخصي') }}>الملف الشخصي</button><button onClick={() => { setProfileOpen(false); soon('التفضيلات') }}>التفضيلات</button><button onClick={() => { setProfileOpen(false); soon('إعدادات الحساب') }}>إعدادات الحساب</button>{signedIn&&user?.admin&&<button onClick={()=>{setProfileOpen(false);navigate('/admin')}}>إدارة الحسابات</button>}{signedIn?<button onClick={async()=>{setProfileOpen(false);await signOut();navigate('/')}}>تسجيل الخروج</button>:<button onClick={()=>navigate('/welcome')}>تسجيل الخروج</button>}</div>}</div>
    </div>
    
    {soonNote&&<div className="header-soon" role="status">{soonNote}</div>}
    {noticeOpen&&<div className="notification-popover"><div className="popover-heading"><strong>التنبيهات</strong></div><p className="muted-note" style={{padding:'10px 2px'}}>مفيش تنبيهات لسه. أول ما يبقى فيه حاجة محتاجة انتباهك هتظهر هنا.</p></div>}
  </header>
}
