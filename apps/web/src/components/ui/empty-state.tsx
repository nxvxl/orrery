import { Check, Sparkles, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

type EmptyStateProps = {
  eyebrow: string
  title: string
  description: string
  icon: LucideIcon
  planned: string[]
  children?: ReactNode
}

export function EmptyState({
  eyebrow,
  title,
  description,
  icon: Icon,
  planned,
  children,
}: EmptyStateProps) {
  return (
    <section className="flex flex-1 flex-col overflow-hidden rounded-card border border-line/80 bg-surface shadow-card">
      <div className="flex flex-1 flex-col gap-8 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between lg:gap-12 lg:p-10">
        <div className="max-w-xl">
          <span className="inline-flex items-center gap-2 rounded-full bg-neutral-900/[0.06] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-800">
            <Sparkles className="size-3.5" aria-hidden="true" />
            {eyebrow}
          </span>
          <h2 className="mt-5 font-display text-3xl font-medium leading-tight tracking-tight text-ink sm:text-4xl">
            {title}
          </h2>
          <p className="mt-4 text-sm leading-6 text-ink-soft sm:text-base">{description}</p>
          {children}
        </div>

        <div className="relative flex size-40 shrink-0 items-center justify-center self-start rounded-[2rem] bg-neutral-900 text-white sm:size-48 lg:self-center">
          <div aria-hidden="true" className="absolute inset-4 rounded-full border border-neutral-200/10" />
          <div aria-hidden="true" className="absolute inset-9 rounded-full border border-neutral-200/10" />
          <Icon className="relative size-12 sm:size-14" strokeWidth={1.4} aria-hidden="true" />
          <span aria-hidden="true" className="absolute right-8 top-8 size-2 rounded-full bg-white" />
        </div>
      </div>

      <div className="border-t border-line/70 bg-neutral-200/70 px-6 py-5 sm:px-8 lg:px-10">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-faint">
          Planned for this module
        </p>
        <ul className="mt-3 grid gap-2.5 text-sm text-ink-soft sm:grid-cols-3 sm:gap-5">
          {planned.map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-white text-neutral-950">
                <Check className="size-3" strokeWidth={3} aria-hidden="true" />
              </span>
              <span className="leading-5">{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
