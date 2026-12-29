import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Gem,
  Plus,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import {
  CURRENT_MONTH,
  formatDate,
  formatMoney,
  formatPercent,
  formatSignedMoney,
  monthLabel,
  shiftMonth,
} from '../format'
import {
  accountName,
  assetsByClass,
  findCategory,
  monthSummary,
  sortedTransactions,
  spaceTotals,
} from '../selectors'
import { useMockup } from '../use-mockup'
import { useShell } from '../use-shell'
import { ASSET_CLASS_MAP } from '../catalog'
import { AssetGlyph, CategoryGlyph } from '../components/glyphs'
import { PageHeader } from '../components/page-header'
import { Button, IconButton } from '../components/ui'
import { cn } from '@/lib/cn'

export function DashboardPage() {
  const { activeSpace, user, pushToast } = useMockup()
  const { openTransaction } = useShell()
  const [month, setMonth] = useState(CURRENT_MONTH)

  const firstName = user.displayName.split(/\s+/)[0] || user.displayName
  const totals = spaceTotals(activeSpace)
  const summary = monthSummary(activeSpace, month)
  const recent = sortedTransactions(activeSpace).slice(0, 5)
  const allocations = assetsByClass(activeSpace)
  const latestAssets = [...activeSpace.assets]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3)
  const currency = activeSpace.currency

  const isEmptySpace =
    activeSpace.accounts.length === 0 &&
    activeSpace.transactions.length === 0 &&
    activeSpace.assets.length === 0

  const changeMonth = (delta: number) => {
    const next = shiftMonth(month, delta)
    if (next > CURRENT_MONTH) return
    setMonth(next)
  }

  const addExpense = () => openTransaction({ type: 'expense' })

  return (
    <div>
      <PageHeader
        title="Overview"
        description={
          <>
            <span className="font-semibold text-ink">{activeSpace.name}</span> · {currency} · {firstName}
          </>
        }
        actions={
          <Button variant="primary" onClick={addExpense}>
            <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
            Add transaction
          </Button>
        }
      />

      {isEmptySpace ? (
        <NewSpaceGuide spaceName={activeSpace.name} currency={currency} />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <NetWorthPanel
            currency={currency}
            spaceName={activeSpace.name}
            totals={totals}
            accountCount={activeSpace.accounts.filter((account) => !account.archived).length}
            assetCount={activeSpace.assets.length}
          />

          <MonthPanel
            month={month}
            currency={currency}
            summary={summary}
            onPrevious={() => changeMonth(-1)}
            onNext={() => changeMonth(1)}
            nextDisabled={month >= CURRENT_MONTH}
            onBackToCurrent={() => setMonth(CURRENT_MONTH)}
            onAddExpense={addExpense}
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

            {recent.length === 0 ? (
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
                {recent.map((tx) => {
                  const category = findCategory(activeSpace, tx.categoryId)
                  const title = tx.note || category?.name || 'Transfer'
                  let meta: string
                  if (tx.type === 'transfer') {
                    meta = `${accountName(activeSpace, tx.accountId)} → ${accountName(activeSpace, tx.toAccountId)}`
                  } else {
                    meta = `${category?.name ?? 'Uncategorized'} · ${accountName(activeSpace, tx.accountId)}`
                  }
                  const signed =
                    tx.type === 'income'
                      ? formatSignedMoney(tx.amount, currency, 'plus')
                      : tx.type === 'expense'
                        ? formatSignedMoney(tx.amount, currency, 'minus')
                        : formatMoney(tx.amount, currency)

                  return (
                    <li key={tx.id}>
                      <button
                        type="button"
                        onClick={() => openTransaction({ transactionId: tx.id })}
                        className="group flex min-h-[3.55rem] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-soft sm:px-5"
                      >
                        <CategoryGlyph icon={category?.icon} kind={tx.type} size="sm" />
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
                            {signed}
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
                    {formatMoney(totals.assetsTotal, currency)}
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

            {allocations.length === 0 ? (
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
                        <AssetGlyph assetClass={asset.assetClass} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[0.8125rem] font-bold text-ink">{asset.name}</p>
                          <p className="mt-0.5 truncate text-[0.6875rem] leading-4 text-ink-soft">
                            {ASSET_CLASS_MAP[asset.assetClass].label} · {formatDate(asset.date, 'short')}
                          </p>
                        </div>
                        <p className="shrink-0 text-[0.8125rem] font-bold tabular-nums text-ink">
                          {formatMoney(asset.price, currency)}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.6875rem] leading-4 text-ink-faint">
        <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
        Synthetic preview data, stored in this browser only.
        <button
          type="button"
          className="rounded-[0.125rem] font-bold text-neutral-700 underline decoration-neutral-700/30 underline-offset-2 hover:decoration-neutral-700"
          onClick={() => pushToast('All amounts use the space base currency and locale-aware formatting.', 'info')}
        >
          How figures work
        </button>
      </p>
    </div>
  )
}

type Totals = ReturnType<typeof spaceTotals>

function NetWorthPanel({
  currency,
  spaceName,
  totals,
  accountCount,
  assetCount,
}: {
  currency: string
  spaceName: string
  totals: Totals
  accountCount: number
  assetCount: number
}) {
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
              {formatMoney(totals.netWorth, currency)}
            </p>

            <div className="mt-5 grid max-w-md grid-cols-2 divide-x divide-white/10 border-y border-white/10">
              <div className="py-2.5 pr-3">
                <p className="flex items-center gap-1.5 text-[0.6875rem] font-semibold text-white/65">
                  <span aria-hidden="true" className="size-1.5 rounded-[1px] bg-accounts-bright" />
                  Accounts
                </p>
                <p className="mt-1 text-base font-bold leading-tight text-accounts-bright sm:text-lg">
                  {formatMoney(totals.accountsTotal, currency)}
                </p>
              </div>
              <div className="py-2.5 pl-4">
                <p className="flex items-center gap-1.5 text-[0.6875rem] font-semibold text-white/65">
                  <span aria-hidden="true" className="size-1.5 rounded-[1px] bg-assets-bright" />
                  Assets
                </p>
                <p className="mt-1 text-base font-bold leading-tight text-assets-bright sm:text-lg">
                  {formatMoney(totals.assetsTotal, currency)}
                </p>
              </div>
            </div>
          </div>

          <NetWorthDial accountsTotal={totals.accountsTotal} assetsTotal={totals.assetsTotal} />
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
        <circle cx="100" cy="30" r="3.5" fill="#F4C95D" />
        <circle cx="30" cy="100" r="2.5" fill="#9AC7F4" />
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

type Summary = ReturnType<typeof monthSummary>

function MonthPanel({
  month,
  currency,
  summary,
  onPrevious,
  onNext,
  nextDisabled,
  onBackToCurrent,
  onAddExpense,
}: {
  month: string
  currency: string
  summary: Summary
  onPrevious: () => void
  onNext: () => void
  nextDisabled: boolean
  onBackToCurrent: () => void
  onAddExpense: () => void
}) {
  const maxFlow = Math.max(summary.income, summary.expenses, 1)
  const incomeWidth = summary.income > 0 ? Math.max((summary.income / maxFlow) * 100, 4) : 0
  const expenseWidth = summary.expenses > 0 ? Math.max((summary.expenses / maxFlow) * 100, 4) : 0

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

      {summary.count === 0 ? (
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
              Back to {monthLabel(CURRENT_MONTH)}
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
              value={formatSignedMoney(summary.income, currency, 'plus')}
              tone="income"
              width={incomeWidth}
            />
            <FlowRow
              label="Expenses"
              value={formatSignedMoney(summary.expenses, currency, 'minus')}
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
                  summary.net < 0 ? 'text-expense' : summary.net > 0 ? 'text-income' : 'text-ink',
                )}
              >
                {formatMoney(summary.net, currency)}
              </p>
            </div>
            <div className="min-w-0 pl-3 sm:pl-4">
              <p className="text-[0.625rem] font-bold uppercase tracking-[0.14em] text-ink-faint">
                Savings rate
              </p>
              <p className="figure mt-1.5 text-[1.4rem] leading-none text-ink min-[360px]:text-[1.7rem] sm:text-[1.85rem]">
                {summary.savingsRate === null ? '—' : formatPercent(summary.savingsRate)}
              </p>
            </div>
          </div>

          <p className="mt-auto pt-3 text-[0.6875rem] leading-4 text-ink-faint">
            {summary.savingsRate === null
              ? 'Needs income this month.'
              : summary.net < 0
                ? 'Spending exceeded income this month. Transfers excluded.'
                : 'Income minus expenses. Transfers excluded.'}
          </p>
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
