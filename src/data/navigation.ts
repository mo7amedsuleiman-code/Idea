import type { LucideIcon } from 'lucide-react'
import { LayoutDashboard, PenTool, Library, Inbox, BrainCircuit, MessageSquareText, Languages, FolderKanban, CalendarDays, Users, ClipboardCheck, ChartNoAxesCombined, Plug, CreditCard, Settings, History } from 'lucide-react'

export type NavItem = { id: string; label: string; path: string; icon: LucideIcon; count?: number }
export type NavGroup = { id: string; label: string; icon: LucideIcon; items: NavItem[] }
export const primaryItems: NavItem[] = [
  { id:'home', label:'الرئيسية', path:'/dashboard', icon:LayoutDashboard },
  { id:'create', label:'إنشاء محتوى', path:'/content-studio', icon:PenTool },
  { id:'library', label:'مكتبة المحتوى', path:'/content-library', icon:Library },
  { id:'tasks', label:'المهام المطلوبة', path:'/tasks', icon:Inbox, count:4 },
]
export const navGroups: NavGroup[] = [
  { id:'brand', label:'إدارة العلامة', icon:BrainCircuit, items:[
    {id:'dna',label:'ذكاء العلامة',path:'/brand-intelligence',icon:BrainCircuit},
    {id:'discovery',label:'استوديو اكتشاف العلامة',path:'/discovery',icon:MessageSquareText},
    {id:'profiles',label:'أنماط الكتابة',path:'/writing-profiles',icon:PenTool},
    {id:'markets',label:'الأسواق واللهجات',path:'/markets',icon:Languages},
    {id:'versions',label:'إصدارات الـDNA',path:'/dna-versions',icon:History},
  ]},
  { id:'work', label:'إدارة العمل', icon:FolderKanban, items:[
    {id:'projects',label:'المشروعات',path:'/projects',icon:FolderKanban},
    {id:'campaigns',label:'الحملات',path:'/campaigns',icon:CalendarDays},
    {id:'calendar',label:'تقويم المحتوى',path:'/calendar',icon:CalendarDays},
    {id:'team',label:'الفريق والصلاحيات',path:'/team',icon:Users},
    {id:'approvals',label:'المراجعات والاعتمادات',path:'/approvals',icon:ClipboardCheck},
  ]},
  { id:'reports', label:'التقارير والإدارة', icon:ChartNoAxesCombined, items:[
    {id:'analytics',label:'التحليلات',path:'/analytics',icon:ChartNoAxesCombined},
    {id:'integrations',label:'الاتصالات الخارجية',path:'/integrations',icon:Plug},
    {id:'billing',label:'الاشتراك والاستهلاك',path:'/billing',icon:CreditCard},
  ]},
  { id:'settings', label:'الإعدادات', icon:Settings, items:[
    {id:'settings',label:'إعدادات المنصة',path:'/settings',icon:Settings},
  ]},
]
