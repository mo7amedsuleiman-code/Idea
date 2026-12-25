import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { ChevronDown, ChevronLeft, Home, X } from 'lucide-react'
import { BrandMark } from '../BrandMark'
import { navGroups, primaryItems } from '../../data/navigation'
import { PRODUCT } from '../../data/product'

export function Sidebar({collapsed,onCollapse,mobileOpen,onMobileClose}:{collapsed:boolean;onCollapse:()=>void;mobileOpen:boolean;onMobileClose:()=>void}) {
  const location=useLocation()
  const activeGroup=navGroups.find(g=>g.items.some(i=>location.pathname===i.path || location.pathname.startsWith(i.path+'/')))?.id
  const [expanded,setExpanded]=useState<string[]>(activeGroup?[activeGroup]:['brand'])
  useEffect(()=>{if(activeGroup&&!expanded.includes(activeGroup))setExpanded(v=>[...v,activeGroup])},[activeGroup])
  const toggle=(id:string)=>setExpanded(v=>v.includes(id)?v.filter(x=>x!==id):[...v,id])
  return <><div className={`sidebar-backdrop ${mobileOpen?'show':''}`} onClick={onMobileClose}/><aside className={`sidebar ${collapsed?'collapsed':''} ${mobileOpen?'mobile-open':''}`}>
    <div className="sidebar-brand"><div className="logo-mark"><BrandMark size={26} stroke={2.6} arm={9} title={PRODUCT.name} /></div>{!collapsed&&<div><strong>منصة {PRODUCT.name}</strong><small>{PRODUCT.tagline}</small></div>}<button className="sidebar-close icon-button" onClick={onMobileClose}><X size={18}/></button></div>
    {/* طريق ثابت للصفحة الرئيسية: من جوه المساحة مفيش رجوع غير ده */}
    <div className="sidebar-home-row"><NavLink to="/" className="sidebar-home" title={collapsed?'الصفحة الرئيسية':undefined}><Home size={16}/>{!collapsed&&<span>الصفحة الرئيسية</span>}</NavLink></div>
    <div className="sidebar-scroll"><div className="nav-caption">القائمة الرئيسية</div><nav className="nav-list">{primaryItems.map(item=>{const Icon=item.icon;return <NavLink key={item.id} to={item.path} onClick={onMobileClose} className={({isActive})=>`nav-link ${isActive?'active':''}`} title={collapsed?item.label:undefined}><Icon size={18}/>{!collapsed&&<span>{item.label}</span>}{!collapsed&&item.count&&<em>{item.count}</em>}</NavLink>})}</nav>
      <div className="nav-divider"/>{navGroups.map(group=>{const Icon=group.icon;const open=expanded.includes(group.id);const groupActive=group.items.some(i=>location.pathname===i.path||location.pathname.startsWith(i.path+'/'));return <div className="nav-group" key={group.id}><button className={`nav-group-trigger ${groupActive?'group-active':''}`} onClick={()=>collapsed?toggle(group.id):toggle(group.id)} title={collapsed?group.label:undefined}><Icon size={18}/>{!collapsed&&<><span>{group.label}</span><ChevronDown size={15} className={open?'chevron-open':''}/></>}</button>{open&&!collapsed&&<div className="nav-sublist">{group.items.map(item=>{const SubIcon=item.icon;return <NavLink key={item.id} to={item.path} onClick={onMobileClose} className={({isActive})=>`nav-sublink ${isActive?'active':''}`}><SubIcon size={16}/><span>{item.label}</span></NavLink>})}</div>}</div>})}</div>
    <div className="sidebar-footer"><button className="collapse-button" onClick={onCollapse} aria-label="طي القائمة" title="طي القائمة"><ChevronLeft size={17}/></button></div>
  </aside></>
}
