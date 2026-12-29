import type { ReactNode } from 'react'

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 max-w-2xl">
        <h1 className="text-balance font-display text-[1.75rem] font-bold leading-[1.02] tracking-[-0.045em] text-ink sm:text-[2rem]">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 text-pretty text-[0.8125rem] leading-5 text-ink-soft">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
