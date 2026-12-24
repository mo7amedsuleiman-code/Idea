import { useState } from 'react'
import { Plus, Search, Filter, MoreHorizontal, FileText, FolderKanban, Sparkles, ArrowUpRight, SlidersHorizontal } from 'lucide-react'
import { Badge } from '../components/ui/Badge'
import { SectionTitle } from '../components/ui/SectionTitle'
import { arabicDigits } from '../data/brand'
import { useBrandData } from './brand/store'
import { APP_PLANS } from './plan'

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
 const {plan,usage,setPlan}=store
 const isCreate=path.includes('content-studio')
 const isBrand=path.includes('brand-intelligence')
 const isBilling=path.includes('billing')
 const pageDescription=isCreate?'حوّل أفكارك إلى محتوى متوافق مع هوية علامتك التجارية.':isBrand?'إدارة هوية العلامة التجارية ومصادر معلوماتها وإصداراتها.':isBilling?'تابع باقتك واستهلاك مساحة العمل والفواتير.':`إدارة ومتابعة ${title} داخل مساحة العمل.`
 return <div className="generic-page"><div className="welcome-row"><div><div className="eyebrow"><Sparkles size={14}/> مساحة العمل</div><h1>{title}</h1><p>{pageDescription}</p></div>{!isBilling&&<button className="button button-primary" onClick={()=>setShowModal(true)}><Plus size={17}/>{isCreate?'بدء إنشاء محتوى':'إضافة جديد'}</button>}</div>
  {isCreate?<div className="content-studio-layout"><section className="panel brief-panel"><SectionTitle title="ابدأ بطلب جديد" subtitle="أدخل المعلومات الأساسية وسيتولى النظام تجهيز مسار العمل المناسب."/><div className="form-grid"><label className="field"><span>العلامة التجارية</span><select><option>العلامة الرئيسية</option><option>علامة التقنية</option></select></label><label className="field"><span>نوع المحتوى</span><select><option>منشور على وسائل التواصل</option><option>مقال</option><option>إعلان</option><option>بريد إلكتروني</option></select></label><label className="field"><span>الهدف</span><select><option>زيادة الوعي</option><option>التفاعل</option><option>زيادة المبيعات</option><option>التثقيف</option></select></label><label className="field"><span>القناة</span><select><option>Instagram</option><option>LinkedIn</option><option>Facebook</option><option>Website</option></select></label><label className="field full-field"><span>وصف المطلوب</span><textarea rows={5} placeholder="اكتب الفكرة أو الرسالة التي تريد تحويلها إلى محتوى..."/></label><label className="field"><span>لغة المحتوى</span><select><option>العربية</option><option>الإنجليزية</option></select></label><label className="field"><span>اللهجة</span><select><option>العربية الفصحى</option><option>المصرية</option><option>السعودية</option><option>الخليجية</option></select></label></div><div className="form-actions"><span className="muted-note">سيختار النظام نمط الكتابة والمنهج المناسب تلقائيًا.</span><button className="button button-primary" onClick={()=>setNotice('تم حفظ الطلب التجريبي. يمكنك متابعة حالة التوليد عند ربط محرك الذكاء الاصطناعي.')}>تجهيز الطلب <ArrowUpRight size={16}/></button></div>{notice&&<div className="inline-success">{notice}</div>}</section><aside className="panel side-info"><div className="side-info-icon"><Sparkles size={22}/></div><h3>كتابة متوافقة مع علامتك</h3><p>سيستخدم النظام معلومات العلامة ونمط الكتابة المناسب والسياق الذي توفره لإعداد المحتوى.</p><div className="info-divider"/><div className="info-point"><strong>١</strong><span>حدد المطلوب والهدف.</span></div><div className="info-point"><strong>٢</strong><span>أضف المراجع والسياق.</span></div><div className="info-point"><strong>٣</strong><span>راجع الناتج واعتمده.</span></div></aside></div>:<>
   {!isBilling&&<div className="quick-stats"><div className="mini-stat"><span>إجمالي العناصر</span><strong>{isBrand?'3':'24'}</strong></div><div className="mini-stat"><span>نشطة</span><strong>{isBrand?'2':'16'}</strong></div><div className="mini-stat"><span>تحتاج إجراء</span><strong>{isBrand?'1':'4'}</strong></div></div>}
   {isBrand&&<div className="panel dna-overview"><div className="dna-heading"><div><Badge tone="success">الإصدار النشط V1.4</Badge><h3>العلامة الرئيسية</h3><p>ملف الهوية والاستراتيجية ونبرة التواصل.</p></div><div className="dna-progress"><strong>86%</strong><span>اكتمال البيانات</span></div></div><div className="dna-sections"><div><span>الهوية والتموضع</span><Badge tone="success">مكتمل</Badge></div><div><span>الجمهور المستهدف</span><Badge tone="success">مكتمل</Badge></div><div><span>نبرة التواصل</span><Badge tone="warning">يحتاج مراجعة</Badge></div><div><span>الرسائل والادعاءات</span><Badge tone="info">قيد المراجعة</Badge></div></div></div>}
   {isBilling&&<><div className="billing-cards"><div className="panel plan-card"><span className="muted-note">الباقة الحالية</span><h2>{plan.label}</h2><Badge tone="success">نشطة</Badge><p>{plan.limit===null?'بلا حد أعلى للمنشورات':'{0} منشور شهريًا'.replace('{0}',arabicDigits(plan.limit))} · {plan.price}</p></div><div className="panel usage-card"><span className="muted-note">استهلاك الشهر الحالي</span><h2>{arabicDigits(usage.percentUsed)}٪</h2>{usage.limit!==null&&<div className="usage-track large"><i style={{width:`${usage.percentUsed}%`}}/></div>}<p>{usage.limit===null?`${arabicDigits(usage.used)} منشور هذا الشهر، والباقة بلا حد أعلى.`:`${arabicDigits(usage.used)} من ${arabicDigits(usage.limit)} منشور · متاح ${arabicDigits(usage.percentAvailable)}٪ حتى نهاية الشهر.`}</p></div></div>
   <section className="panel"><SectionTitle title="تغيير الباقة" subtitle="الباقة تحدد عدد المنشورات التي يمكن إنشاؤها كل شهر، وتُحسب من المنشورات الفعلية."/><div className="plan-choices">{APP_PLANS.map(p=><div className="plan-choice" key={p.id}><strong>{p.label}</strong><span>{p.limit===null?'بلا حد أعلى للمنشورات':'{0} منشور شهريًا'.replace('{0}',arabicDigits(p.limit))}</span><span>{p.price}</span><button className="button button-outline button-small" onClick={()=>setPending(p.id)} disabled={p.id===plan.id}>{p.id===plan.id?'باقتك الحالية':'اختيار الباقة'}</button></div>)}</div></section></>}
   {!isBilling&&<section className="panel table-panel"><SectionTitle title="أحدث العناصر" subtitle="قائمة تجريبية لتوضيح شكل البيانات وإجراءاتها." action={<button className="button button-outline button-small"><SlidersHorizontal size={15}/> تخصيص العرض</button>}/><div className="table-toolbar"><div className="search-field"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ابحث في العناصر..."/></div><button className="button button-outline button-small"><Filter size={15}/> تصفية</button></div><div className="responsive-table"><table><thead><tr><th>الاسم</th><th>النوع</th><th>المسؤول</th><th>آخر تحديث</th><th>الحالة</th><th></th></tr></thead><tbody>{rows.filter(r=>r.name.includes(query)||r.type.includes(query)).map((r,i)=><tr key={i}><td><div className="table-name"><span className="table-file-icon"><FileText size={16}/></span><strong>{r.name}</strong></div></td><td>{r.type}</td><td>{r.owner}</td><td>{r.date}</td><td><Badge tone={r.tone}>{r.status}</Badge></td><td><button className="icon-button"><MoreHorizontal size={18}/></button></td></tr>)}</tbody></table></div><div className="table-footer"><span>عرض {rows.length} من 24 عنصرًا</span><div><button disabled>السابق</button><button className="current-page">1</button><button>2</button><button>3</button><button>التالي</button></div></div></section>}
  </>}
  {pending&&(()=>{const next=APP_PLANS.find(p=>p.id===pending); if(!next) return null; return <div className="modal-backdrop" onClick={()=>setPending(null)}><div className="modal-card plan-confirm" onClick={e=>e.stopPropagation()}>
    <div className="modal-head"><h3>تأكيد تغيير الباقة</h3><button className="icon-button" onClick={()=>setPending(null)}>×</button></div>
    <p>الباقة بتتغير فورًا، والحد الشهري بيبدأ يتحسب من الشهر الجاري.</p>
    <div className="plan-confirm-rows">
      <div><span>الباقة الحالية</span><strong>{plan.label}</strong></div>
      <div><span>الباقة الجديدة</span><strong>{next.label}</strong></div>
      <div><span>السعر</span><strong>{next.price}</strong></div>
      <div><span>الحد الشهري</span><strong>{next.limit===null?'بلا حد أعلى للمنشورات':`${arabicDigits(next.limit)} منشور في الشهر`}</strong></div>
    </div>
    <div className="modal-actions">
      <button className="button button-outline" onClick={()=>setPending(null)}>إلغاء</button>
      <button className="button button-primary" onClick={()=>{setPlan(next.id); setPending(null); setNotice(`باقتك بقت ${next.label} · ${next.price}`)}}>تأكيد التغيير</button>
    </div>
  </div></div>})()}
  {showModal&&<div className="modal-backdrop" onClick={()=>setShowModal(false)}><div className="modal-card" onClick={e=>e.stopPropagation()}><div className="modal-head"><h3>{isCreate?'إنشاء طلب محتوى':'إضافة عنصر جديد'}</h3><button className="icon-button" onClick={()=>setShowModal(false)}>×</button></div><p>هذه نافذة تجريبية. سيتم توصيل الإجراء بالبيانات الفعلية عند استكمال خدمات التطبيق.</p><button className="button button-primary" onClick={()=>setShowModal(false)}>حسنًا</button></div></div>}
 </div>
}
