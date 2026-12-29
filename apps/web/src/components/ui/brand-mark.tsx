import { cn } from '@/lib/cn'

type BrandMarkProps = {
  className?: string
  /** Draw the rounded carbon tile behind the orrery glyph. */
  tile?: boolean
}

export function BrandMark({ className, tile = true }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      role="img"
      aria-label="Orrery"
      className={cn('size-10 shrink-0', className)}
    >
      {tile && (
        <rect
          x="1"
          y="1"
          width="46"
          height="46"
          rx="9"
          fill="#0A0A0A"
          stroke="#FFFFFF"
          strokeOpacity="0.16"
        />
      )}

      <g fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeWidth="1.5">
        <ellipse
          cx="24"
          cy="24"
          rx="15.75"
          ry="5.8"
          transform="rotate(-26 24 24)"
          strokeOpacity={tile ? 0.72 : 0.8}
        />
        <ellipse
          cx="24"
          cy="24"
          rx="15.75"
          ry="5.8"
          transform="rotate(30 24 24)"
          strokeOpacity={tile ? 0.34 : 0.45}
        />
      </g>

      <circle cx="24" cy="24" r="6.2" fill="#FFFFFF" />
      <circle cx="24" cy="24" r="2.05" fill="#0A0A0A" />
      <circle cx="35.8" cy="28" r="1.8" fill="#FFFFFF" />
      <circle cx="12.9" cy="14.75" r="1.45" fill="#FFFFFF" />
    </svg>
  )
}
