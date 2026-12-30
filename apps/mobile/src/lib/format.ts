import { currencyDigits } from '@orrery/api-client'

export {
  currencyDigits,
  currentMonthKey,
  formatAmountInput,
  monthRange,
  parseAmount,
  todayInTimeZone,
} from '@orrery/api-client'

export function formatMoney(minor: number, currency: string): string {
  const digits = currencyDigits(currency)
  const formatter = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
  return formatter.format(minor / 10 ** digits)
}

export function formatSignedMoney(
  minor: number,
  currency: string,
  sign: 'plus' | 'minus' | 'none',
): string {
  const value = formatMoney(Math.abs(minor), currency)
  if (sign === 'plus') return `+${value}`
  if (sign === 'minus') return `−${value}`
  return minor < 0 ? `−${value}` : value
}

export function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`
}

function dateFromIso(iso: string): Date {
  return new Date(`${iso}T12:00:00`)
}

export function formatDate(iso: string, style: 'long' | 'medium' | 'short' = 'medium'): string {
  const date = dateFromIso(iso)
  if (Number.isNaN(date.getTime())) return iso
  const month = style === 'long' ? 'long' : 'short'
  const year = style === 'short' ? undefined : 'numeric'
  return new Intl.DateTimeFormat('en-US', { month, day: 'numeric', year }).format(date)
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export function monthLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-')
  const index = Number(month) - 1
  if (!year || Number.isNaN(index) || index < 0 || index > 11) return monthKey
  return `${MONTHS[index]} ${year}`
}

export function shiftMonth(monthKey: string, delta: number): string {
  const [yearText, monthText] = monthKey.split('-')
  const date = new Date(Number(yearText), Number(monthText) - 1 + delta, 1, 12)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function formatDayHeading(iso: string): string {
  const date = dateFromIso(iso)
  if (Number.isNaN(date.getTime())) return iso
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(date)
  const month = new Intl.DateTimeFormat('en-US', { month: 'short' }).format(date)
  return `${weekday} · ${month} ${date.getDate()}`
}
