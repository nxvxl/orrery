import { Compass } from 'lucide-react'
import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <section className="flex flex-1 flex-col items-center justify-center rounded-panel border border-line bg-surface px-6 py-16 text-center shadow-panel">
      <span className="flex size-16 items-center justify-center rounded-[1.4rem] bg-neutral-900 text-white">
        <Compass className="size-7" strokeWidth={1.7} aria-hidden="true" />
      </span>
      <p className="mt-6 text-sm font-semibold text-ink-faint">404 · Off course</p>
      <h1 className="mt-2 max-w-lg text-balance font-display text-4xl font-medium leading-tight tracking-[-0.02em] text-ink">
        This page drifted out of orbit.
      </h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-ink-soft">
        The address may have changed, or this page isn’t part of the preview. Your records are right
        where you left them.
      </p>
      <Link
        to="/"
        className="mt-7 inline-flex min-h-11 items-center rounded-full bg-neutral-900 px-5 text-sm font-semibold text-white transition-colors hover:bg-neutral-800"
      >
        Back to overview
      </Link>
    </section>
  )
}
