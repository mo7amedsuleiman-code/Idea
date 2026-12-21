// Whole-word replacement for the market lexicon.
//
// Arabic attaches possessives and prepositions to the word: «إبريقك» is
// «إبريق» + «ك». A plain substring swap turns it into «دلةك», which is broken
// Arabic — worse than leaving the original word in place. So a term is only
// replaced when it stands alone, and an inflected form is reported for a human
// decision instead of being rewritten.

const EDGE = '\\s،.:؛!؟\\-–—()\\[\\]{}«»"\'…\\n'

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export interface Swap {
  text: string
  count: number
}

export function replaceWholeWord(text: string, from: string, to: string): Swap {
  if (!from) return { text, count: 0 }
  const pattern = new RegExp(`(^|[${EDGE}])(${escape(from)})(?=$|[${EDGE}])`, 'g')
  let count = 0
  const out = text.replace(pattern, (_match, edge: string) => {
    count += 1
    return `${edge}${to}`
  })
  return { text: out, count }
}

export function hasWholeWord(text: string, word: string): boolean {
  if (!word) return false
  const pattern = new RegExp(`(^|[${EDGE}])${escape(word)}(?=$|[${EDGE}])`)
  return pattern.test(text)
}

// The word appears, but only inside a longer word, so it cannot be swapped
// mechanically.
export function hasInsideWord(text: string, word: string): boolean {
  if (!word) return false
  return text.includes(word) && !hasWholeWord(text, word)
}
