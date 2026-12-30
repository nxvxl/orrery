import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Gem,
  Plus,
} from 'lucide-react'
import {
  formatDate,
  formatMoney,
  formatPercent,
  formatSignedMoney,
  monthLabel,
  shiftMonth,
} from '@/lib/format'
import { ASSET_CLASS_MAP } from '@/lib/catalog'
import type { AssetClassKey } from '@/lib/ui-types'
import { AssetGlyph, CategoryGlyph } from '@/components/ui/glyphs'
import { PageHeader } from '@/components/layout/page-header'
import { Button, IconButton } from '@/components/ui/controls'
import {
  ApiError,
  getOverview,
  type MonthSummary,
  type NetWorthSummary,
  type OverviewResponse,
} from '@/lib/api'
import { cn } from '@/lib/cn'
import {
  DailyFlowPanel,
  ExpenseCategoryPanel,
} from '@/features/overview/charts/overview-charts'
import { useLiveWorkspace } from '@/features/workspace/workspace-context'
import { useLiveShell } from '@/features/shell/shell-context'
import {
  categoryIcon,
  currencyOf,
  signedTransactionAmount,
  transactionMeta,
  transactionTitle,
  useLiveAccounts,
  useLiveCategories,
  useLiveTransactionSummary,
} from '@/features/workspace/data'
import { currentMonthKey, monthRange } from '@orrery/api-client'

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  return 'Could not reach the Orrery API.'
}

export function LiveWorkspacePage() {
  const { activeSpace, isPending: spacesPending, error: spacesError } = useLiveWorkspace()
  const { openTransaction } = useLiveShell()
  const navigate = useNavigate()
  const currentMonth = currentMonthKey(activeSpace?.timezone)
  const [selectedMonth, setMonth] = useState<string | null>(null)
  const month = selectedMonth ?? currentMonth
  const spaceId = activeSpace?.id

  const overviewQuery = useQuery({
    queryKey: ['live', 'overview', spaceId, month],
    queryFn: () => getOverview(spaceId!, month),
    enabled: Boolean(spaceId),
    placeholderData: keepPreviousData,
  })
  const accountsQuery = useLiveAccounts(spaceId)
  const categoriesQuery = useLiveCategories(spaceId)
  const monthSummaryQuery = useLiveTransactionSummary(spaceId, monthRange(month))

  useEffect(() => {
    document.title = 'Overview — Orrery'
    return () => {
      document.title = 'Orrery — Personal finance in motion'
    }
  }, [])

  const overview = overviewQuery.data
  // While another month loads, the month panels must not show the old figures.
  const monthLoading =
    (overviewQuery.isPending && !overview) || overviewQuery.isPlaceholderData
  const summary = overview?.summary
  const netWorth = overview?.net_worth
  const accounts = useMemo(() => accountsQuery.data?.accounts ?? [], [accountsQuery.data])
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data])
  const currency = currencyOf(activeSpace)
  const monthEntryCount = monthSummaryQuery.data?.count ?? 1

  const isEmptySpace =
    Boolean(overview) &&
    !overview?.has_accounts &&
    !overview?.has_transactions &&
    !overview?.has_assets

  const changeMonth = (delta: number) => {
    const next = shiftMonth(month, delta)
    if (next > currentMonth) return
    setMonth(next)
  }

  const addExpense = () => openTransaction({ type: 'expense' })

  return (
    <div>
      <PageHeader
        title="Overview"
        description="Monitor net worth, monthly cash flow, and recent activity across this space."
        actions={
          activeSpace ? (
            <Button variant="primary" onClick={() => openTransaction()}>
              <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
              Add transaction
            </Button>
          ) : undefined
        }
      />

      {Boolean(spacesError) && (
        <div role="alert" className="mb-4 rounded-panel border border-neutral-950/20 bg-danger-50 p-4 text-sm font-semibold text-danger-700">
          {errorMessage(spacesError)}
        </div>
      )}

      {spacesPending ? (
        <p className="text-sm text-ink-soft">Loading your spaces…</p>
      ) : !activeSpace ? (
        <section className="rounded-panel border border-line bg-surface p-6 shadow-panel">
          <h2 className="font-display text-2xl font-bold tracking-tight">No spaces yet</h2>
          <p className="mt-2 text-sm leading-6 text-ink-soft">
            Your account does not belong to a space yet. Create one or accept an invitation in Space settings.
          </p>
          <Link to="/spaces" className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-control bg-neutral-900 px-4 text-sm font-bold text-white hover:bg-neutral-800">
            Go to Space settings <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </section>
      ) : (
        <>
          {!activeSpace.onboarding_complete && (
            <section className="mb-4 flex flex-col gap-3 rounded-panel border border-neutral-950 bg-neutral-900 p-5 text-white shadow-panel sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-display text-xl font-bold tracking-tight">Finish setting up {activeSpace.name}</p>
                <p className="mt-1 text-xs leading-5 text-white/65">Choose a base currency and timezone before adding accounts, transactions, or assets.</p>
              </div>
              <Button variant="accent" className="shrink-0 self-start sm:self-auto" onClick={() => navigate(`/onboarding?space=${activeSpace.id}`)}>
                Continue setup <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            </section>
          )}

          {overviewQuery.error && !overview ? (
            <div role="alert" className="rounded-panel border border-neutral-950/20 bg-danger-50 p-4 text-sm font-semibold text-danger-700">
              {errorMessage(overviewQuery.error)}
            </div>
          ) : isEmptySpace ? (
            <NewSpaceGuide spaceName={activeSpace.name} currency={currency} />
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
              <NetWorthPanel
                currency={currency}
                spaceName={activeSpace.name}
                netWorth={netWorth}
                accountCount={accounts.filter((account) => !account.archived_at).length}
                assetCount={overview?.assets.length ?? 0}
              />

              <MonthPanel
                month={month}
                currency={currency}
                summary={summary}
                loading={monthLoading}
                entryCount={monthEntryCount}
                onPrevious={() => changeMonth(-1)}
                onNext={() => changeMonth(1)}
                nextDisabled={month >= currentMonth}
                onBackToCurrent={() => setMonth(currentMonth)}
                onAddExpense={addExpense}
              />

              <DailyFlowPanel
                flow={overview?.daily_flow ?? []}
                currency={currency}
                month={month}
                loading={monthLoading}
              />

              <ExpenseCategoryPanel
                categories={overview?.expense_by_category ?? []}
                currency={currency}
                month={month}
                loading={monthLoading}
              />

              <section
                aria-labelledby="recent-activity-heading"
                className="overflow-hidden rounded-panel border border-line bg-surface shadow-panel xl:col-span-7"
              >
                <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-3.5 sm:px-5">
                  <h2
                    id="recent-activity-heading"
                    className="font-display text-[1.05rem] font-bold leading-tight tracking-[-0.025em]"
                  >
                    Recent activity
                  </h2>
                  <Link
                    to="/transactions"
                    className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-[0.25rem] text-xs font-bold text-neutral-700 transition-colors hover:text-neutral-950"
                  >
                    All activity
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </div>

                {overviewQuery.isPending && !overview ? (
                  <p className="px-5 py-8 text-sm text-ink-soft">Loading recent transactions…</p>
                ) : !overview || overview.recent_transactions.length === 0 ? (
                  <div className="m-4 flex flex-col items-start gap-3 rounded-[0.375rem] border border-dashed border-line-strong bg-surface-soft px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-[0.8125rem] leading-5 text-ink-soft">
                      No entries yet. Record income or an expense to start the ledger.
                    </p>
                    <Button variant="secondary" size="sm" onClick={addExpense}>
                      Record an entry
                    </Button>
                  </div>
                ) : (
                  <ul className="divide-y divide-line/80">
                    {overview.recent_transactions.map((tx) => {
                      const category = categories.find((item) => item.id === tx.category_id)
                      const title = transactionTitle(tx, category)
                      const meta = transactionMeta(tx, accounts, category)
                      return (
                        <li key={tx.id}>
                          <button
                            type="button"
                            onClick={() => openTransaction({ transactionId: tx.id, transaction: tx })}
                            className="group flex min-h-[3.55rem] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-soft sm:px-5"
                          >
                            <CategoryGlyph icon={categoryIcon(category)} kind={tx.type} size="sm" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[0.8125rem] font-bold text-ink">{title}</span>
                              <span className="mt-0.5 block truncate text-[0.6875rem] leading-4 text-ink-soft">
                                {meta}
                              </span>
                            </span>
                            <span className="shrink-0 text-right">
                              <span
                                className={cn(
                                  'block text-[0.8125rem] font-bold tabular-nums',
                                  tx.type === 'income' && 'text-income',
                                  tx.type === 'expense' && 'text-expense',
                                  tx.type === 'transfer' && 'text-transfer',
                                )}
                              >
                                {signedTransactionAmount(tx, currency)}
                              </span>
                              <span className="mt-0.5 block text-[0.6875rem] leading-4 text-ink-faint">
                                {formatDate(tx.date, 'short')}
                              </span>
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>

              <AssetsAtCostPanel
                currency={currency}
                overview={overview}
                loading={overviewQuery.isPending && !overview}
              />
            </div>
          )}

        </>
      )}
    </div>
  )
}

function NetWorthPanel({
  currency,
  spaceName,
  netWorth,
  accountCount,
  assetCount,
}: {
  currency: string
  spaceName: string
  netWorth: NetWorthSummary | undefined
  accountCount: number
  assetCount: number
}) {
  const accountsTotal = netWorth?.accounts_total_minor ?? 0
  const assetsTotal = netWorth?.assets_total_minor ?? 0

  return (
    <section
      aria-labelledby="net-worth-heading"
      className="on-dark relative isolate overflow-hidden rounded-panel border border-neutral-950/60 bg-neutral-900 p-5 text-white shadow-panel sm:p-6 xl:col-span-7"
    >
      <div aria-hidden="true" className="panel-rules" />

      <div className="relative z-10">
        <div className="flex items-center justify-between gap-4">
          <h2
            id="net-worth-heading"
            className="text-[0.6875rem] font-bold uppercase tracking-[0.16em] text-white/65"
          >
            Net worth
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-[0.25rem] border border-white/15 bg-white/[0.06] px-2 py-1 text-[0.625rem] font-bold uppercase tracking-[0.11em] text-white/85">
            {spaceName} · {currency}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 items-center gap-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-6">
          <div className="min-w-0">
            <p className="figure break-words text-[2.3rem] leading-[0.95] text-white min-[380px]:text-[2.8rem] sm:text-[3.15rem] xl:text-[3.4rem]">
              {netWorth ? formatMoney(netWorth.total_minor, currency) : '—'}
            </p>

            <div className="mt-5 grid max-w-md grid-cols-2 divide-x divide-white/10 border-y border-white/10">
              <div className="py-2.5 pr-3">
                <p className="flex items-center gap-1.5 text-[0.6875rem] font-semibold text-white/65">
                  <span aria-hidden="true" className="size-1.5 rounded-[1px] bg-accounts-bright" />
                  Accounts
                </p>
                <p className="mt-1 text-base font-bold leading-tight text-accounts-bright sm:text-lg">
                  {netWorth ? formatMoney(accountsTotal, currency) : '—'}
                </p>
              </div>
              <div className="py-2.5 pl-4">
                <p className="flex items-center gap-1.5 text-[0.6875rem] font-semibold text-white/65">
                  <span aria-hidden="true" className="size-1.5 rounded-[1px] bg-assets-bright" />
                  Assets
                </p>
                <p className="mt-1 text-base font-bold leading-tight text-assets-bright sm:text-lg">
                  {netWorth ? formatMoney(assetsTotal, currency) : '—'}
                </p>
              </div>
            </div>
          </div>

          <NetWorthDial accountsTotal={accountsTotal} assetsTotal={assetsTotal} />
        </div>

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[0.6875rem] text-white/60">
          <span>
            {accountCount} active {accountCount === 1 ? 'account' : 'accounts'} · {assetCount}{' '}
            {assetCount === 1 ? 'purchase' : 'purchases'}
          </span>
          <Link
            to="/accounts"
            className="inline-flex min-h-8 items-center gap-1 rounded-[0.25rem] font-bold text-neutral-200 transition-colors hover:text-neutral-100"
          >
            Account balances
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  )
}

function NetWorthDial({ accountsTotal, assetsTotal }: { accountsTotal: number; assetsTotal: number }) {
  const positiveAccounts = Math.max(accountsTotal, 0)
  const positiveAssets = Math.max(assetsTotal, 0)
  const gross = positiveAccounts + positiveAssets
  const accountsShare = gross > 0 ? positiveAccounts / gross : 1
  const assetsShare = gross > 0 ? positiveAssets / gross : 0
  const radius = 74
  const circumference = 2 * Math.PI * radius
  const gap = gross > 0 ? 5 : 0
  const accountsLength = Math.max(accountsShare * circumference - gap, 0)
  const assetsLength = Math.max(assetsShare * circumference - gap, 0)

  return (
    <div
      className="relative hidden size-[9.25rem] shrink-0 sm:block xl:size-[10rem]"
      role="img"
      aria-label={`Net worth mix: accounts ${formatPercent(accountsShare * 100)}, assets ${formatPercent(assetsShare * 100)}`}
    >
      <svg viewBox="0 0 200 200" className="size-full -rotate-90" fill="none" aria-hidden="true">
        <circle cx="100" cy="100" r="96" stroke="#FFFFFF" strokeOpacity="0.26" strokeWidth="1" strokeDasharray="2 6" />
        <circle cx="100" cy="100" r={radius} stroke="#FFFFFF" strokeOpacity="0.1" strokeWidth="14" />
        {accountsShare > 0 && (
          <circle
            cx="100"
            cy="100"
            r={radius}
            stroke="#9AC7F4"
            strokeWidth="14"
            strokeDasharray={`${accountsLength} ${circumference}`}
          />
        )}
        {assetsShare > 0 && (
          <circle
            cx="100"
            cy="100"
            r={radius}
            stroke="#F4C95D"
            strokeWidth="14"
            strokeDasharray={`${assetsLength} ${circumference}`}
            strokeDashoffset={-(accountsShare * circumference)}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="figure text-[1.7rem] leading-none text-assets-bright">
          {formatPercent(assetsShare * 100)}
        </span>
        <span className="mt-1 text-[0.5625rem] font-bold uppercase tracking-[0.13em] text-white/60">
          assets
        </span>
      </div>
    </div>
  )
}

function MonthPanel({
  month,
  currency,
  summary,
  loading,
  entryCount,
  onPrevious,
  onNext,
  nextDisabled,
  onBackToCurrent,
  onAddExpense,
}: {
  month: string
  currency: string
  summary: MonthSummary | undefined
  loading: boolean
  entryCount: number
  onPrevious: () => void
  onNext: () => void
  nextDisabled: boolean
  onBackToCurrent: () => void
  onAddExpense: () => void
}) {
  const income = summary?.income_minor ?? 0
  const expenses = summary?.expenses_minor ?? 0
  const net = summary?.net_savings_minor ?? 0
  const savingsRate = summary?.savings_rate ?? null
  const maxFlow = Math.max(income, expenses, 1)
  const incomeWidth = income > 0 ? Math.max((income / maxFlow) * 100, 4) : 0
  const expenseWidth = expenses > 0 ? Math.max((expenses / maxFlow) * 100, 4) : 0
  const currentMonth = currentMonthKey(useLiveWorkspace().activeSpace?.timezone)

  return (
    <section
      aria-labelledby="month-review-heading"
      className="flex flex-col rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-6 xl:col-span-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.625rem] font-bold uppercase tracking-[0.16em] text-ink-faint">
            Month in review
          </p>
          <h2
            id="month-review-heading"
            aria-live="polite"
            className="mt-1 font-display text-[1.35rem] font-bold leading-none tracking-[-0.035em]"
          >
            {monthLabel(month)}
          </h2>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <IconButton label={`Show ${monthLabel(shiftMonth(month, -1))}`} size="sm" onClick={onPrevious}>
            <ChevronLeft className="size-4" aria-hidden="true" />
          </IconButton>
          <IconButton
            label={`Show ${monthLabel(shiftMonth(month, 1))}`}
            size="sm"
            onClick={onNext}
            disabled={nextDisabled}
            className="disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </IconButton>
        </div>
      </div>

      {loading || !summary ? (
        <p className="mt-5 text-sm text-ink-soft">Loading summary…</p>
      ) : entryCount === 0 ? (
        <div className="mt-4 flex flex-1 flex-col items-start justify-center gap-3 rounded-[0.375rem] border border-dashed border-line-strong bg-surface-soft px-4 py-5">
          <span className="flex size-9 items-center justify-center rounded-control border border-neutral-700/15 bg-neutral-100 text-neutral-800">
            <CalendarDays className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[0.8125rem] font-bold text-ink">Nothing recorded in {monthLabel(month)}</p>
            <p className="mt-1 text-xs leading-5 text-ink-soft">
              Pick a month with activity, or add an income or expense here.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={onBackToCurrent}>
              Back to {monthLabel(currentMonth)}
            </Button>
            <Button variant="secondary" size="sm" onClick={onAddExpense}>
              Record an expense
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-4 space-y-3 border-t border-line pt-4">
            <FlowRow
              label="Income"
              value={formatSignedMoney(income, currency, 'plus')}
              tone="income"
              width={incomeWidth}
            />
            <FlowRow
              label="Expenses"
              value={formatSignedMoney(expenses, currency, 'minus')}
              tone="expense"
              width={expenseWidth}
            />
          </div>

          <div className="mt-4 grid grid-cols-2 divide-x divide-line border-t border-line-strong/80 pt-3.5">
            <div className="min-w-0 pr-2.5 sm:pr-3">
              <p className="text-[0.625rem] font-bold uppercase tracking-[0.14em] text-ink-faint">
                Net saved
              </p>
              <p
                className={cn(
                  'figure mt-1.5 break-words text-[1.4rem] leading-none min-[360px]:text-[1.7rem] sm:text-[1.85rem]',
                  net < 0 ? 'text-expense' : net > 0 ? 'text-income' : 'text-ink',
                )}
              >
                {formatMoney(net, currency)}
              </p>
            </div>
            <div className="min-w-0 pl-3 sm:pl-4">
              <p className="text-[0.625rem] font-bold uppercase tracking-[0.14em] text-ink-faint">
                Savings rate
              </p>
              <p className="figure mt-1.5 text-[1.4rem] leading-none text-ink min-[360px]:text-[1.7rem] sm:text-[1.85rem]">
                {savingsRate === null ? '—' : formatPercent(savingsRate)}
              </p>
            </div>
          </div>

          {savingsRate === null ? (
            <p className="mt-auto pt-3 text-[0.6875rem] leading-4 text-ink-faint">
              Needs income this month.
            </p>
          ) : net >= 0 ? (
            <p className="mt-auto pt-3 text-[0.6875rem] leading-4 text-ink-faint">
              Income minus expenses. Transfers excluded.
            </p>
          ) : null}
        </>
      )}
    </section>
  )
}

function FlowRow({
  label,
  value,
  tone,
  width,
}: {
  label: string
  value: string
  tone: 'income' | 'expense'
  width: number
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-semibold text-ink-soft">{label}</span>
        <span
          className={cn(
            'text-[0.9375rem] font-bold tabular-nums',
            tone === 'income' ? 'text-income' : 'text-expense',
          )}
        >
          {value}
        </span>
      </div>
      <div
        className={cn(
          'mt-1.5 h-2 overflow-hidden rounded-[2px]',
          tone === 'income' ? 'bg-income-soft' : 'bg-expense-soft',
        )}
      >
        <div
          className={cn(
            'h-full rounded-[2px]',
            tone === 'income' ? 'bg-income-fill' : 'bg-expense-fill',
          )}
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  )
}

function AssetsAtCostPanel({
  currency,
  overview,
  loading,
}: {
  currency: string
  overview: OverviewResponse | undefined
  loading: boolean
}) {
  const assetsTotal = overview?.net_worth.assets_total_minor ?? 0
  const allocations = useMemo(
    () =>
      (overview?.asset_allocation ?? [])
        .filter((entry) => entry.value_minor > 0)
        .map((entry) => ({
          key: entry.class as AssetClassKey,
          total: entry.value_minor,
          share: assetsTotal > 0 ? (entry.value_minor / assetsTotal) * 100 : 0,
        }))
        .sort((a, b) => b.total - a.total),
    [overview, assetsTotal],
  )
  const latestAssets = overview?.assets.slice(0, 3) ?? []

  return (
    <section
      aria-labelledby="assets-cost-heading"
      className="flex flex-col rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-6 xl:col-span-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2
            id="assets-cost-heading"
            className="font-display text-[1.05rem] font-bold leading-tight tracking-[-0.025em]"
          >
            Assets
          </h2>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <p className="figure text-[2rem] leading-none text-ink">
              {overview ? formatMoney(assetsTotal, currency) : '—'}
            </p>
          </div>
        </div>
        <Link
          to="/assets"
          className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-[0.25rem] text-xs font-bold text-neutral-700 transition-colors hover:text-neutral-950"
        >
          All assets
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {loading ? (
        <p className="mt-5 text-sm text-ink-soft">Loading allocation…</p>
      ) : allocations.length === 0 ? (
        <div className="mt-5 flex flex-1 flex-col items-start justify-center gap-3 rounded-[0.375rem] border border-dashed border-line-strong bg-surface-soft px-4 py-5">
          <span className="flex size-9 items-center justify-center rounded-control border border-neutral-700/15 bg-neutral-100 text-neutral-800">
            <Gem className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[0.8125rem] font-bold text-ink">No purchases recorded</p>
            <p className="mt-1 text-xs leading-5 text-ink-soft">
              Log what you paid for gold, funds, property, or anything else you own.
            </p>
          </div>
          <Link
            to="/assets"
            className="inline-flex min-h-9 items-center rounded-control bg-neutral-900 px-3.5 text-xs font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15),0_2px_0_#000000] transition-colors hover:bg-neutral-800"
          >
            Record a purchase
          </Link>
        </div>
      ) : (
        <>
          <div
            className="mt-4 flex h-2.5 gap-px overflow-hidden rounded-[2px] bg-surface-muted"
            role="img"
            aria-label={`Asset allocation by class: ${allocations
              .map((group) => `${ASSET_CLASS_MAP[group.key].label} ${formatPercent(group.share)}`)
              .join(', ')}`}
          >
            {allocations.map((group) => (
              <span
                key={group.key}
                style={{
                  width: `${group.share}%`,
                  backgroundColor: ASSET_CLASS_MAP[group.key].fill,
                }}
                className="block h-full"
              />
            ))}
          </div>

          <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
            {allocations.map((group) => (
              <li key={group.key} className="flex items-center gap-2 text-[0.6875rem]">
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-[1px]"
                  style={{ backgroundColor: ASSET_CLASS_MAP[group.key].fill }}
                />
                <span className="min-w-0 flex-1 truncate font-semibold text-ink">
                  {ASSET_CLASS_MAP[group.key].label}
                </span>
                <span className="shrink-0 tabular-nums text-ink-soft">
                  {formatPercent(group.share)}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-3.5 flex-1 border-t border-line pt-3">
            <h3 className="text-[0.625rem] font-bold uppercase tracking-[0.14em] text-ink-faint">
              Latest purchases
            </h3>
            <ul className="mt-1">
              {latestAssets.map((asset) => (
                <li key={asset.id} className="flex items-center gap-2.5 py-2 last:pb-0">
                  <AssetGlyph assetClass={asset.class as AssetClassKey} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.8125rem] font-bold text-ink">{asset.name}</p>
                    <p className="mt-0.5 truncate text-[0.6875rem] leading-4 text-ink-soft">
                      {ASSET_CLASS_MAP[asset.class as AssetClassKey].label} · {formatDate(asset.purchase_date, 'short')}
                    </p>
                  </div>
                  <p className="shrink-0 text-[0.8125rem] font-bold tabular-nums text-ink">
                    {formatMoney(asset.purchase_price_minor, currency)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  )
}

function NewSpaceGuide({ spaceName, currency }: { spaceName: string; currency: string }) {
  return (
    <section className="on-dark relative isolate overflow-hidden rounded-panel border border-neutral-950/60 bg-neutral-900 p-5 text-white shadow-panel sm:p-7">
      <div aria-hidden="true" className="panel-rules" />

      <div className="relative z-10 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-8">
        <div>
          <p className="inline-flex items-center gap-2 rounded-[0.25rem] border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[0.625rem] font-bold uppercase tracking-[0.12em] text-neutral-200">
            <Gem className="size-3.5" aria-hidden="true" />
            {spaceName} · {currency}
          </p>
          <h2 className="mt-4 max-w-xl text-balance font-display text-[1.9rem] font-bold leading-[1.03] tracking-[-0.04em] sm:text-[2.35rem]">
            A clear picture starts with one account.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-6 text-white/70">
            No balances yet. Add where your money sits, record your first entry, and the ledger
            starts reconciling itself. Categories are ready.
          </p>
          <div className="mt-5">
            <Link
              to="/accounts"
              className="inline-flex min-h-10 items-center rounded-control bg-white px-4 text-[0.8125rem] font-bold text-neutral-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_2px_0_#8a8a8a] transition-colors hover:bg-neutral-200"
            >
              Add an account
            </Link>
          </div>
        </div>

        <ol className="self-center divide-y divide-white/10 border-y border-white/10">
          {[
            {
              title: 'Add where money sits',
              text: 'Bank, e-wallet, cash, or card, with its opening balance.',
            },
            {
              title: 'Record income and expenses',
              text: 'Amount, category, account. Notes stay optional.',
            },
            {
              title: 'Log purchases',
              text: 'Gold, funds, property — recorded at the price you paid.',
            },
          ].map((step, index) => (
            <li key={step.title} className="flex items-start gap-3 py-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-[0.2rem] border border-white/30 bg-white/10 text-[0.6875rem] font-bold text-neutral-200">
                {index + 1}
              </span>
              <span>
                <span className="block text-[0.8125rem] font-bold text-white">{step.title}</span>
                <span className="mt-0.5 block text-xs leading-5 text-white/65">{step.text}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
