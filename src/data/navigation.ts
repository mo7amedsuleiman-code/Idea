import type { LucideIcon } from 'lucide-react'
import { LayoutDashboard, PenTool, Library, Captions, Images, BrainCircuit, MessageSquareText, Languages, History, ClipboardList, ShieldCheck, CalendarDays, Users, Info } from 'lucide-react'

export type NavItem = { id: string; label: string; path: string; icon: LucideIcon; count?: number }
export type NavGroup = { id: string; label: string; icon: LucideIcon; items: NavItem[] }
export const primaryItems: NavItem[] = [
  { id:'home', label:'الرئيسية', path:'/dashboard', icon:LayoutDashboard },
  { id:'create', label:'إنشاء محتوى', path:'/content-studio', icon:PenTool },
  { id:'library', label:'مكتبة المحتوى', path:'/content-library', icon:Library },
  { id:'transcribe', label:'تفريغ فيديو', path:'/transcribe', icon:Captions },
  { id:'images', label:'توليد صور', path:'/image-studio', icon:Images },
  { id:'tasks', label:'المهام المطلوبة', path:'/tasks', icon:ClipboardList },
  { id:'approvals', label:'المراجعات والاعتمادات', path:'/approvals', icon:ShieldCheck },
  { id:'calendar', label:'تقويم المحتوى', path:'/calendar', icon:CalendarDays },
  { id:'team', label:'الفريق', path:'/team', icon:Users },
  { id:'how', label:'كيف يعمل', path:'/how-it-works', icon:Info },
]
export const navGroups: NavGroup[] = [
  { id:'brand', label:'إدارة العلامة', icon:BrainCircuit, items:[
    {id:'dna',label:'هوية علامتك التجارية',path:'/brand-intelligence',icon:BrainCircuit},
    {id:'discovery',label:'استوديو اكتشاف العلامة',path:'/discovery',icon:MessageSquareText},
    {id:'profiles',label:'أنماط الكتابة',path:'/writing-profiles',icon:PenTool},
    {id:'markets',label:'الأسواق واللهجات',path:'/markets',icon:Languages},
    {id:'versions',label:'نسخ الهوية',path:'/dna-versions',icon:History},
  ]},
]
