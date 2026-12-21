// All splash copy in one place. Swap the strings here; nothing else needs to
// change, and no string can move the layout: the hero keeps a reserved two-line
// height and the description and buttons keep their own blocks, so a longer
// line grows the page downward instead of shifting anything above it.

// Pill above the hero. One short line only — it is a pill, not a paragraph.
export const SPLASH_BADGE = 'منصة كتابة تعرف علامتك وسوقك'

// Hero. `before` + `highlight` are line one, `after` is line two.
// The break between them is editorial: keep `before` and `highlight` short
// enough to sit on one line at 390px. Only `highlight` gets the block.
export const SPLASH_HERO = {
  before: 'اكتب ',
  highlight: 'بهوية علامتك',
  after: 'لا بقالب جاهز.',
}

// Paragraph under the hero. Kept in three parts so one phrase can carry the
// accent colour; the sentence itself is `LEAD + EMPHASIS + TAIL`, unchanged.
export const SPLASH_DEF_LEAD = 'لا تبدأ من الصفر في كل مرة. ابنِ هوية علامتك مرة واحدة، ثم يخرج منها المحتوى '
export const SPLASH_DEF_EMPHASIS = 'بضغطة زر واحدة'
export const SPLASH_DEF_TAIL = '، وأنت تراجع وتعتمد.'
export const SPLASH_DEF = SPLASH_DEF_LEAD + SPLASH_DEF_EMPHASIS + SPLASH_DEF_TAIL
