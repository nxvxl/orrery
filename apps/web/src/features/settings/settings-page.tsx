import { RefreshCw, SlidersHorizontal } from 'lucide-react'
import { APP_VERSION } from '@/app/meta'
import { ApiStatusBadge } from '@/features/system/api-status'
import { useApiHealth, useApiState } from '@/features/system/use-api-health'
import { API_BASE_URL } from '@/lib/api'
import { cn } from '@/lib/cn'

const plannedPreferences = [
  'Base currency and number format',
  'Theme and accessibility options',
  'Notification and recurring-entry defaults',
  'Account security and data export',
]

export function SettingsPage() {
  const query = useApiHealth()
  const state = useApiState()

  let message = 'No response from the API yet. Is it running?'
  if (state === 'online') {
    message = 'Connected to the API.'
  } else if (state === 'checking') {
    message = 'Contacting the API…'
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
      <section className="rounded-card border border-line/80 bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-faint">
              Connection
            </p>
            <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-ink">
              API status
            </h2>
          </div>
          <ApiStatusBadge tone="light" />
        </div>

        <p className="mt-3 text-sm leading-6 text-ink-soft">{message}</p>
        {query.error instanceof Error && (
          <p className="mt-1 text-xs leading-5 text-ink-faint">{query.error.message}</p>
        )}

        <dl className="mt-6 divide-y divide-line/70 border-y border-line/70 text-sm">
          <div className="flex items-center justify-between gap-4 py-3.5">
            <dt className="text-ink-soft">Base URL</dt>
            <dd className="truncate font-mono text-xs text-ink" title={API_BASE_URL}>
              {API_BASE_URL}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3.5">
            <dt className="text-ink-soft">API version</dt>
            <dd className="font-mono text-xs text-ink">{query.data?.version ?? '—'}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3.5">
            <dt className="text-ink-soft">Web app version</dt>
            <dd className="font-mono text-xs text-ink">{APP_VERSION}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-3.5">
            <dt className="text-ink-soft">Build mode</dt>
            <dd className="font-mono text-xs text-ink">{import.meta.env.MODE}</dd>
          </div>
        </dl>

        <button
          type="button"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-neutral-200 transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw
            className={cn('size-4', query.isFetching && 'animate-spin')}
            aria-hidden="true"
          />
          {query.isFetching ? 'Checking…' : 'Check again'}
        </button>
      </section>

      <section className="rounded-card border border-line/80 bg-surface p-5 shadow-card sm:p-6">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-neutral-900 text-white">
          <SlidersHorizontal className="size-5" aria-hidden="true" />
        </span>
        <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-faint">
          Preferences
        </p>
        <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-ink">
          Make Orrery yours.
        </h2>
        <p className="mt-3 text-sm leading-6 text-ink-soft">
          Currency, formatting, and security controls will live here as the app grows.
        </p>
        <ul className="mt-6 space-y-3 border-t border-line/70 pt-5 text-sm text-ink-soft">
          {plannedPreferences.map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-neutral-500" aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
