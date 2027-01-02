import { t, useLang } from '../i18n'
import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Sidebar } from '../components/layout/Sidebar'
import { Header } from '../components/layout/Header'
import { Home } from '../features/Home'
import { Vision } from '../features/Vision'
import { TeamPage } from '../features/TeamPage'
import { Tasks } from '../features/Tasks'
import { Approvals } from '../features/Approvals'
import { Calendar } from '../features/Calendar'
import { BillingPaused } from '../features/BillingPaused'
import { Settings } from '../features/Settings'
import { Team } from '../features/Team'
import { LegalPage } from '../features/legal/LegalPage'
import { legalDocuments } from '../features/legal/documents'
import { PROTOTYPE_BADGE } from '../data/product'
import { PrototypeBadge } from '../components/PrototypeBadge'
import { Dashboard } from '../features/Dashboard'
import { GenericPage } from '../features/GenericPage'
import { HowItWorks, PublicHowItWorks } from '../features/HowItWorks'
import { AuthPage } from '../features/auth/AuthPage'
import { SyncBar } from '../components/SyncBar'
import { RequireSession } from '../lib/session'
import { productTitle } from '../data/product'
import { BrandDataProvider } from '../features/brand/store'
import { BrandIntelligence } from '../features/brand/BrandIntelligence'
import { DiscoveryStudio } from '../features/brand/DiscoveryStudio'
import { WritingProfiles } from '../features/brand/WritingProfiles'
import { Markets } from '../features/brand/Markets'
import { DnaVersions } from '../features/brand/DnaVersions'
import { Studio } from '../features/content/Studio'
import { Transcribe } from '../features/transcribe/Transcribe'
import { ImageStudio } from '../features/images/ImageStudio'
import { Library } from '../features/content/Library'
import { useSession } from '../lib/session'
import { Admin } from '../features/admin/Admin'

export default function App(){
  // اللغة: أعلى نقطة في الشجرة، فأي تبديل بيعيد رسم كل الشاشات تحتها.
  useLang()
  // البراند المفتوح: مزوّد البيانات بيعيد التحميل لما يتغيّر، فمستند براند ما
  // بيفضلش محمّل تحت براند تاني.
  const { activeWorkspace } = useSession()
  const activeWorkspaceId = activeWorkspace?.id ?? 'local'
  const [collapsed,setCollapsed]=useState(false)
  const [mobileOpen,setMobileOpen]=useState(false)
  // The drawer is a layer over the page: while it is open the page behind it
  // does not scroll, so the content cannot drift under the drawer.
  useEffect(() => {
    if (!mobileOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [mobileOpen])
  const location=useLocation()
  const titles:Record<string,string>={'/dashboard':'الرئيسية','/how-it-works':'كيف يعمل','/content-studio':'إنشاء محتوى','/content-library':'مكتبة المحتوى','/transcribe':'تفريغ فيديو','/image-studio':'توليد صور','/tasks':'المهام المطلوبة','/brand-intelligence':'هوية علامتك التجارية','/discovery':'استوديو اكتشاف العلامة','/writing-profiles':'أنماط الكتابة','/markets':'الأسواق واللهجات','/dna-versions':'نسخ الهوية','/projects':'المشروعات','/campaigns':'الحملات','/calendar':'تقويم المحتوى','/approvals':'المراجعات والاعتمادات','/team':'الفريق','/analytics':'التحليلات','/integrations':'الاتصالات الخارجية','/billing':'الاشتراك والاستهلاك','/settings':'الإعدادات','/admin':'إدارة الحسابات'}
  const title=titles[location.pathname]||'مساحة العمل'
  // المستندات القانونية صفحات عامة: بتتقري من غير حساب، وبتحمل noindex لحد النشر.
  const legalPath=legalDocuments.find(doc=>doc.path===location.pathname)?.path
  // /how صفحة عامة: نفس شرح «كيف يعمل» اللي في المساحة، من غير حساب.
  const isPublicRoute=location.pathname==='/'||location.pathname==='/welcome'||location.pathname==='/vision'||location.pathname==='/our-team'||location.pathname==='/how'
  // عنوان التاب بيتبني من نفس مصدر الاسم: الصفحات اللي بتكتب عنوانها بنفسها
  // (اللاندنج، الدخول، المستندات، رؤيتنا، الفريق) بتسيب هنا، والباقي بياخد
  // «اسم الصفحة · اسم المنتج».
  useEffect(()=>{
    if(location.pathname==='/auth'||legalPath||isPublicRoute) return
    document.title=productTitle(t(location.pathname==='/admin'?'إدارة الحسابات':title))
  },[location.pathname,title,legalPath,isPublicRoute])
  // /auth is its own full page: no sidebar, no header, no breadcrumb. It is
  // public, and it is where RequireSession sends anyone without a session.
  if(location.pathname==='/auth') return <>{PROTOTYPE_BADGE && <PrototypeBadge/>}<Routes><Route path="/auth" element={<AuthPage/>}/><Route path="*" element={<Navigate to="/auth" replace/>}/></Routes></>
  if(legalPath) return <Routes><Route path={legalPath} element={<LegalPage path={legalPath}/>}/><Route path="*" element={<Navigate to={legalPath} replace/>}/></Routes>
  if(isPublicRoute) return <Routes><Route path="/" element={<Home/>}/><Route path="/how" element={<PublicHowItWorks/>}/><Route path="/vision" element={<Vision/>}/><Route path="/our-team" element={<TeamPage/>}/><Route path="/welcome" element={<Navigate to="/" replace/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes>
  // /admin is its own place: no workspace sidebar, no brand switcher, no header.
  // The page carries the platform's name and a way out, and nothing else.
  if(location.pathname==='/admin') return <RequireSession><Routes><Route path="/admin" element={<Admin/>}/><Route path="*" element={<Navigate to="/admin" replace/>}/></Routes></RequireSession>
  // Everyone below is either signed in or has chosen the local-only version.
  return <RequireSession>{PROTOTYPE_BADGE && <PrototypeBadge/>}<div className="app-root"><Sidebar collapsed={collapsed} onCollapse={()=>setCollapsed(v=>!v)} mobileOpen={mobileOpen} onMobileClose={()=>setMobileOpen(false)}/><div className={`main-shell ${collapsed?'sidebar-collapsed':''}`}><Header onMenu={()=>setMobileOpen(true)}/><main className="page-container"><BrandDataProvider key={activeWorkspaceId}><SyncBar/><div className="page-breadcrumb"><span>{t('مساحة العمل')}</span><span className="crumb-separator">/</span><strong>{t(title)}</strong></div><Routes><Route path="/dashboard" element={<Dashboard/>}/><Route path="/how-it-works" element={<HowItWorks/>}/><Route path="/login" element={<Navigate to="/auth" replace/>}/><Route path="/signup" element={<Navigate to="/auth" replace/>}/><Route path="/content-studio" element={<Studio/>}/><Route path="/content-studio/:pieceId" element={<Studio/>}/><Route path="/content-library" element={<Library/>}/><Route path="/transcribe" element={<Transcribe/>}/><Route path="/image-studio" element={<ImageStudio/>}/><Route path="/tasks" element={<Tasks/>}/><Route path="/approvals" element={<Approvals/>}/><Route path="/calendar" element={<Calendar/>}/><Route path="/billing" element={<BillingPaused/>}/><Route path="/settings" element={<Settings/>}/><Route path="/team" element={<Team/>}/><Route path="/brand-intelligence" element={<BrandIntelligence/>}/><Route path="/discovery" element={<DiscoveryStudio/>}/><Route path="/writing-profiles" element={<WritingProfiles/>}/><Route path="/markets" element={<Markets/>}/><Route path="/dna-versions" element={<DnaVersions/>}/><Route path="*" element={<GenericPage title={title} path={location.pathname}/>}/></Routes></BrandDataProvider></main><footer className="app-footer"><span>{t('منصة إدارة العلامة وصناعة المحتوى')}</span></footer></div></div></RequireSession>
}
