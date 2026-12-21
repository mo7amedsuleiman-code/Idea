// All splash copy in one place. Swap the strings here; nothing else needs to
// change, and no string can move the layout: the hero keeps a reserved two-line
// height and the description and buttons keep their own blocks, so a longer
// line grows the page downward instead of shifting anything above it.

// Pill above the hero. One short line only — it is a pill, not a paragraph.
export const SPLASH_BADGE = 'أداة كتابة عربية تعرف علامتك'

// Hero. `before` + `highlight` are line one, `after` is line two.
// The break between them is editorial: keep `before` and `highlight` short
// enough to sit on one line at 390px. Only `highlight` gets the block.
export const SPLASH_HERO = {
  before: 'اكتب ',
  highlight: 'بصوت علامتك',
  after: 'لا بصوت الآلة.',
}

// Paragraph under the hero.
export const SPLASH_DEF = 'لا تبدأ من الصفر في كل مرة. ابنِ هوية علامتك مرة واحدة — معجمها ونبرتها وقواعدها — ثم يخرج منها كل محتوى، وأنت تراجع وتعتمد.'
