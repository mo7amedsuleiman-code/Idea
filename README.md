# Frontend — Brand & Content Platform

واجهة أولية عربية (RTL) لمنصة إدارة ذكاء العلامة التجارية وصناعة المحتوى.

## التقنية
- React + TypeScript
- Vite
- React Router
- Lucide React
- Recharts
- CSS Design Tokens (بدون ربط Backend)

## التشغيل
1. ثبّت Node.js إصدار LTS.
2. فك ضغط المشروع.
3. افتح Terminal داخل مجلد المشروع.
4. نفّذ:

```bash
npm install
npm run dev
```

5. افتح الرابط المحلي الذي يظهره Vite.

## بناء نسخة الإنتاج

```bash
npm run build
npm run preview
```

## ما يتضمنه الإصدار الأول
- واجهة عربية واتجاه RTL من مستوى HTML.
- Application Shell مع Sidebar قابلة للطي وMobile Drawer.
- Workspace Switcher وBrand Switcher تجريبيان.
- البحث والتنبيهات وقائمة المستخدم.
- Dashboard تفاعلية ببيانات تجريبية ورسم بياني.
- صفحات أولية للأقسام الرئيسية عبر قوالب قابلة لإعادة الاستخدام.
- Content Brief تجريبي.
- Brand DNA overview تجريبي.
- جداول وفلاتر ونوافذ توضيحية.
- تصميم Responsive.

## حدود الإصدار
هذا Frontend prototype وليس منتجًا متصلًا بخادم. لا يوجد تسجيل دخول حقيقي أو صلاحيات أمنية أو حفظ دائم أو توليد AI أو دفع أو تكاملات فعلية. هذه الخدمات تحتاج Backend وربطًا بمزوديها لاحقًا. بيانات الواجهة الحالية تجريبية.

## بنية المشروع
- `src/app`: التطبيق والمسارات.
- `src/components`: المكونات المشتركة.
- `src/features`: الشاشات والميزات.
- `src/data`: بيانات التنقل التجريبية.
- `src/styles`: Design Tokens والتنسيقات العامة.
