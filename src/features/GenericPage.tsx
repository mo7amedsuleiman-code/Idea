import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Search, Filter, MoreHorizontal, FileText, FolderKanban, Sparkles, ArrowUpRight, SlidersHorizontal } from 'lucide-react'
import { Badge } from '../components/ui/Badge'
import { SectionTitle } from '../components/ui/SectionTitle'
import { arabicDigits } from '../data/brand'
import { useBrandData } from './brand/store'
import { APP_PLANS, MANAGED_BADGE_LABEL, MANAGED_BADGE_NOTE, MANAGED_PLANS, planById } from './plan'
import { useSession } from '../lib/session'
import { ApiError, apiCall, messageFor } from '../lib/api'

// طلب اشتراك بلا دفع إلكتروني: العميل بيطلب، الأدمن بيتواصل ويفعّل.
interface PlanRequestRow {
  id: string
  plan: string
  planLabel: string
  planPrice: string
  state: 'new' | 'contacted' | 'activated'
  note: string
  createdAt: string | null
  updatedAt: string | null
}

const planRequestStateLabel: Record<PlanRequestRow['state'], string> = {
  new: 'جديد',
  contacted: 'تم التواصل',
  activated: 'مفعّل',
}

const planRequestTone = (state: PlanRequestRow['state']) =>
  state === 'activated' ? 'success' as const : state === 'contacted' ? 'info' as const : 'warning' as const

const rows=[
 {name:'خطة المحتوى الشهرية',type:'خطة محتوى',owner:'فريق التسويق',date:'21 ديسمبر 2026',status:'قيد التنفيذ',tone:'info' as const},
 {name:'حملة إطلاق المنتج الجديد',type:'حملة تسويقية',owner:'أحمد محمد',date:'20 ديسمبر 2026',status:'تحتاج مراجعة',tone:'warning' as const},
 {name:'دليل نبرة العلامة التجارية',type:'مرجع العلامة',owner:'مدير العلامة',date:'18 ديسمبر 2026',status:'معتمد',tone:'success' as const},
 {name:'مقال: اتجاهات السوق',type:'مقال تحريري',owner:'فريق المحتوى',date:'17 ديسمبر 2026',status:'مسودة',tone:'neutral' as const},
]
export function GenericPage({title,path}:{title:string;path:string}){
 const [query,setQuery]=useState('')
 const [showModal,setShowModal]=useState(false)
 const [notice,setNotice]=useState('')
 // A plan is money: the change waits for one screen that names the price, the
 // monthly limit, and the date it takes effect.
 const [pending,setPending]=useState<string|null>(null)
 const store=useBrandData()
 const {plan,usage}=store
 const session=useSession()
 const navigate=useNavigate()
 const [deleteOpen,setDeleteOpen]=useState(false)
 const [deleteWord,setDeleteWord]=useState('')
 const [deleteBusy,setDeleteBusy]=useState(false)
 const [deleteError,setDeleteError]=useState('')
 const [dataNotice,setDataNotice]=useState('')
 const workspaceId=session.workspaces[0]?.id??''
 const [planRequest,setPlanRequest]=useState<PlanRequestRow|null>(null)
 const [requestBusy,setRequestBusy]=useState(false)
 const [requestError,setRequestError]=useState('')
 const isCreate=path.includes('content-studio')
 const isBrand=path.includes('brand-intelligence')
 const isBilling=path.includes('billing')
 const pageDescription=isCreate?'حوّل أفكارك إلى محتوى متوافق مع هوية علامتك التجارية.':isBrand?'إدارة هوية العلامة التجارية ومصادر معلوماتها وإصداراتها.':isBilling?'تابع باقتك واستهلاك مساحة العمل والفواتير.':`إدارة ومتابعة ${title} داخل مساحة العمل.`
 const isSettings=path.includes('settings')

 const [phoneDraft,setPhoneDraft]=useState(session.user?.phone??'')
 const [phoneBusy,setPhoneBusy]=useState(false)
 const [phoneNote,setPhoneNote]=useState('')
 const savePhone=async()=>{
   if(!session.token){setPhoneNote('محتاج تسجيل دخول عشان تحفظ الرقم.');return}
   setPhoneBusy(true);setPhoneNote('')
   try{
     const res=await apiCall<{phone:string|null}>('/api/account/phone',{phone:phoneDraft.trim()},{token:session.token})
     setPhoneNote(res.phone?'تم حفظ الرقم.':'تم مسح الرقم.')
   }catch(err){
     const api=err instanceof ApiError?err:null
     setPhoneNote(api?(api.status===404?'حفظ الرقم محتاج نسخة الـworker الجديدة.':api.message):messageFor('unknown'))
   }finally{setPhoneBusy(false)}
 }

 // تصدير نسخة من بياناتك: المستند اللي في المتصفح هو نفس اللي على السيرفر.
 const exportData=()=>{
   try{
     const raw=localStorage.getItem('siyaq.workspace')
     const payload={exportedAt:new Date().toISOString(),account:session.user,workspace:raw?JSON.parse(raw):null}
     const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'})
     const url=URL.createObjectURL(blob)
     const link=document.createElement('a')
     link.href=url
     link.download='siyaq-export.json'
     link.click()
     URL.revokeObjectURL(url)
     setDataNotice('نزلت نسخة من بياناتك.')
   }catch{ setDataNotice('مقدرناش نجهّز النسخة. جرّب تاني.') }
 }

 const deleteAccount=async()=>{
   if(!session.token){setDeleteError('محتاج تسجيل دخول.');return}
   setDeleteBusy(true);setDeleteError('')
   try{
     await apiCall('/api/account/delete',{confirm:'DELETE'},{token:session.token})
     try{
       localStorage.removeItem('siyaq.workspace')
       localStorage.removeItem('siyaq.workspace.owner')
       localStorage.removeItem('siyaq.workspace.sync.v1')
       localStorage.removeItem('siyaq.workspace.pre-account')
       sessionStorage.removeItem('siyaq.lastRequest')
     }catch{ /* التخزين مقفول */ }
     await session.signOut()
     navigate('/',{replace:true})
   }catch(err){
     const api=err instanceof ApiError?err:null
     setDeleteError(api?(api.status===404?'حذف الحساب محتاج نسخة الـworker الجديدة.':api.message):messageFor('unknown'))
   }finally{setDeleteBusy(false)}
 }

 const deleteModal = <>{deleteOpen&&<div className="modal-backdrop" onClick={()=>setDeleteOpen(false)}><div className="modal-card" onClick={e=>e.stopPropagation()}>
  <div className="modal-head"><h3>حذف الحساب</h3><button className="icon-button" onClick={()=>setDeleteOpen(false)}>×</button></div>
  <p>الحذف نهائي: بيتشال حسابك، ومساحاتك اللي إنت صاحبها، ومستنداتها ونسخها المحفوظة، وطلبات التنفيذ والاشتراك، وجلساتك وأكواد الاسترجاع.</p>
  <p className="muted-note">اللي مابيتشالش: عدّاد استخدام أكواد الدعوة، وأي محتوى كان اتبعت لموديل جوجل قبل الحذف، والإيميلات اللي اتبعتت بالفعل.</p>
  <label className="field"><span>اكتب «حذف» عشان تتأكد</span><input type="text" value={deleteWord} onChange={e=>setDeleteWord(e.target.value)} /></label>
  {deleteError&&<div className="inline-warn">{deleteError}</div>}
  <div className="modal-actions">
    <button className="button button-outline" onClick={()=>setDeleteOpen(false)}>إلغاء</button>
    <button className="button button-danger" disabled={deleteBusy||deleteWord.trim()!=='حذف'} onClick={()=>void deleteAccount()}>{deleteBusy?'بيحذف…':'احذف الحساب نهائيًا'}</button>
  </div>
</div></div>}</>


 const loadPlanRequest=useCallback(async()=>{
   if(!isBilling||!session.token||!workspaceId) return
   try{
     const res=await apiCall<{request:PlanRequestRow|null}>('/api/plan/request/status',{workspaceId},{token:session.token})
     setPlanRequest(res.request??null)
   }catch(err){
     const api=err instanceof ApiError?err:null
     // مسار لسه مش على الـworker: بنقولها بهدوء، والصفحة بتكمل شغلها.
     setRequestError(api&&api.status===404?'طلب الاشتراك محتاج نسخة الـworker الجديدة.':(api?api.message:messageFor('unknown')))
   }
 },[isBilling,session.token,workspaceId])
 useEffect(()=>{void loadPlanRequest()},[loadPlanRequest])

 const requestPlan=async(planId:string)=>{
   if(!session.token||!workspaceId){setRequestError('محتاج تسجيل دخول عشان تبعت طلب الاشتراك.');return}
   setRequestBusy(true);setRequestError('')
   try{
     const res=await apiCall<{request:PlanRequestRow|null}>('/api/plan/request',{workspaceId,plan:planId,planLabel:planById(planId).label,planPrice:planById(planId).price},{token:session.token})
     setPlanRequest(res.request??null)
     setNotice('تم إرسال طلب الاشتراك. الفريق هيتواصل معاك بتعليمات الدفع.')
     setPending(null)
   }catch(err){
     const api=err instanceof ApiError?err:null
     setRequestError(api?(api.status===404?'طلب الاشتراك محتاج نسخة الـworker الجديدة.':api.message):messageFor('unknown'))
   }finally{setRequestBusy(false)}
 }
 const building=['projects','campaigns','calendar','approvals','analytics','integrations'].some(k=>path.includes(k))
 if(building) return <div className="generic-page"><section className="panel"><SectionTitle title={title} subtitle="هذه الشاشة قيد البناء."/><div className="tasks-empty" style={{padding:'28px 8px',textAlign:'center'}}><SlidersHorizontal size={18} /><p style={{margin:'8px 0 0'}}>لم تُبنَ هذه الشاشة بعد. لا تُعرض هنا بيانات تجريبية، وستظهر حين تصبح جاهزة.</p></div></section></div>
 if(isSettings) return <div className="generic-page"><section className="panel workspace-settings"><SectionTitle title="إعدادات مساحة العمل" subtitle="تفضيلات تُحفظ مع المساحة وتؤثر على واجهة الإنشاء."/><div className="field"><span>مستواك في التسويق</span><div className="seg-pair" role="group" aria-label="مستواك في التسويق"><button type="button" className={`seg-option ${store.marketingExpert?'':'is-active'}`} onClick={()=>store.setMarketingExpert(false)}>غير متخصص في التسويق</button><button type="button" className={`seg-option ${store.marketingExpert?'is-active':''}`} onClick={()=>store.setMarketingExpert(true)}>متخصص في التسويق</button></div><small className="field-note">لو متخصص، تظهر أسماء الإطارات في شاشة الإنشاء. غير كده بتختفي وتفضل الاختيارات بلغة العميل.</small></div><div className="field" style={{marginTop:16}}><span>رقم التليفون (واتساب)</span><input type="tel" dir="ltr" value={phoneDraft} onChange={e=>setPhoneDraft(e.target.value)} placeholder="+966501234567"/><small className="field-note">بكود الدولة. بيظهر لفريق المنصة عشان يتواصل معاك على واتساب في أمور الحساب والاشتراك.</small></div><div className="form-actions"><span className="muted-note">{phoneNote}</span><button className="button button-outline button-small" disabled={phoneBusy} onClick={()=>void savePhone()}>حفظ الرقم</button></div><div className="danger-zone"><h3>بياناتك</h3><p className="muted-note">تقدر تنزّل نسخة من كل بياناتك، أو تحذف حسابك نهائيًا.</p><div className="form-actions"><button className="button button-outline button-small" onClick={()=>exportData()}>نزّل نسخة من بياناتك</button><button className="button button-danger button-small" onClick={()=>{setDeleteOpen(true);setDeleteWord('');setDeleteError('')}}>احذف الحساب</button></div>{dataNotice&&<p className="muted-note">{dataNotice}</p>}</div></section>{deleteModal}</div>
 return <div className="generic-page">{isSettings&&<section className="panel workspace-settings"><SectionTitle title="إعدادات مساحة العمل" subtitle="تفضيلات تُحفظ مع المساحة وتؤثر على واجهة الإنشاء."/><div className="field"><span>مستواك في التسويق</span><div className="seg-pair" role="group" aria-label="مستواك في التسويق"><button type="button" className={`seg-option ${store.marketingExpert?'':'is-active'}`} onClick={()=>store.setMarketingExpert(false)}>غير متخصص في التسويق</button><button type="button" className={`seg-option ${store.marketingExpert?'is-active':''}`} onClick={()=>store.setMarketingExpert(true)}>متخصص في التسويق</button></div><small className="field-note">لو متخصص، تظهر أسماء الإطارات في شاشة الإنشاء. غير كده بتختفي وتفضل الاختيارات بلغة العميل.</small></div><div className="field" style={{marginTop:16}}><span>رقم التليفون (واتساب)</span><input type="tel" dir="ltr" value={phoneDraft} onChange={e=>setPhoneDraft(e.target.value)} placeholder="+966501234567"/><small className="field-note">بكود الدولة. بيظهر لفريق المنصة عشان يتواصل معاك على واتساب في أمور الحساب والاشتراك.</small></div><div className="form-actions"><span className="muted-note">{phoneNote}</span><button className="button button-outline button-small" disabled={phoneBusy} onClick={()=>void savePhone()}>حفظ الرقم</button></div><div className="danger-zone"><h3>بياناتك</h3><p className="muted-note">تقدر تنزّل نسخة من كل بياناتك، أو تحذف حسابك نهائيًا.</p><div className="form-actions"><button className="button button-outline button-small" onClick={()=>exportData()}>نزّل نسخة من بياناتك</button><button className="button button-danger button-small" onClick={()=>{setDeleteOpen(true);setDeleteWord('');setDeleteError('')}}>احذف الحساب</button></div>{dataNotice&&<p className="muted-note">{dataNotice}</p>}</div></section>}<div className="welcome-row"><div><div className="eyebrow"><Sparkles size={14}/> مساحة العمل</div><h1>{title}</h1><p>{pageDescription}</p></div>{!isBilling&&<button className="button button-primary" onClick={()=>setShowModal(true)}><Plus size={17}/>{isCreate?'بدء إنشاء محتوى':'إضافة جديد'}</button>}</div>
  {isCreate?<div className="content-studio-layout"><section className="panel brief-panel"><SectionTitle title="ابدأ بطلب جديد" subtitle="أدخل المعلومات الأساسية وسيتولى النظام تجهيز مسار العمل المناسب."/><div className="form-grid"><label className="field"><span>العلامة التجارية</span><select><option>العلامة الرئيسية</option><option>علامة التقنية</option></select></label><label className="field"><span>نوع المحتوى</span><select><option>منشور على وسائل التواصل</option><option>مقال</option><option>إعلان</option><option>بريد إلكتروني</option></select></label><label className="field"><span>الهدف</span><select><option>زيادة الوعي</option><option>التفاعل</option><option>زيادة المبيعات</option><option>التثقيف</option></select></label><label className="field"><span>القناة</span><select><option>Instagram</option><option>LinkedIn</option><option>Facebook</option><option>Website</option></select></label><label className="field full-field"><span>وصف المطلوب</span><textarea rows={5} placeholder="اكتب الفكرة أو الرسالة التي تريد تحويلها إلى محتوى..."/></label><label className="field"><span>لغة المحتوى</span><select><option>العربية</option><option>الإنجليزية</option></select></label><label className="field"><span>اللهجة</span><select><option>العربية الفصحى</option><option>المصرية</option><option>السعودية</option><option>الخليجية</option></select></label></div><div className="form-actions"><span className="muted-note">سيختار النظام نمط الكتابة والمنهج المناسب تلقائيًا.</span><button className="button button-primary" onClick={()=>setNotice('تم حفظ الطلب التجريبي. يمكنك متابعة حالة التوليد عند ربط محرك الذكاء الاصطناعي.')}>تجهيز الطلب <ArrowUpRight size={16}/></button></div>{notice&&<div className="inline-success">{notice}</div>}</section><aside className="panel side-info"><div className="side-info-icon"><Sparkles size={22}/></div><h3>كتابة متوافقة مع علامتك</h3><p>سيستخدم النظام معلومات العلامة ونمط الكتابة المناسب والسياق الذي توفره لإعداد المحتوى.</p><div className="info-divider"/><div className="info-point"><strong>١</strong><span>حدد المطلوب والهدف.</span></div><div className="info-point"><strong>٢</strong><span>أضف المراجع والسياق.</span></div><div className="info-point"><strong>٣</strong><span>راجع الناتج واعتمده.</span></div></aside></div>:<>
   {!isBilling&&<div className="quick-stats"><div className="mini-stat"><span>إجمالي العناصر</span><strong>{isBrand?'3':'24'}</strong></div><div className="mini-stat"><span>نشطة</span><strong>{isBrand?'2':'16'}</strong></div><div className="mini-stat"><span>تحتاج إجراء</span><strong>{isBrand?'1':'4'}</strong></div></div>}
   {isBrand&&<div className="panel dna-overview"><div className="dna-heading"><div><Badge tone="success">النسخة الحالية</Badge><h3>العلامة الرئيسية</h3><p>ملف الهوية والاستراتيجية ونبرة التواصل.</p></div><div className="dna-progress"><strong>86%</strong><span>اكتمال البيانات</span></div></div><div className="dna-sections"><div><span>الهوية والتموضع</span><Badge tone="success">مكتمل</Badge></div><div><span>الجمهور المستهدف</span><Badge tone="success">مكتمل</Badge></div><div><span>نبرة التواصل</span><Badge tone="warning">يحتاج مراجعة</Badge></div><div><span>الرسائل والادعاءات</span><Badge tone="info">قيد المراجعة</Badge></div></div></div>}
   {isBilling&&<><div className="billing-cards"><div className="panel plan-card"><span className="muted-note">الباقة الحالية</span><h2>{plan.label}{plan.managed&&<span className="managed-badge">{MANAGED_BADGE_LABEL}</span>}</h2>{plan.managed&&<p className="managed-note">{MANAGED_BADGE_NOTE}</p>}<Badge tone="success">نشطة</Badge><p>{plan.limit===null?'بلا حد أعلى للمنشورات':'{0} منشور شهريًا'.replace('{0}',arabicDigits(plan.limit))} · {plan.price}</p></div><div className="panel usage-card"><span className="muted-note">استهلاك الشهر الحالي</span><h2>{arabicDigits(usage.percentUsed)}٪</h2>{usage.limit!==null&&<div className="usage-track large"><i style={{width:`${usage.percentUsed}%`}}/></div>}<p>{usage.limit===null?`${arabicDigits(usage.used)} منشور هذا الشهر، والباقة بلا حد أعلى.`:`${arabicDigits(usage.used)} من ${arabicDigits(usage.limit)} منشور · متاح ${arabicDigits(usage.percentAvailable)}٪ حتى نهاية الشهر.`}</p></div></div>
   {(planRequest||requestError)&&<section className="panel plan-request-card">
     <SectionTitle title="طلب الاشتراك" subtitle="الباقة مش بتتفعّل من هنا: الفريق بيراجع الطلب، بيبعت تعليمات الدفع، وبعد التحويل بيفعّل."/>
     {requestError&&<div className="inline-warn">{requestError}</div>}
     {planRequest&&<div className="plan-request-rows">
       <div><span>الباقة المطلوبة</span><strong>{planRequest.planLabel||planById(planRequest.plan).label}</strong></div>
       <div><span>الحالة</span><Badge tone={planRequestTone(planRequest.state)}>{planRequestStateLabel[planRequest.state]}</Badge></div>
       <div><span>اتطلب في</span><strong>{planRequest.createdAt?new Date(planRequest.createdAt).toLocaleDateString('ar-EG-u-nu-arab',{day:'numeric',month:'long',year:'numeric'}):'—'}</strong></div>
     </div>}
     {planRequest?.note?<div className="plan-request-note"><strong>تعليمات الدفع</strong><p>{planRequest.note}</p></div>
       :planRequest?<p className="muted-note">تعليمات الدفع هتظهر هنا بعد ما الفريق يتواصل معاك.</p>:null}
   </section>}
   {plan.managed
  ? <section className="panel"><SectionTitle title="تغيير الباقة" subtitle="باقتك من كتالوج «المنصة + تنفيذ كامل»."/><p className="muted-note">الباقة دي بيديرها الفريق معاك: الترقية أو التغيير بيتظبط بالكلام معاهم، مش من هنا.</p></section>
  : <section className="panel"><SectionTitle title="تغيير الباقة" subtitle="الباقة تحدد عدد المنشورات التي يمكن إنشاؤها كل شهر، وتُحسب من المنشورات الفعلية."/><div className="plan-choices">{APP_PLANS.map(p=><div className="plan-choice" key={p.id}><strong>{p.label}</strong><span>{p.limit===null?'بلا حد أعلى للمنشورات':'{0} منشور شهريًا'.replace('{0}',arabicDigits(p.limit))}</span><span>{p.price}</span><button className="button button-outline button-small" onClick={()=>setPending(p.id)} disabled={p.id===plan.id}>{p.id===plan.id?'باقتك الحالية':'اطلب الباقة'}</button></div>)}</div></section>}
  {isBilling&&<section className="panel">
    <SectionTitle title="المنصة + تنفيذ كامل" subtitle="الفريق بينفذ التصميم والمونتاج والنشر، وإنت بتعتمد. الطلب بيوصل للأدمن، وبعد التفعيل بيشتغل في حسابك."/>
    <div className="plan-choices">
      {MANAGED_PLANS.map(p=><div className="plan-choice" key={p.id}>
        <strong>{p.label}</strong>
        <span>{p.execution.design
          ? `${arabicDigits(p.execution.design)} طلب تصميم${p.execution.motion ? ` · ${arabicDigits(p.execution.motion)} مونتاج` : ' · من غير مونتاج'}`
          : 'نشر وإدارة مع الفريق · من غير تصميم أو مونتاج'}</span>
        <span>{p.price}</span>
        <button className="button button-outline button-small" disabled={requestBusy||plan.id===p.id} onClick={()=>void requestPlan(p.id)}>{plan.id===p.id?'باقتك الحالية':'اطلب'}</button>
      </div>)}
    </div>
    <div className="form-actions">
      <span className="muted-note">الطلب بيروح للأدمن في «طلبات الاشتراك»، وبيرجعلك بتعليمات الدفع.</span>
      <button className="button button-primary" disabled={requestBusy||plan.managed} onClick={()=>void requestPlan(MANAGED_PLANS[0].id)}>{plan.managed?'إنت على باقة تنفيذ كامل':'اطلب باقة تنفيذ كامل'}</button>
    </div>
    {requestError&&<div className="inline-warn">{requestError}</div>}
  </section>}
</>}
   {!isBilling&&<section className="panel table-panel"><SectionTitle title="أحدث العناصر" subtitle="قائمة تجريبية لتوضيح شكل البيانات وإجراءاتها." action={<button className="button button-outline button-small"><SlidersHorizontal size={15}/> تخصيص العرض</button>}/><div className="table-toolbar"><div className="search-field"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ابحث في العناصر..."/></div><button className="button button-outline button-small"><Filter size={15}/> تصفية</button></div><div className="responsive-table"><table><thead><tr><th>الاسم</th><th>النوع</th><th>المسؤول</th><th>آخر تحديث</th><th>الحالة</th><th></th></tr></thead><tbody>{rows.filter(r=>r.name.includes(query)||r.type.includes(query)).map((r,i)=><tr key={i}><td><div className="table-name"><span className="table-file-icon"><FileText size={16}/></span><strong>{r.name}</strong></div></td><td>{r.type}</td><td>{r.owner}</td><td>{r.date}</td><td><Badge tone={r.tone}>{r.status}</Badge></td><td><button className="icon-button"><MoreHorizontal size={18}/></button></td></tr>)}</tbody></table></div><div className="table-footer"><span>عرض {rows.length} من 24 عنصرًا</span><div><button disabled>السابق</button><button className="current-page">1</button><button>2</button><button>3</button><button>التالي</button></div></div></section>}
  </>}
  {pending&&(()=>{const next=APP_PLANS.find(p=>p.id===pending); if(!next) return null; return <div className="modal-backdrop" onClick={()=>setPending(null)}><div className="modal-card plan-confirm" onClick={e=>e.stopPropagation()}>
    <div className="modal-head"><h3>طلب اشتراك</h3><button className="icon-button" onClick={()=>setPending(null)}>×</button></div>
    <p>الباقة مش بتتفعّل فورًا: الطلب بيوصل للفريق، وبيبعتلك تعليمات الدفع، وبعد التحويل بتتفعّل الباقة.</p>
    <div className="plan-confirm-rows">
      <div><span>الباقة الحالية</span><strong>{plan.label}</strong></div>
      <div><span>الباقة الجديدة</span><strong>{next.label}</strong></div>
      <div><span>السعر</span><strong>{next.price}</strong></div>
      <div><span>الحد الشهري</span><strong>{next.limit===null?'بلا حد أعلى للمنشورات':`${arabicDigits(next.limit)} منشور في الشهر`}</strong></div>
    </div>
    <div className="modal-actions">
      <button className="button button-outline" onClick={()=>setPending(null)}>إلغاء</button>
      <button className="button button-primary" disabled={requestBusy} onClick={()=>void requestPlan(next.id)}>{requestBusy?'بيبعت…':'إرسال طلب الاشتراك'}</button>
    </div>
  </div></div>})()}
  {showModal&&<div className="modal-backdrop" onClick={()=>setShowModal(false)}><div className="modal-card" onClick={e=>e.stopPropagation()}><div className="modal-head"><h3>{isCreate?'إنشاء طلب محتوى':'إضافة عنصر جديد'}</h3><button className="icon-button" onClick={()=>setShowModal(false)}>×</button></div><p>هذه نافذة تجريبية. سيتم توصيل الإجراء بالبيانات الفعلية عند استكمال خدمات التطبيق.</p><button className="button button-primary" onClick={()=>setShowModal(false)}>حسنًا</button></div></div>}
  {deleteModal}
 </div>
}
