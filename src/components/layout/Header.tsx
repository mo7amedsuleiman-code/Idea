import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useSession } from '../../lib/session'
import { Bell, ChevronDown, CircleHelp, Menu, Search, UserRound, X, Building2, Check } from 'lucide-react'

export function Header({onMenu}:{onMenu:()=>void}) {
  const [searchOpen,setSearchOpen]=useState(false)
  const [noticeOpen,setNoticeOpen]=useState(false)
  const [workspaceOpen,setWorkspaceOpen]=useState(false)
  const [brandOpen,setBrandOpen]=useState(false)
  const [profileOpen,setProfileOpen]=useState(false)
  const navigate=useNavigate()
  const location=useLocation()
  // The account, when there is one. With no session the block keeps exactly
  // what it showed before accounts existed.
  const {signedIn,user,workspaces,signOut}=useSession()
  const accountEmail=signedIn?user?.email??null:null
  const accountWorkspace=signedIn?(workspaces[0]?.name||'مساحة العمل'):null
  const initial=(signedIn?(user?.name?.trim()||user?.email||'م'):'م').trim().charAt(0)
  const [workspace,setWorkspace]=useState('مساحة العمل الرئيسية')
  const [brand,setBrand]=useState('العلامة الرئيسية')
  return <header className="topbar">
    <div className="topbar-start">
      <button className="icon-button mobile-menu" onClick={onMenu} aria-label="فتح القائمة"><Menu size={20}/></button>
      <div className="context-wrap"><button className="context-button" onClick={()=>setWorkspaceOpen(!workspaceOpen)}><span className="context-icon"><Building2 size={16}/></span><span><small>مساحة العمل</small><strong>{workspace}</strong></span><ChevronDown size={15}/></button>{workspaceOpen&&<div className="dropdown context-dropdown">{['مساحة العمل الرئيسية','وكالة النمو الرقمي','مساحة شخصية'].map(x=><button key={x} onClick={()=>{setWorkspace(x);setWorkspaceOpen(false)}}>{x}{workspace===x&&<Check size={15}/>}</button>)}</div>}</div>
      <div className="context-wrap brand-context"><button className="context-button" onClick={()=>setBrandOpen(!brandOpen)}><span className="brand-dot"/><span><small>العلامة التجارية</small><strong>{brand}</strong></span><ChevronDown size={15}/></button>{brandOpen&&<div className="dropdown context-dropdown">{['العلامة الرئيسية','علامة التقنية','علامة المنتجات'].map(x=><button key={x} onClick={()=>{setBrand(x);setBrandOpen(false)}}>{x}{brand===x&&<Check size={15}/>}</button>)}</div>}</div>
    </div>
    <div className="topbar-end">
      <button className="icon-button" onClick={()=>setSearchOpen(!searchOpen)} aria-label="بحث"><Search size={19}/></button>
      <button className={`icon-button notification-trigger ${noticeOpen?'selected':''}`} onClick={()=>setNoticeOpen(!noticeOpen)} aria-label="التنبيهات"><Bell size={19}/><i/></button>
      <button className="icon-button help-button" aria-label="المساعدة"><CircleHelp size={19}/></button>
      <div className="context-wrap"><button className="profile-button" onClick={()=>setProfileOpen(!profileOpen)}><span className="avatar">{initial}</span><span className="profile-name"><strong title={accountEmail??undefined}>{accountEmail??'مدير مساحة العمل'}</strong><small>{accountWorkspace??'مسؤول النظام'}</small></span><ChevronDown size={15}/></button>{profileOpen&&<div className="dropdown profile-dropdown">{signedIn&&<div className="dropdown-account"><strong>{accountEmail}</strong><small>{accountWorkspace}</small></div>}{!signedIn&&<button onClick={()=>{setProfileOpen(false);navigate('/auth?returnTo='+encodeURIComponent(location.pathname))}}>تسجيل الدخول أو حساب جديد</button>}<button>الملف الشخصي</button><button>التفضيلات</button><button>إعدادات الحساب</button>{signedIn?<button onClick={async()=>{setProfileOpen(false);await signOut();navigate('/')}}>تسجيل الخروج</button>:<button onClick={()=>navigate('/welcome')}>تسجيل الخروج</button>}</div>}</div>
    </div>
    {searchOpen&&<div className="search-popover"><Search size={18}/><input autoFocus placeholder="ابحث عن محتوى، علامة تجارية، مشروع..."/><button className="icon-button" onClick={()=>setSearchOpen(false)}><X size={17}/></button></div>}
    {noticeOpen&&<div className="notification-popover"><div className="popover-heading"><strong>التنبيهات</strong><a>عرض الكل</a></div><div className="notice-item"><span className="notice-dot blue-dot"/><div><strong>محتوى يحتاج إلى مراجعة</strong><p>هناك 3 عناصر في انتظار اعتمادك.</p><small>منذ 15 دقيقة</small></div></div><div className="notice-item"><span className="notice-dot amber-dot"/><div><strong>استهلاك مساحة العمل</strong><p>وصل الاستهلاك إلى 75% من الحد الشهري.</p><small>منذ ساعة</small></div></div><div className="notice-item"><span className="notice-dot green-dot"/><div><strong>تم تحديث ملف العلامة</strong><p>تم حفظ إصدار جديد من Brand DNA.</p><small>أمس</small></div></div></div>}
  </header>
}
