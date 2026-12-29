import { CheckCircle2, Info, X } from 'lucide-react'
import { useMockup } from '../use-mockup'

export function Toasts() {
  const { toasts, dismissToast } = useMockup()

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed inset-x-4 bottom-24 z-[90] flex flex-col items-end gap-2 lg:inset-x-auto lg:bottom-5 lg:right-5"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className="pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-control border border-white/10 bg-neutral-950 px-3.5 py-3 text-white shadow-float"
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-white" aria-hidden="true" />
          ) : (
            <Info className="mt-0.5 size-4 shrink-0 text-neutral-300" aria-hidden="true" />
          )}
          <p className="min-w-0 flex-1 text-[0.8125rem] font-medium leading-5">{toast.message}</p>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => dismissToast(toast.id)}
            className="-mr-1 -mt-1 inline-flex size-7 shrink-0 items-center justify-center rounded-[0.25rem] text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  )
}
