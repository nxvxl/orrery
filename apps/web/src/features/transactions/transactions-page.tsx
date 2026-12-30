import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  ArrowLeftRight,
  ChevronRight,
  Plus,
  Search,
  SearchX,
  X,
} from 'lucide-react'
import {
  formatDayHeading,
  formatMoney,
  formatSignedMoney,
  formatWeekdayDate,
  monthLabel,
  shiftMonth,
  shortMonthLabel,
} from '@/lib/format'
import { CategoryGlyph } from '@/components/ui/glyphs'
import { PageHeader } from '@/components/layout/page-header'
import { Button, Select } from '@/components/ui/controls'
import { ApiError, type Transaction, type TransactionType } from '@/lib/api'
import { cn } from '@/lib/cn'
import { useLiveWorkspace } from '@/features/workspace/workspace-context'
import { useLiveShell } from '@/features/shell/shell-context'
import {
  categoryIcon,
  currencyOf,
  useLiveAccounts,
  useLiveCategories,
  useLiveTransactionPages,
  useLiveTransactionSummary,
} from '@/features/workspace/data'
import { currentMonthKey, monthRange } from '@orrery/api-client'

type TypeFilter = 'all' | TransactionType
type MonthFilter = string

export function LiveTransactionsPage() {
  const { activeSpace } = useLiveWorkspace()
  const { openTransaction } = useLiveShell()
  const spaceId = activeSpace?.id
  const currency = currencyOf(activeSpace)

  const accountsQuery = useLiveAccounts(spaceId)
  const categoriesQuery = useLiveCategories(spaceId)

  const currentMonth = currentMonthKey(activeSpace?.timezone)
  const [selectedMonth, setMonth] = useState<MonthFilter | null>(null)
  const month = selectedMonth ?? currentMonth
  const [type, setType] = useState<TypeFilter>('all')
  const [accountId, setAccountId] = useState('all')
  const [categoryId, setCategoryId] = useState('all')
  const [query, setQuery] = useState('')
  const search = useDeferredValue(query.trim())

  const range = month === 'all' ? {} : monthRange(month)
  const filters = {
    ...range,
    type: type === 'all' ? undefined : type,
    account_id: accountId === 'all' ? undefined : accountId,
    category_id: categoryId === 'all' ? undefined : categoryId,
    q: search || undefined,
  }
  const pagesQuery = useLiveTransactionPages(spaceId, filters)
  const filteredSummaryQuery = useLiveTransactionSummary(spaceId, filters)
  const monthSummaryQuery = useLiveTransactionSummary(spaceId, range)
  const allSummaryQuery = useLiveTransactionSummary(spaceId)

  useEffect(() => {
    document.title = 'Transactions — Orrery'
    return () => {
      document.title = 'Orrery — Personal finance in motion'
    }
  }, [])

  const accounts = useMemo(() => accountsQuery.data?.accounts ?? [], [accountsQuery.data])
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data])
  const firstMonth = allSummaryQuery.data?.first_date?.slice(0, 7) ?? currentMonth
  const monthOptions: string[] = []
  for (let key = currentMonth; key >= firstMonth; key = shiftMonth(key, -1)) monthOptions.push(key)

  const categoryOptions = useMemo(() => {
    const kind = type === 'income' ? 'income' : type === 'expense' ? 'expense' : null
    return categories
      .filter((category) => !category.archived_at && (kind === null || category.kind === kind))
      .sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name))
  }, [categories, type])

  const filtered = useMemo(
    () => pagesQuery.data?.pages.flatMap((page) => page.transactions) ?? [],
    [pagesQuery.data],
  )
  const filteredCount = filteredSummaryQuery.data?.count
  const monthCount = monthSummaryQuery.data?.count
  // Rows kept from the previous filters while the next ones load.
  const stale = pagesQuery.isPlaceholderData

  const groups = useMemo(() => {
    const byDate = new Map<string, Transaction[]>()
    for (const transaction of filtered) {
      const list = byDate.get(transaction.date) ?? []
      list.push(transaction)
      byDate.set(transaction.date, list)
    }
    return [...byDate.entries()]
  }, [filtered])

  const listSummary = {
    label: month === 'all' ? 'All months so far' : monthLabel(month),
    income: monthSummaryQuery.data?.income_minor ?? 0,
    expenses: monthSummaryQuery.data?.expense_minor ?? 0,
  }
  const totalsReady = monthSummaryQuery.data !== undefined

  const filtersActive =
    type !== 'all' || accountId !== 'all' || categoryId !== 'all' || query.trim() !== ''
  const net = listSummary.income - listSummary.expenses

  function clearFilters() {
    setType('all')
    setAccountId('all')
    setCategoryId('all')
    setQuery('')
  }

  function handleTypeChange(next: TypeFilter) {
    setType(next)
    if (next === 'transfer') {
      setCategoryId('all')
    } else if (categoryId !== 'all') {
      const selected = categories.find((item) => item.id === categoryId)
      if (selected && next !== 'all' && selected.kind !== next) setCategoryId('all')
    }
  }

  const hasAnyTransactions = (allSummaryQuery.data?.count ?? 0) > 0
  const emptyMonth = hasAnyTransactions && monthCount === 0 && !filtersActive
  const loading =
    pagesQuery.isPending ||
    (stale && filtered.length === 0) ||
    monthSummaryQuery.isPending ||
    allSummaryQuery.isPending ||
    accountsQuery.isPending ||
    categoriesQuery.isPending
  const loadError = pagesQuery.error ?? allSummaryQuery.error ?? monthSummaryQuery.error

  return (
    <div>
      <PageHeader
        title="Transactions"
        description="Review, filter, and record income, expenses, and transfers in chronological order."
        actions={
          <Button variant="primary" onClick={() => openTransaction()}>
            <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
            Add transaction
          </Button>
        }
      />

      <section
        aria-label={`Cash flow for ${listSummary.label}`}
        className="on-dark mb-4 grid overflow-hidden rounded-panel border border-neutral-950/50 bg-neutral-900 text-white shadow-panel sm:grid-cols-3"
      >
        <SummaryCell
          tone="income"
          label="Income"
          period={listSummary.label}
          value={totalsReady ? formatSignedMoney(listSummary.income, currency, 'plus') : '—'}
          valueClass="text-income-bright"
        />
        <SummaryCell
          tone="expense"
          label="Expenses"
          period={listSummary.label}
          value={totalsReady ? formatSignedMoney(listSummary.expenses, currency, 'minus') : '—'}
          valueClass="text-expense-bright"
        />
        <SummaryCell
          tone="net"
          label="Net"
          period={listSummary.label}
          value={totalsReady ? formatMoney(net, currency) : '—'}
          valueClass={net < 0 ? 'text-expense-bright' : net > 0 ? 'text-income-bright' : 'text-white'}
          note="Transfers excluded"
        />
      </section>

      <section
        aria-label="Filter transactions"
        className="rounded-panel border border-line bg-surface p-4 shadow-panel"
      >
        <div className="grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-4 xl:grid-cols-[minmax(12rem,1.35fr)_repeat(4,minmax(0,1fr))]">
          <div className="col-span-2 xl:col-span-1">
            <label htmlFor="tx-search" className="field-label">
              Search notes
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
                aria-hidden="true"
              />
              <input
                id="tx-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="e.g. market, salary, card"
                className="field-input pl-10"
              />
            </div>
          </div>

          <div>
            <label htmlFor="tx-month-filter" className="field-label">
              Month
            </label>
            <Select
              id="tx-month-filter"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
            >
              <option value="all">All months</option>
              {monthOptions.map((key) => (
                <option key={key} value={key}>
                  {shortMonthLabel(key)}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label htmlFor="tx-type-filter" className="field-label">
              Type
            </label>
            <Select
              id="tx-type-filter"
              value={type}
              onChange={(event) => handleTypeChange(event.target.value as TypeFilter)}
            >
              <option value="all">All types</option>
              <option value="expense">Expenses</option>
              <option value="income">Income</option>
              <option value="transfer">Transfers</option>
            </Select>
          </div>

          <div>
            <label htmlFor="tx-category-filter" className="field-label">
              Category
            </label>
            <Select
              id="tx-category-filter"
              value={categoryId}
              disabled={type === 'transfer'}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              <option value="all">All categories</option>
              {categoryOptions.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.kind === 'income' ? 'Income · ' : 'Expense · '}
                  {category.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label htmlFor="tx-account-filter" className="field-label">
              Account
            </label>
            <Select
              id="tx-account-filter"
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
            >
              <option value="all">All accounts</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                  {account.archived_at ? ' (archived)' : ''}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {filtersActive && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line/80 pt-3.5">
            <p className="text-xs text-ink-soft" role="status">
              Showing <span className="font-semibold text-ink">{filteredCount ?? '…'}</span> of{' '}
              {monthCount ?? '…'} {monthCount === 1 ? 'entry' : 'entries'} for{' '}
              {month === 'all' ? 'all months' : monthLabel(month)}.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-[0.25rem] px-2 text-xs font-bold text-neutral-700 transition-colors hover:bg-neutral-50"
            >
              <X className="size-3.5" aria-hidden="true" />
              Clear filters
            </button>
          </div>
        )}
      </section>

      {loading ? (
        <section className="mt-4 rounded-panel border border-line bg-surface px-5 py-8 text-sm text-ink-soft shadow-panel">
          Loading transactions…
        </section>
      ) : loadError ? (
        <section role="alert" className="mt-4 rounded-panel border border-neutral-950/20 bg-danger-50 px-5 py-8 text-sm font-semibold text-danger-700 shadow-panel">
          {loadError instanceof ApiError ? loadError.message : 'Could not load transactions.'}
        </section>
      ) : !hasAnyTransactions ? (
        <div className="mt-4 flex items-start gap-3.5 rounded-panel border border-line bg-surface px-5 py-5 shadow-panel">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-control border border-white/25 bg-neutral-900 text-white">
            <ArrowLeftRight className="size-[1.05rem]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-[1.1rem] font-bold leading-tight tracking-[-0.025em]">
              No entries yet
            </h2>
            <p className="mt-1 max-w-lg text-[0.8125rem] leading-5 text-ink-soft">
              {accounts.filter((account) => !account.archived_at).length === 0
                ? 'Add an account first, then record income, expenses, and transfers.'
                : 'Record your first income or expense. Balances and monthly totals update with it.'}
            </p>
            {accounts.filter((account) => !account.archived_at).length === 0 && (
              <Link
                to="/accounts"
                className="mt-2 inline-flex text-xs font-bold text-ink underline underline-offset-4"
              >
                Go to accounts
              </Link>
            )}
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-4 flex flex-col items-start rounded-panel border border-dashed border-line-strong bg-surface px-5 py-8 shadow-panel sm:px-6">
          <span className="flex size-10 items-center justify-center rounded-control border border-line bg-surface-muted text-ink-soft">
            <SearchX className="size-[1.05rem]" aria-hidden="true" />
          </span>
          <h2 className="mt-3 font-display text-[1.15rem] font-bold leading-tight tracking-[-0.025em]">
            {emptyMonth ? `Nothing recorded in ${monthLabel(month)}` : 'No entries match these filters'}
          </h2>
          <p className="mt-1 max-w-md text-[0.8125rem] leading-5 text-ink-soft">
            {emptyMonth
              ? 'Choose another month, or record an income or expense for this one.'
              : 'Try a different month, category, or search word. Nothing has been removed.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {emptyMonth && (
              <Button variant="secondary" onClick={() => setMonth(currentMonth)}>
                Back to {monthLabel(currentMonth)}
              </Button>
            )}
            {filtersActive && (
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </div>
        </div>
      ) : (
        <section
          aria-label="Transaction list"
          aria-busy={stale}
          className={cn(
            'mt-4 overflow-hidden rounded-panel border border-line bg-surface shadow-panel',
            stale && 'opacity-60',
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
            <h2 className="font-display text-[1.05rem] font-bold leading-tight tracking-[-0.025em]">
              {month === 'all' ? 'All entries' : monthLabel(month)}
            </h2>
            <p className="text-[0.6875rem] text-ink-soft">
              {filteredCount ?? '…'} {filteredCount === 1 ? 'entry' : 'entries'} · newest first
            </p>
          </div>

          {groups.map(([date, items], index) => {
            // The oldest loaded day may continue on the next page.
            const partialDay = pagesQuery.hasNextPage && index === groups.length - 1
            let dayIncome = 0
            let dayExpenses = 0
            for (const transaction of items) {
              if (transaction.type === 'income') dayIncome += transaction.amount_minor
              if (transaction.type === 'expense') dayExpenses += transaction.amount_minor
            }
            const dayNet = dayIncome - dayExpenses
            const hasCashFlow = dayIncome > 0 || dayExpenses > 0
            return (
              <section key={date} aria-label={formatWeekdayDate(date)}>
                <div className="flex items-center justify-between gap-3 border-y border-line/70 bg-surface-soft px-4 py-1.5 sm:px-5">
                  <h3 className="text-[0.625rem] font-bold uppercase tracking-[0.12em] text-ink-soft">
                    {formatDayHeading(date)}
                  </h3>
                  <span
                    className={cn(
                      'text-[0.625rem] font-semibold tabular-nums',
                      hasCashFlow && dayNet > 0 && 'text-income',
                      hasCashFlow && dayNet < 0 && 'text-expense',
                      (!hasCashFlow || dayNet === 0) && 'text-ink-soft',
                    )}
                  >
                    {partialDay
                      ? 'More below'
                      : hasCashFlow
                      ? `Net ${dayNet >= 0 ? formatSignedMoney(dayNet, currency, 'plus') : formatSignedMoney(dayNet, currency, 'minus')}`
                      : 'Transfers only'}
                  </span>
                </div>
                <ul className="divide-y divide-line/70">
                  {items.map((transaction) => (
                    <li key={transaction.id}>
                      <TransactionRow
                        tx={transaction}
                        accounts={accounts}
                        categories={categories}
                        currency={currency}
                        onOpen={() =>
                          openTransaction({ transactionId: transaction.id, transaction })
                        }
                      />
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
          {pagesQuery.hasNextPage && (
            <div className="flex justify-center border-t border-line px-4 py-3">
              <Button
                variant="secondary"
                disabled={stale || pagesQuery.isFetchingNextPage}
                onClick={() => void pagesQuery.fetchNextPage()}
              >
                {pagesQuery.isFetchingNextPage ? 'Loading…' : 'Load more'}
              </Button>
            </div>
          )}
        </section>
      )}
    </div>
  )
}

function SummaryCell({
  tone,
  label,
  period,
  value,
  valueClass,
  note,
}: {
  tone: 'income' | 'expense' | 'net'
  label: string
  period: string
  value: string
  valueClass: string
  note?: string
}) {
  const toneClass = {
    income: 'bg-income-bright',
    expense: 'bg-expense-bright',
    net: 'bg-white/80',
  }[tone]

  return (
    <div className="border-b border-white/10 px-4 py-3.5 last:border-b-0 sm:border-b-0 sm:border-r sm:px-5 sm:last:border-r-0">
      <p className="flex items-center gap-2 text-[0.6875rem] font-semibold text-white/65">
        <span aria-hidden="true" className={`size-1.5 rounded-[1px] ${toneClass}`} />
        {label} <span className="font-normal text-white/55">· {period}</span>
      </p>
      <p className={cn('figure mt-1.5 break-words text-[1.55rem] leading-none sm:text-[1.7rem]', valueClass)}>
        {value}
      </p>
      {note && <p className="mt-1.5 text-[0.625rem] leading-4 text-white/55">{note}</p>}
    </div>
  )
}

function TransactionRow({
  tx,
  accounts,
  categories,
  currency,
  onOpen,
}: {
  tx: Transaction
  accounts: Array<{ id: string; name: string }>
  categories: Array<{ id: string; name: string }>
  currency: string
  onOpen: () => void
}) {
  const category = categories.find((item) => item.id === tx.category_id)
  const categoryName = category?.name ?? 'Uncategorized'
  const accountName = (id: string | null) =>
    accounts.find((account) => account.id === id)?.name ?? 'Unknown account'
  const primaryAccountId = tx.type === 'income' ? tx.target_account_id : tx.source_account_id

  const title = tx.note || (tx.type === 'transfer' ? 'Transfer' : categoryName)
  let meta: string
  if (tx.type === 'transfer') {
    meta = `${accountName(tx.source_account_id)} → ${accountName(tx.target_account_id)}`
  } else if (tx.note) {
    meta = `${categoryName} · ${accountName(primaryAccountId)}`
  } else {
    meta = accountName(primaryAccountId)
  }

  const signed =
    tx.type === 'income'
      ? formatSignedMoney(tx.amount_minor, currency, 'plus')
      : tx.type === 'expense'
        ? formatSignedMoney(tx.amount_minor, currency, 'minus')
        : formatMoney(tx.amount_minor, currency)

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Edit ${tx.type} ${title} for ${formatMoney(tx.amount_minor, currency)} on ${formatWeekdayDate(tx.date)}`}
      className="group flex min-h-[3.55rem] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-soft sm:px-5"
    >
      <CategoryGlyph icon={categoryIcon(category)} kind={tx.type} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-[0.8125rem] font-bold text-ink">{title}</span>
          {tx.type === 'transfer' && (
            <span className="status-pill bg-transfer-soft text-transfer">Transfer</span>
          )}
        </span>
        <span className="mt-0.5 block truncate text-[0.6875rem] leading-4 text-ink-soft">{meta}</span>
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
        <span className="mt-0.5 block text-[0.625rem] leading-4 text-ink-faint">
          {tx.type === 'income' ? 'Income' : tx.type === 'expense' ? 'Expense' : 'Internal'}
        </span>
      </span>
      <ChevronRight
        className="hidden size-4 shrink-0 text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink sm:block"
        aria-hidden="true"
      />
    </button>
  )
}
