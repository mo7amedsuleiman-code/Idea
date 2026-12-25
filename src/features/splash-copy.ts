// All splash copy in one place. Swap the strings here; nothing else needs to
// change, and no string can move the layout: the hero keeps a reserved height
// and the description and buttons keep their own blocks, so a longer line grows
// the page downward instead of shifting anything above it.
//
// نسختان للهيرو، والمختار واحد بس اللي بيتنشر: HERO_ACTIVE تحت. النسخة التانية
// بتفضل هنا كبديل جاهز، ومفيش أي حاجة تانية في الصفحة بتتغير بينهم.

export type HeroCopy = {
  /** السطر الأول من العنوان، بالغامق */
  line1: string
  /** السطر التاني، بالأزرق */
  line2: string
  /** وصف من سطرين تحت العنوان */
  def: string
}

// النسخة الأولى: الرسالة نفسها — المحتوى مش برومبت واحد.
export const HERO_A: HeroCopy = {
  line1: 'المحتوى ليس Prompt واحدًا',
  line2: 'قبله شغل، وبعده شغل',
  def: 'يبدأ بفهم علامتك وسوقك، وينتهي بمراجعتك واعتمادك. والأداة تكتب في المنتصف بذكاء، لا تحلّ محلّك.',
}

// النسخة التانية: الفايدة — هوية العلامة هي اللي بتكتب.
export const HERO_B: HeroCopy = {
  line1: 'كل نص يخرج من هوية علامتك',
  line2: 'من Brief إلى Caption',
  def: 'نبني هوية علامتك مرة واحدة، ثم يخرج منها كل نص: Stories وReels وCarousel وCaption بنبرة سوقك. تراجع وتعتمد قبل النشر.',
}

/** النسخة اللي بتظهر على الصفحة */
export const HERO_ACTIVE: 'a' | 'b' = 'b'
const HEROES: Record<'a' | 'b', HeroCopy> = { a: HERO_A, b: HERO_B }
export const HERO: HeroCopy = HEROES[HERO_ACTIVE]

// Pill above the hero. One short line only — it is a pill, not a paragraph.
export const SPLASH_BADGE = 'منصة محتوى تعرف علامتك وسوقك'
