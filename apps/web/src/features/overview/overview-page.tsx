import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronRight,
  Gem,
  PiggyBank,
  Sparkles,
  WalletCards,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router'
import { ApiStatusBadge } from '@/features/system/api-status'
import { useApiHealth } from '@/features/system/use-api-health'
import { API_BASE_URL } from '@/lib/api'
import { cn } from '@/lib/cn'

type Summary = {
  label: string
  note: string
  icon: LucideIcon
  iconClassName: string
}

const summaries: Summary[] = [
  {
    label: 'Income',
    note: 'This month',
    icon: ArrowDownLeft,
    iconClassName: 'bg-neutral-200 text-neutral-800',
  },
  {
    label: 'Expenses',
    note: 'This month',
    icon: ArrowUpRight,
    iconClassName: 'bg-[#E5E5E5] text-[#404040]',
  },
  {
    label: 'Savings rate',
    note: 'Income kept each month',
    icon: PiggyBank,
    iconClassName: 'bg-[#E5E5E5] text-[#404040]',
  },
]

const setupSteps: Array<{
  step: number
  title: string
  description: string
  to: string
  icon: LucideIcon
}> = [
  {
    step: 1,
    title: 'Add your accounts',
    description: 'Cash, bank accounts, e-wallets, and cards.',
    to: '/accounts',
    icon: WalletCards,
  },
  {
    step: 2,
    title: 'Record a transaction',
    description: 'Log income and expenses to see your monthly rhythm.',
    to: '/transactions',
    icon: ArrowLeftRight,
  },
  {
    step: 3,
    title: 'Track what you own',
    description: 'Keep a live view of property, savings, and valuables.',
    to: '/assets',
    icon: Gem,
  },
]

export function OverviewPage() {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <section
        aria-labelledby="net-worth-heading"
        className="relative isolate overflow-hidden rounded-card bg-neutral-900 p-6 text-neutral-200 shadow-card sm:p-8"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-32 size-[28rem] rounded-full border border-neutral-200/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -top-16 size-[18rem] rounded-full border border-neutral-200/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-40 -left-28 size-96 rounded-full bg-neutral-200/15 blur-3xl"
        />

        <div className="relative flex flex-col gap-8 xl:flex-row xl:items-center xl:justify-between">
          <div className="max-w-xl">
            <p className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-200 ring-1 ring-white/10">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Your orbit
            </p>
            <h2 id="net-worth-heading" className="mt-6 text-sm font-medium text-neutral-200/65">
              Net worth
            </h2>
            <p className="mt-1 font-display text-6xl font-medium leading-none tracking-tight sm:text-7xl">
              —
            </p>
            <p className="mt-4 max-w-md text-sm leading-6 text-neutral-200/65">
              Add your accounts and assets to see your complete financial picture in one calm
              view.
            </p>
          </div>

          <div aria-hidden="true" className="relative mr-4 hidden size-44 shrink-0 xl:block">
            <div className="absolute inset-0 rounded-full border border-neutral-200/15" />
            <div className="absolute inset-7 rounded-full border border-neutral-200/10" />
            <div className="absolute inset-[4.25rem] rounded-full bg-white" />
            <div className="absolute right-3 top-9 size-2.5 rounded-full bg-neutral-200" />
            <div className="absolute bottom-2 left-12 size-1.5 rounded-full bg-neutral-200/50" />
          </div>
        </div>
      </section>

      <section aria-label="Monthly summary" className="grid gap-4 sm:grid-cols-3">
        {summaries.map((item) => {
          const Icon = item.icon
          return (
            <article
              key={item.label}
              className="rounded-card border border-line/80 bg-surface p-5 shadow-card"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-medium text-ink-soft">{item.label}</h2>
                <span
                  className={cn(
                    'flex size-9 items-center justify-center rounded-2xl',
                    item.iconClassName,
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-5 font-display text-4xl font-medium leading-none tracking-tight text-ink">
                —
              </p>
              <p className="mt-2 text-xs text-ink-faint">{item.note}</p>
            </article>
          )
        })}
      </section>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,0.7fr)]">
        <article className="rounded-card border border-line/80 bg-surface p-5 shadow-card sm:p-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-faint">
            Getting started
          </p>
          <h2 className="mt-2 font-display text-2xl font-medium tracking-tight text-ink">
            Three small steps to a clear picture.
          </h2>

          <div className="mt-5 divide-y divide-line/70">
            {setupSteps.map((step) => {
              const Icon = step.icon
              return (
                <Link
                  key={step.to}
                  to={step.to}
                  className="group flex items-center gap-4 py-4 first:pt-0 last:pb-0"
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-neutral-900 text-white">
                    <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2 text-sm font-semibold text-ink">
                      <span className="text-xs font-semibold text-ink-faint">
                        0{step.step}
                      </span>
                      {step.title}
                    </span>
                    <span className="mt-0.5 block text-sm leading-5 text-ink-soft">
                      {step.description}
                    </span>
                  </span>
                  <ChevronRight
                    className="size-4 shrink-0 text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                    aria-hidden="true"
                  />
                </Link>
              )
            })}
          </div>
        </article>

        <SystemCard />
      </section>
    </div>
  )
}

function SystemCard() {
  const query = useApiHealth()
  const isOnline = query.isSuccess

  let message = 'Start the API with make api and this card will reconnect on its own.'
  if (isOnline) {
    message = 'The web shell is talking to the Go API. New modules can plug into this foundation.'
  } else if (query.isPending) {
    message = 'Checking in with the Go API…'
  }

  return (
    <article className="flex flex-col rounded-card border border-line/80 bg-surface p-5 shadow-card sm:p-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-faint">
        Foundation
      </p>
      <h2 className="mt-2 font-display text-2xl font-medium tracking-tight text-ink">
        Under the hood.
      </h2>

      <div className="mt-5">
        <div className="flex items-center justify-between gap-4 border-b border-line/70 pb-3">
          <span className="text-sm text-ink-soft">API status</span>
          <ApiStatusBadge tone="light" />
        </div>
        <div className="flex items-center justify-between gap-4 border-b border-line/70 py-3">
          <span className="text-sm text-ink-soft">API version</span>
          <span className="font-mono text-xs text-ink">{query.data?.version ?? '—'}</span>
        </div>
        <div className="flex items-center justify-between gap-4 pt-3">
          <span className="text-sm text-ink-soft">Base URL</span>
          <span className="max-w-[11rem] truncate font-mono text-xs text-ink" title={API_BASE_URL}>
            {API_BASE_URL}
          </span>
        </div>
      </div>

      <p className="mt-5 text-sm leading-6 text-ink-soft">{message}</p>

      <Link
        to="/settings"
        className="mt-5 inline-flex items-center gap-1.5 self-start text-sm font-semibold text-neutral-700 underline-offset-4 hover:underline"
      >
        View connection details
        <ChevronRight className="size-4" aria-hidden="true" />
      </Link>
    </article>
  )
}
