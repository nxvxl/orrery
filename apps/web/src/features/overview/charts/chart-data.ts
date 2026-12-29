import type { DailyFlowEntry, ExpenseCategoryTotal } from '@orrery/api-client'

export const MAX_EXPENSE_SLICES = 5

// Fixed qualitative ink order; colors are assigned by descending expense rank so
// adjacent slices stay visually distinct. The "Other" fold always uses neutral ink.
export const EXPENSE_SLICE_COLORS = [
  '#2B5F8C',
  '#9B4A1B',
  '#236B50',
  '#5D44A0',
  '#AD3A4C',
] as const

export const OTHER_SLICE_COLOR = '#8C867B'

export type ExpenseSlice = {
  key: string
  label: string
  amountMinor: number
  share: number
  color: string
  isOther: boolean
  categoryCount: number
}

/**
 * Fold the long tail of expense categories into a single "Other" slice so the
 * donut stays readable. Shares are derived from raw minor units and always sum
 * to 1 across the returned slices.
 */
export function foldExpenseCategories(
  entries: ExpenseCategoryTotal[],
  limit: number = MAX_EXPENSE_SLICES,
): ExpenseSlice[] {
  const positive = entries
    .filter((entry) => entry.amount_minor > 0)
    .sort(
      (a, b) =>
        b.amount_minor - a.amount_minor ||
        a.category_name.localeCompare(b.category_name) ||
        a.category_id.localeCompare(b.category_id),
    )
  if (positive.length === 0) return []

  const total = positive.reduce((sum, entry) => sum + entry.amount_minor, 0)
  if (total <= 0) return []

  const head = positive.slice(0, limit)
  const tail = positive.slice(limit)
  const slices: ExpenseSlice[] = head.map((entry, index) => ({
    key: entry.category_id,
    label: entry.category_name,
    amountMinor: entry.amount_minor,
    share: entry.amount_minor / total,
    color: EXPENSE_SLICE_COLORS[index % EXPENSE_SLICE_COLORS.length],
    isOther: false,
    categoryCount: 1,
  }))

  if (tail.length > 0) {
    const otherTotal = tail.reduce((sum, entry) => sum + entry.amount_minor, 0)
    slices.push({
      key: '__other__',
      label: 'Other',
      amountMinor: otherTotal,
      share: otherTotal / total,
      color: OTHER_SLICE_COLOR,
      isOther: true,
      categoryCount: tail.length,
    })
  }

  return slices
}

export function dailyFlowMax(flow: DailyFlowEntry[]): number {
  let max = 0
  for (const day of flow) {
    if (day.income_minor > max) max = day.income_minor
    if (day.expense_minor > max) max = day.expense_minor
  }
  return max
}

export function hasDailyActivity(flow: DailyFlowEntry[]): boolean {
  return flow.some((day) => day.income_minor > 0 || day.expense_minor > 0)
}

/** Index of the day with the largest combined activity; first day on ties or zero data. */
export function busiestDayIndex(flow: DailyFlowEntry[]): number {
  let best = 0
  let bestTotal = -1
  for (let index = 0; index < flow.length; index += 1) {
    const day = flow[index]
    const total = day.income_minor + day.expense_minor
    if (total > bestTotal) {
      best = index
      bestTotal = total
    }
  }
  return best
}

/** Round a positive minor-unit value up to a 1/2/2.5/5/10 × 10ⁿ ceiling for axis ticks. */
export function niceCeiling(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1
  const magnitude = 10 ** Math.floor(Math.log10(value))
  const normalized = value / magnitude
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10
  return Math.max(1, Math.ceil(step * magnitude))
}

/**
 * Square-root height percentage for a value against the axis ceiling. The
 * non-linear scale keeps smaller days visible when one day dwarfs the rest.
 */
export function sqrtBarPercent(value: number, top: number): number {
  if (value <= 0 || top <= 0) return 0
  return Math.min(Math.sqrt(value / top) * 100, 100)
}

export function axisTicks(maxMinor: number): { top: number; mid: number } {
  const top = niceCeiling(maxMinor)
  // On a square-root scale, half the plot height corresponds to a quarter of the top value.
  const mid = Math.round(top / 4)
  return { top, mid: mid > 0 && mid < top ? mid : 0 }
}

export function dayNumberOf(date: string): number {
  const day = Number(date.slice(8, 10))
  return Number.isFinite(day) ? day : 0
}
