// جدول الهدف ← الإطار، ومنه بيشتغل الاختيار في الوركر.
//
// ده **نسخة** من جدول الوركر (GOAL_FRAMEWORKS في siyaq-worker)، وموجودة هنا
// عشان الشاشة تقول قبل التوليد أي إطار هيستخدم، من غير أي نداء. الترتيب هو
// التفضيل: أول إطار في القايمة موجود في مكتبة الحساب هو اللي الوركر بياخده.
//
// لو الجدولين اختلفوا، الوركر هو الحقيقة والشاشة هي اللي تبقى غلط — فأي تعديل
// في الوركر لازم يتكرر هنا في نفس الكوميت.
export const GOAL_FRAMEWORKS: Record<string, string[]> = {
  awareness: ['mkt-aida', 'mkt-star', 'mkt-hook-situation-question-invite', 'mkt-5ws-h', 'mkt-old-way-new-way'],
  engagement: ['mkt-acca', 'mkt-scqa', 'mkt-quest', 'mkt-what-so-what', 'mkt-hook-situation-question-invite'],
  sales: ['mkt-pas', 'mkt-aida', 'mkt-pastor', 'mkt-pasona', 'mkt-problem-impact-solution', 'mkt-aidca'],
  education: ['mkt-what-so-what', 'mkt-5ws-h', 'mkt-feature-to-benefit', 'tech-how-to', 'tech-conceptual-explanation'],
  trust: ['mkt-claim-evidence-reasoning', 'mkt-story-problem-resolution', 'mkt-pixar-story-spine', 'mkt-storybrand', 'corp-executive-statement'],
}

/** أول إطار في تفضيل الهدف موجود في القايمة اللي رجعت من الوركر.
 *  القايمة نفسها متفلترة بالهدف ونوع المحتوى، فاللي يطلع هنا هو اللي الوركر
 *  هياخده. لو مفيش، بيرجع null — والشاشة تقولها بصراحة بدل ما تخمّن. */
export const resolveGoalFramework = <T extends { id: string }>(goal: string | null | undefined, list: T[]): T | null => {
  const key = String(goal ?? '').trim().toLowerCase()
  const order = GOAL_FRAMEWORKS[key]
  if (!order || !list.length) return null
  for (const id of order) {
    const hit = list.find(item => item.id === id)
    if (hit) return hit
  }
  return null
}
