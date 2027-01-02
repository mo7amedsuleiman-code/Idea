import { t, useLang } from '../../i18n'
import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { ChevronDown, ChevronLeft, X } from 'lucide-react'
import { navGroups, primaryItems } from '../../data/navigation'
import { PRODUCT } from '../../data/product'

export function Sidebar({collapsed,onCollapse,mobileOpen,onMobileClose}:{collapsed:boolean;onCollapse:()=>void;mobileOpen:boolean;onMobileClose:()=>void}) {
  // تبديل اللغة بيعيد رسم الشاشة كلها.
  useLang()
  const location=useLocation()
  const activeGroup=navGroups.find(g=>g.items.some(i=>location.pathname===i.path || location.pathname.startsWith(i.path+'/')))?.id
  const [expanded,setExpanded]=useState<string[]>(activeGroup?[activeGroup]:['brand'])
  useEffect(()=>{if(activeGroup&&!expanded.includes(activeGroup))setExpanded(v=>[...v,activeGroup])},[activeGroup])
  const toggle=(id:string)=>setExpanded(v=>v.includes(id)?v.filter(x=>x!==id):[...v,id])
  return <><div className={`sidebar-backdrop ${mobileOpen?'show':''}`} onClick={onMobileClose}/><aside className={`sidebar ${collapsed?'collapsed':''} ${mobileOpen?'mobile-open':''}`}>
    {/* الشعار هو الطريق للصفحة الرئيسية: من جوه المساحة مفيش رجوع غير من هنا */}
    <div className="sidebar-brand"><NavLink to="/" className="sidebar-brand-link" aria-label={`${PRODUCT.name} — الصفحة الرئيسية`} title={t('الصفحة الرئيسية')}>{!collapsed&&<div><strong>{PRODUCT.name}</strong><small>{t(PRODUCT.tagline)}</small></div>}</NavLink><button className="sidebar-close icon-button" onClick={onMobileClose} aria-label={t('إغلاق القائمة')}><X size={18}/></button></div>
    <div className="sidebar-scroll"><div className="nav-caption">{t('القائمة الرئيسية')}</div><nav className="nav-list">{primaryItems.map(item=>{const Icon=item.icon;return <NavLink key={item.id} to={item.path} onClick={onMobileClose} className={({isActive})=>`nav-link ${isActive?'active':''}`} title={collapsed?item.label:undefined}><Icon size={18}/>{!collapsed&&<span>{t(item.label)}</span>}{!collapsed&&item.count&&<em>{item.count}</em>}</NavLink>})}</nav>
      <div className="nav-divider"/>{navGroups.map(group=>{const Icon=group.icon;const open=expanded.includes(group.id);const groupActive=group.items.some(i=>location.pathname===i.path||location.pathname.startsWith(i.path+'/'));return <div className="nav-group" key={group.id}><button className={`nav-group-trigger ${groupActive?'group-active':''}`} onClick={()=>collapsed?toggle(group.id):toggle(group.id)} title={collapsed?group.label:undefined}><Icon size={18}/>{!collapsed&&<><span>{t(group.label)}</span><ChevronDown size={15} className={open?'chevron-open':''}/></>}</button>{open&&!collapsed&&<div className="nav-sublist">{group.items.map(item=>{const SubIcon=item.icon;return <NavLink key={item.id} to={item.path} onClick={onMobileClose} className={({isActive})=>`nav-sublink ${isActive?'active':''}`}><SubIcon size={16}/><span>{t(item.label)}</span></NavLink>})}</div>}</div>})}</div>
    <div className="sidebar-footer"><button className="collapse-button" onClick={onCollapse} aria-label={t('طي القائمة')} title={t('طي القائمة')}><ChevronLeft size={17}/></button></div>
  </aside></>
}
