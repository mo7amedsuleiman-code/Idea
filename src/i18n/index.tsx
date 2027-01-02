// لغة الواجهة: عربي أو إنجليزي، والاتجاه بيتقلب معاها.
//
// المفتاح هو النص العربي نفسه. يعني `t('اعتماد')` بترجّع «Approve» في الإنجليزي،
// و«اعتماد» زي ما هي في العربي. السبب: العربي هو الأصل والمصدر الوحيد للنص،
// فأي سطر لسه ما اتترجمش بيظهر عربي بدل ما يختفي أو يطلع مفتاح خام.
//
// `t` دالة على مستوى الموديول (مش هوك) عشان تشتغل جوه أي مكوّن من غير ما نلفّ
// كل ملف: الصفحة بتنده `useLang()` مرة واحدة، والتبديل بيعيد رسم الشجرة كلها.

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { EN } from './en'

export type Lang = 'ar' | 'en'

const STORE_KEY = 'siyaq.ui.lang'

/** اللغة المحفوظة على الجهاز. الافتراضي عربي، ومفيش تخمين من لغة المتصفح:
 *  المنتج عربي الأول، والإنجليزي اختيار صريح. */
export const readLang = (): Lang => {
  try { return localStorage.getItem(STORE_KEY) === 'en' ? 'en' : 'ar' } catch { return 'ar' }
}

export const dirOf = (lang: Lang): 'rtl' | 'ltr' => (lang === 'en' ? 'ltr' : 'rtl')

/** الاتجاه واللغة على <html> — بتتنادى قبل أول رسم وفي كل تبديل. */
export const applyLang = (lang: Lang) => {
  const el = document.documentElement
  el.lang = lang
  el.dir = dirOf(lang)
  document.title = lang === 'en' ? 'Arab Content Arena — brand content platform' : 'Arab Content Arena: منصة كتابة العلامة وصناعة المحتوى'
}

let current: Lang = 'ar'
const listeners = new Set<() => void>()

export const getLang = () => current

export const setLang = (lang: Lang) => {
  if (lang === current) return
  current = lang
  try { localStorage.setItem(STORE_KEY, lang) } catch { /* private mode: the screen still switches */ }
  applyLang(lang)
  for (const fn of listeners) fn()
}

/**
 * النص بالإنجليزي لو موجود.
 * - في التطوير، النص اللي لسه ما اتترجمش بيظهر معلَّم (⟦…⟧) عشان يتشاف.
 * - في الإنتاج بيرجع عربي بهدوء: العميل ما يشوفش علامة ناقصة.
 * - الوسيط التاني اختياري: `t('اعتماد', 'status')` بيدوّر على `اعتماد#status`
 *   الأول، عشان كلمة واحدة تحتاج إنجليزي مختلف في مكانين.
 */
export const t = (ar: string, hint?: string): string => {
  if (current === 'ar') return ar
  const key = hint ? `${ar}#${hint}` : ar
  const hit = EN[key] ?? (hint ? EN[ar] : undefined)
  if (hit !== undefined && hit !== '') return hit
  return import.meta.env.DEV ? `⟦${ar}⟧` : ar
}

/** قالب بعدد: بيختار صيغة المفرد لما العدد ١، والجمع لأي عدد تاني.
 *  عشان «1 edit» ما تطلعش «1 edits» في الإنجليزي. */
export const tn = (n: number, arOne: string, arMany: string, vars: Record<string, string | number> = {}): string =>
  tf(n === 1 ? arOne : arMany, { n: num(n), ...vars })

/** نفس `t` لكن بقالب: {n} و{name} بيتغيّروا بالقيم. */
export const tf = (ar: string, vars: Record<string, string | number>): string =>
  t(ar).replace(/\{(\w+)\}/g, (all, key) => (vars[key] === undefined ? all : String(vars[key])))

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'

/** الأرقام: لاتينية في الإنجليزي، عربية في العربي. */
export const num = (value: number | string): string => {
  const text = String(value)
  return current === 'en' ? text : text.replace(/\d/g, d => AR_DIGITS[Number(d)])
}

/** التاريخ والوقت بلغة الواجهة: أسماء الشهور بتتغيّر معاها. */
export const dateText = (iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }): string => {
  const at = new Date(iso)
  if (isNaN(at.getTime())) return ''
  return at.toLocaleString(current === 'en' ? 'en-GB' : 'ar-EG', opts)
}

type LangCtx = { lang: Lang; setLang: (lang: Lang) => void }
const Ctx = createContext<LangCtx>({ lang: 'ar', setLang })

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setState] = useState<Lang>(() => {
    const stored = readLang()
    current = stored
    return stored
  })
  // أول رسم: الاتجاه واللغة على <html> قبل أي حاجة.
  useEffect(() => { applyLang(lang) }, [lang])
  const value = useMemo<LangCtx>(() => ({
    lang,
    setLang: next => { setLang(next); setState(next) },
  }), [lang])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/** الصفحة بتنده الهوك ده مرة واحدة، وبالتالي بتترسم تاني لما اللغة تتغيّر. */
export function useLang() {
  const ctx = useContext(Ctx)
  // اشتراك مباشر كمان، عشان أي مكوّن بره الـProvider (أو اتنده قبل ما يتلف) يفضل مظبوط.
  const [, force] = useState(0)
  useEffect(() => {
    const fn = () => force(v => v + 1)
    listeners.add(fn)
    return () => { listeners.delete(fn) }
  }, [])
  return { lang: ctx.lang, setLang: ctx.setLang, dir: dirOf(ctx.lang), t, num, dateText }
}
