import { useMemo, useState, type ReactNode } from 'react'
import { CalendarDays, ChartPie } from 'lucide-react'
import type { DailyFlowEntry, ExpenseCategoryTotal } from '@orrery/api-client'
import { formatDate, formatMoney, formatPercent, formatSignedMoney, monthLabel } from '@/mockup/format'
import { cn } from '@/lib/cn'
import {
  axisTicks,
  busiestDayIndex,
  dailyFlowMax,
  dayNumberOf,
  foldExpenseCategories,
  hasDailyActivity,
  sqrtBarPercent,
} from './chart-data'

const PLOT_HEIGHT = 176

function ChartEmpty({
  icon: Icon,
  title,
  detail,
}: {
  icon: typeof CalendarDays
  title: string
  detail: string
}) {
  return (
    <div className="mt-4 flex flex-1 flex-col items-start justify-center gap-3 rounded-[0.375rem] border border-dashed border-line-strong bg-surface-soft px-4 py-5">
      <span className="flex size-9 items-center justify-center rounded-control border border-neutral-700/15 bg-neutral-100 text-neutral-800">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div>
        <p className="text-[0.8125rem] font-bold text-ink">{title}</p>
        <p className="mt-1 text-xs leading-5 text-ink-soft">{detail}</p>
      </div>
    </div>
  )
}

function PanelHeading({
  id,
  eyebrow,
  title,
  legend,
}: {
  id: string
  eyebrow: string
  title: string
  legend?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div>
        <p className="text-[0.625rem] font-bold uppercase tracking-[0.16em] text-ink-faint">
          {eyebrow}
        </p>
        <h2
          id={id}
          className="mt-1 font-display text-[1.05rem] font-bold leading-tight tracking-[-0.025em]"
        >
          {title}
        </h2>
      </div>
      {legend}
    </div>
  )
}

function Swatch({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[0.6875rem] font-semibold text-ink-soft">
      <span aria-hidden="true" className={cn('size-2 rounded-[1px]', className)} />
      {label}
    </span>
  )
}

export function DailyFlowPanel({
  flow,
  currency,
  month,
  loading,
}: {
  flow: DailyFlowEntry[]
  currency: string
  month: string
  loading: boolean
}) {
  const hasActivity = hasDailyActivity(flow)

  return (
    <section
      aria-labelledby="daily-flow-heading"
      className="flex flex-col rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-6 xl:col-span-7"
    >
      <PanelHeading
        id="daily-flow-heading"
        eyebrow="Day by day"
        title="Daily cash flow"
        legend={
          <div className="flex items-center gap-3 pt-0.5">
            <Swatch className="bg-income-fill" label="Income" />
            <Swatch className="bg-expense-fill" label="Expenses" />
          </div>
        }
      />

      {loading ? (
        <p className="mt-5 text-sm text-ink-soft">Loading daily activity…</p>
      ) : !hasActivity ? (
        <ChartEmpty
          icon={CalendarDays}
          title={`No income or expenses recorded in ${monthLabel(month)}`}
          detail="Record an entry in this month to see its daily rhythm. Transfers are excluded."
        />
      ) : (
        <DailyFlowChart flow={flow} currency={currency} month={month} />
      )}
    </section>
  )
}

function DailyFlowChart({
  flow,
  currency,
  month,
}: {
  flow: DailyFlowEntry[]
  currency: string
  month: string
}) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const defaultIndex = busiestDayIndex(flow)
  const selectedIndex = selectedDate ? flow.findIndex((day) => day.date === selectedDate) : -1
  const activeIndex = selectedIndex >= 0 ? selectedIndex : defaultIndex
  const activeDay = flow[activeIndex] ?? flow[0]
  if (!activeDay) return null

  const maxMinor = dailyFlowMax(flow)
  const ticks = axisTicks(maxMinor)

  const barHeight = (value: number) => {
    if (value <= 0) return 0
    return Math.min(Math.max(sqrtBarPercent(value, ticks.top), 2), 100)
  }

  const peakDay = flow[defaultIndex] ?? activeDay

  return (
    <>
      <p className="sr-only">
        Daily income and expenses for {monthLabel(month)}. Highest activity on{' '}
        {formatDate(peakDay.date, 'long')}: income {formatMoney(peakDay.income_minor, currency)},
        expenses {formatMoney(peakDay.expense_minor, currency)}. Bars use a square-root scale.
      </p>

      <div aria-live="polite" className="mt-4 border-t border-line pt-3.5">
        <p className="text-xs font-bold text-ink">{formatDate(activeDay.date, 'long')}</p>
        <dl className="mt-2 grid grid-cols-3 divide-x divide-line overflow-hidden rounded-control border border-line bg-surface-soft">
          <div className="min-w-0 px-3 py-2">
            <dt className="text-[0.5625rem] font-bold uppercase tracking-[0.12em] text-ink-faint">
              Income
            </dt>
            <dd className="mt-1 truncate text-[0.8125rem] font-bold tabular-nums text-income">
              {formatSignedMoney(activeDay.income_minor, currency, 'plus')}
            </dd>
          </div>
          <div className="min-w-0 px-3 py-2">
            <dt className="text-[0.5625rem] font-bold uppercase tracking-[0.12em] text-ink-faint">
              Expenses
            </dt>
            <dd className="mt-1 truncate text-[0.8125rem] font-bold tabular-nums text-expense">
              {formatSignedMoney(activeDay.expense_minor, currency, 'minus')}
            </dd>
          </div>
          <div className="min-w-0 px-3 py-2">
            <dt className="text-[0.5625rem] font-bold uppercase tracking-[0.12em] text-ink-faint">
              Net
            </dt>
            <dd
              className={cn(
                'mt-1 truncate text-[0.8125rem] font-bold tabular-nums',
                activeDay.income_minor - activeDay.expense_minor < 0
                  ? 'text-expense'
                  : activeDay.income_minor - activeDay.expense_minor > 0
                    ? 'text-income'
                    : 'text-ink',
              )}
            >
              {formatSignedMoney(
                activeDay.income_minor - activeDay.expense_minor,
                currency,
                activeDay.income_minor - activeDay.expense_minor < 0
                  ? 'minus'
                  : activeDay.income_minor - activeDay.expense_minor > 0
                    ? 'plus'
                    : 'none',
              )}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-3 flex gap-2">
        <div
          aria-hidden="true"
          className="relative w-14 shrink-0 text-right text-[0.5625rem] leading-none tabular-nums text-ink-faint"
          style={{ height: PLOT_HEIGHT + 16 }}
        >
          <span className="absolute right-0 top-0 -translate-y-1/2">
            {formatMoney(ticks.top, currency)}
          </span>
          {ticks.mid > 0 && (
            <span className="absolute right-0 top-1/2 -translate-y-1/2">
              {formatMoney(ticks.mid, currency)}
            </span>
          )}
          <span className="absolute bottom-4 right-0 translate-y-1/2">0</span>
        </div>

        <div className="min-w-0 flex-1 overflow-x-auto pb-1">
          <div className="min-w-[34rem]">
            <div className="relative" style={{ height: PLOT_HEIGHT }}>
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-line" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-line/70"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-line"
              />

              <div className="absolute inset-0 flex items-end">
                {flow.map((day, index) => {
                  const isActive = index === activeIndex
                  return (
                    <button
                      key={day.date}
                      type="button"
                      aria-pressed={isActive}
                      aria-label={`${formatDate(day.date, 'long')}: income ${formatMoney(
                        day.income_minor,
                        currency,
                      )}, expenses ${formatMoney(day.expense_minor, currency)}`}
                      onClick={() => setSelectedDate(day.date)}
                      onMouseEnter={() => setSelectedDate(day.date)}
                      onFocus={() => setSelectedDate(day.date)}
                      className={cn(
                        'flex h-full min-w-0 flex-1 items-end justify-center rounded-[2px] outline-none transition-colors motion-reduce:transition-none',
                        'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink',
                        isActive ? 'bg-surface-soft' : 'hover:bg-surface-soft/60',
                      )}
                    >
                      <span aria-hidden="true" className="flex h-full w-full items-end justify-center gap-[2px] px-[1px]">
                        <span
                          className="block w-1/2 max-w-[8px] rounded-t-[1px] bg-income-fill"
                          style={{ height: `${barHeight(day.income_minor)}%` }}
                        />
                        <span
                          className="block w-1/2 max-w-[8px] rounded-t-[1px] bg-expense-fill"
                          style={{ height: `${barHeight(day.expense_minor)}%` }}
                        />
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div aria-hidden="true" className="mt-1 flex">
              {flow.map((day) => {
                const number = dayNumberOf(day.date)
                const showLabel = number === 1 || number % 5 === 0
                return (
                  <span
                    key={day.date}
                    className="min-w-0 flex-1 text-center text-[0.5625rem] tabular-nums text-ink-faint"
                  >
                    {showLabel ? number : ''}
                  </span>
                )
              })}
            </div>
          </div>
        </div>
      </div>

    </>
  )
}

export function ExpenseCategoryPanel({
  categories,
  currency,
  month,
  loading,
}: {
  categories: ExpenseCategoryTotal[]
  currency: string
  month: string
  loading: boolean
}) {
  const slices = useMemo(() => foldExpenseCategories(categories), [categories])
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const activeSlice = slices.find((slice) => slice.key === selectedKey) ?? null
  const total = slices.reduce((sum, slice) => sum + slice.amountMinor, 0)

  const toggleSlice = (key: string) => {
    setSelectedKey((current) => (current === key ? null : key))
  }

  const RADIUS = 67
  const STROKE = 26
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS
  const gap = slices.length > 1 ? 3 : 0
  const segments = slices.map((slice, index) => {
    const offsetShare = slices
      .slice(0, index)
      .reduce((sum, earlier) => sum + earlier.share, 0)
    const length = slice.share * CIRCUMFERENCE
    const dash = Math.max(length - gap, 0)
    return { ...slice, dash, dashOffset: -offsetShare * CIRCUMFERENCE }
  })

  return (
    <section
      aria-labelledby="expense-categories-heading"
      className="flex flex-col rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-6 xl:col-span-5"
    >
      <PanelHeading id="expense-categories-heading" eyebrow="Where it went" title="Expense categories" />

      {loading ? (
        <p className="mt-5 text-sm text-ink-soft">Loading category breakdown…</p>
      ) : slices.length === 0 ? (
        <ChartEmpty
          icon={ChartPie}
          title={`No expenses recorded in ${monthLabel(month)}`}
          detail="Expense categories appear here once you record spending in this month."
        />
      ) : (
        <>
          <p className="sr-only">
            Expense categories for {monthLabel(month)}:{' '}
            {slices
              .map((slice) => `${slice.label} ${formatPercent(slice.share * 100)}`)
              .join(', ')}
            .
          </p>

          <div className="mt-4 flex flex-1 flex-col items-center gap-5 border-t border-line pt-4 sm:flex-row sm:items-center">
            <div className="relative size-44 shrink-0">
              <svg
                viewBox="0 0 200 200"
                className="size-full -rotate-90"
                role="img"
                aria-label={`Expense distribution by category for ${monthLabel(month)}. Total ${formatMoney(
                  total,
                  currency,
                )}. ${slices
                  .map((slice) => `${slice.label} ${formatPercent(slice.share * 100)}`)
                  .join(', ')}.`}
              >
                <circle
                  cx="100"
                  cy="100"
                  r={RADIUS}
                  fill="none"
                  stroke="var(--color-surface-muted)"
                  strokeWidth={STROKE}
                />
                {segments.map((segment) => {
                  const isActive = activeSlice?.key === segment.key
                  return (
                    <circle
                      key={segment.key}
                      cx="100"
                      cy="100"
                      r={RADIUS}
                      fill="none"
                      stroke={segment.color}
                      strokeWidth={isActive ? STROKE + 5 : STROKE}
                      strokeDasharray={`${segment.dash} ${CIRCUMFERENCE - segment.dash}`}
                      strokeDashoffset={segment.dashOffset}
                      opacity={activeSlice && !isActive ? 0.4 : 1}
                      className="cursor-pointer transition-[stroke-width,opacity] motion-reduce:transition-none"
                      onClick={() => toggleSlice(segment.key)}
                    />
                  )
                })}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
                {activeSlice ? (
                  <>
                    <span className="figure text-xl leading-none text-ink">
                      {formatPercent(activeSlice.share * 100)}
                    </span>
                    <span className="mt-1 max-w-full truncate text-[0.5625rem] font-bold uppercase tracking-[0.1em] text-ink-faint">
                      {activeSlice.label}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-[0.5625rem] font-bold uppercase tracking-[0.12em] text-ink-faint">
                      Expenses
                    </span>
                    <span
                      className="figure mt-1 max-w-full truncate text-[0.9rem] leading-tight text-ink"
                      title={formatMoney(total, currency)}
                    >
                      {formatMoney(total, currency)}
                    </span>
                  </>
                )}
              </div>
            </div>

            <ul className="w-full min-w-0 flex-1 space-y-0.5">
              {slices.map((slice) => {
                const isActive = activeSlice?.key === slice.key
                const label = slice.isOther ? `Other (${slice.categoryCount})` : slice.label
                return (
                  <li key={slice.key}>
                    <button
                      type="button"
                      aria-pressed={isActive}
                      aria-label={`${slice.label}: ${formatMoney(
                        slice.amountMinor,
                        currency,
                      )}, ${formatPercent(slice.share * 100)} of expenses`}
                      onClick={() => toggleSlice(slice.key)}
                      className={cn(
                        'flex min-h-10 w-full items-center gap-2.5 rounded-control px-2 py-1.5 text-left transition-colors motion-reduce:transition-none',
                        'hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink',
                        isActive && 'bg-surface-soft',
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-[1px]"
                        style={{ backgroundColor: slice.color }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold text-ink" title={label}>
                          {label}
                        </span>
                        <span className="mt-0.5 block text-[0.625rem] tabular-nums text-ink-faint">
                          {formatPercent(slice.share * 100)}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-bold tabular-nums text-ink">
                        {formatMoney(slice.amountMinor, currency)}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        </>
      )}
    </section>
  )
}
