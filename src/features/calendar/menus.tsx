import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

// قايمة منسدلة بتتقفل بأي طريقة طبيعية: اختيار عنصر، ضغطة بره القايمة، أو Esc.
// من غير ده القايمة بتفضل مفتوحة فوق الجدول بعد ما تختار.
export function useDismissRef<T extends HTMLElement>(open: boolean, close: () => void) {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent | TouchEvent) => {
      const node = event.target as Node
      if (ref.current && !ref.current.contains(node)) close()
    }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, close])
  return ref
}

/** زر بيفتح قايمة، والقايمة بتتقفل بعد الاختيار أو بالضغط بره أو بـEsc. */
export function PickerMenu({ label, icon, disabled, wrapClass = 'cal-library', buttonClass = 'cal-lib-btn', menuClass = 'cal-lib-menu', children }: {
  label: ReactNode
  icon?: ReactNode
  disabled?: boolean
  wrapClass?: string
  buttonClass?: string
  menuClass?: string
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const ref = useDismissRef<HTMLDivElement>(open, close)
  return <div className={wrapClass} ref={ref}>
    <button type="button" className={buttonClass} disabled={disabled} aria-expanded={open} onClick={() => setOpen(value => !value)}>
      {icon}{label}
    </button>
    {open && <div className={menuClass}>{children(close)}</div>}
  </div>
}

/** <details> بيتقفل بعنوانه بس؛ ده بيقفله كمان بالضغط بره وبـEsc. */
export function DismissableDetails({ className, summary, children }: { className?: string; summary: ReactNode; children: ReactNode }) {
  const details = useRef<HTMLDetailsElement>(null)
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const ref = useDismissRef<HTMLDivElement>(open, close)
  useEffect(() => {
    if (details.current && details.current.open !== open) details.current.open = open
  }, [open])
  return <div ref={ref}>
    <details className={className} ref={details} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>{summary}</summary>
      {children}
    </details>
  </div>
}
