/**
 * The سياق mark: a viewfinder frame. Four corner arms with an opening in the
 * middle of each side, drawn with borders so the stroke stays even at any size
 * and any aspect ratio, including when the frame wraps the wordmark.
 *
 * Temporary mark. Swapping it later is this file plus public/favicon.svg.
 * Colour comes from `currentColor`.
 */
type BrandMarkProps = {
  /** Square shorthand, px. */
  size?: number | string
  width?: number | string
  height?: number | string
  /** Stroke weight in px. */
  stroke?: number
  /** Length of each corner arm in px. The middle opening is the side minus 2 x arm. */
  arm?: number
  title?: string
  className?: string
}

const px = (v: number | string | undefined) => (typeof v === 'number' ? `${v}px` : v)

export function BrandMark({
  size = 17,
  width,
  height,
  stroke = 2.4,
  arm = 11,
  title,
  className,
}: BrandMarkProps) {
  const style = {
    width: px(width ?? size),
    height: px(height ?? size),
    ['--bm-stroke' as string]: `${stroke}px`,
    ['--bm-arm' as string]: `${arm}px`,
  } as React.CSSProperties

  return <span
    className={className ? `brand-mark ${className}` : 'brand-mark'}
    style={style}
    role={title ? 'img' : undefined}
    aria-label={title}
    aria-hidden={title ? undefined : true}
  >
    <i /><i /><i /><i />
  </span>
}
