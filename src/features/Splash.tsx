import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { BrandMark } from '../components/BrandMark'
import { SPLASH_BADGE, SPLASH_DEF, SPLASH_HERO } from './splash-copy'
import '../styles/public.css'

const DEFAULT_TITLE = 'منصة إدارة العلامة والمحتوى'

// Wording lives in ./splash-copy.ts. This file only renders it.
const L1 = [SPLASH_HERO.before, SPLASH_HERO.highlight] as const
const L2 = SPLASH_HERO.after
export const SPLASH_LINE = `${SPLASH_HERO.before}${SPLASH_HERO.highlight} ${SPLASH_HERO.after}`
const SPEED = 34

export function Splash() {
  const [n, setN] = useState<[number, number, number]>([0, 0, 0])
  const [lit, setLit] = useState(false)
  const [ready, setReady] = useState(false)
  const timers = useRef<number[]>([])
  const done = useRef(false)

  useEffect(() => {
    document.title = 'سياق — منصة ذكاء العلامة وصناعة المحتوى'
    return () => { document.title = DEFAULT_TITLE }
  }, [])

  useEffect(() => {
    const clear = () => { timers.current.forEach(clearTimeout); timers.current = [] }
    const finish = () => {
      if (done.current) return
      done.current = true
      clear()
      setN([L1[0].length, L1[1].length, L2.length])
      setLit(true)
      setReady(true)
    }
    const at = (ms: number, fn: () => void) => { timers.current.push(window.setTimeout(fn, ms)) }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { finish() }
    else {
      // Guard: the font-ready promise and the 1200ms fallback both call start().
      // Without this the fallback fires after typing has begun and restarts the
      // sequence from zero, which emptied line two mid-playback.
      let started = false
      const start = () => {
        if (started || done.current) return
        started = true
        setReady(true)
        let t = 320
        const type = (i: number, text: string, then: () => void) => {
          for (let k = 1; k <= text.length; k++) {
            at(t + k * SPEED, () => setN(prev => { const c = [...prev] as [number, number, number]; c[i] = k; return c }))
          }
          t += text.length * SPEED
          at(t, then)
        }
        type(0, L1[0], () => type(1, L1[1], () => {
          at(40, () => setLit(true))
          type(2, L2, () => { at(300, () => { done.current = true }) })
        }))
      }
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(start)
        at(1200, start)
      } else start()
    }

    const onTap = () => finish()
    window.addEventListener('pointerdown', onTap, { passive: true })
    return () => { clear(); window.removeEventListener('pointerdown', onTap) }
  }, [])

  // The caret only exists once its own line has characters: never a bar hanging
  // alone at the start of an empty line.
  const caret = (i: number) => {
    if (i === 0) return n[0] > 0 && n[0] < L1[0].length ? ' is-caret' : ''
    if (i === 1) return n[0] === L1[0].length && n[1] > 0 && n[1] < L1[1].length ? ' is-caret' : ''
    return n[1] === L1[1].length && n[2] > 0 && n[2] < L2.length ? ' is-caret' : ''
  }

  return <div className={`pub-page pub-splash ${ready ? 'is-ready' : ''}`}>
    <div className="pub-splash-inner">
      <Link className="pub-splash-brand" to="/" aria-label="سياق">
        <span className="pub-splash-lockup">
          <BrandMark className="pub-splash-frame" width="100%" height="100%" stroke={2.4} arm={12} />
          <span className="pub-splash-wordmark">سياق</span>
        </span>
      </Link>

      <span className="pub-splash-badge"><i />{SPLASH_BADGE}</span>

      <h1 className="pub-splash-line" aria-label={`${L1[0]}${L1[1]} ${L2}`}>
        <span className="pub-ln" aria-hidden="true">
          <span className="pub-ghost">{L1[0]}{L1[1]}</span>
          <span className="pub-typed">
            <span className={caret(0)}>{L1[0].slice(0, n[0])}</span>
            <span className={`pub-ph ${lit ? 'is-lit' : ''}`}>
              <span className="pub-hl" />
              <span className={`pub-ph-t${caret(1)}`}>{L1[1].slice(0, n[1])}</span>
            </span>
          </span>
        </span>
        <span className="pub-ln" aria-hidden="true">
          <span className="pub-ghost">{L2}</span>
          <span className="pub-typed"><span className={caret(2)}>{L2.slice(0, n[2])}</span></span>
        </span>
      </h1>

      <p className="pub-splash-def">{SPLASH_DEF}</p>

      <div className="pub-splash-actions">
        <Link className="pub-splash-cta" to="/dashboard">ابدأ الآن<ArrowLeft size={18} /></Link>
        <Link className="pub-splash-cta2" to="/welcome">كيف يعمل</Link>
      </div>

    </div>
  </div>
}
