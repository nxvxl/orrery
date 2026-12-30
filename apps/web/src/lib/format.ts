import { currencyDigits } from '@orrery/api-client'

export { currencyDigits, formatAmountInput, parseAmount } from '@orrery/api-client'

export const TIMEZONES = [
  { value: 'Asia/Jakarta', label: 'Jakarta (GMT+7)' },
  { value: 'Asia/Makassar', label: 'Makassar (GMT+8)' },
  { value: 'Asia/Jayapura', label: 'Jayapura (GMT+9)' },
  { value: 'Asia/Singapore', label: 'Singapore (GMT+8)' },
  { value: 'Europe/Berlin', label: 'Berlin (GMT+1)' },
  { value: 'Europe/London', label: 'London (GMT)' },
  { value: 'America/New_York', label: 'New York (GMT−5)' },
  { value: 'America/Los_Angeles', label: 'Los Angeles (GMT−8)' },
  { value: 'UTC', label: 'UTC' },
] as const

const MONTHS_LONG = [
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

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function currencySymbol(currency: string): string {
  const parts = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
  }).formatToParts(0)
  return parts.find((part) => part.type === 'currency')?.value ?? currency
}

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

export function formatSignedMoney(minor: number, currency: string, sign: 'plus' | 'minus' | 'none'): string {
  const value = formatMoney(Math.abs(minor), currency)
  if (sign === 'plus') return `+${value}`
  if (sign === 'minus') return `−${value}`
  return minor < 0 ? `−${value}` : value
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

export function formatDayHeading(iso: string): string {
  const date = dateFromIso(iso)
  if (Number.isNaN(date.getTime())) return iso
  return `${WEEKDAYS_SHORT[date.getDay()]}, ${MONTHS_SHORT[date.getMonth()]} ${date.getDate()}`
}

export function formatWeekdayDate(iso: string): string {
  const date = dateFromIso(iso)
  if (Number.isNaN(date.getTime())) return iso
  return `${WEEKDAYS_SHORT[date.getDay()]}, ${MONTHS_SHORT[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`
}

export function monthLabel(monthKey: string): string {
  const [yearText, monthText] = monthKey.split('-')
  const monthIndex = Number(monthText) - 1
  switch (monthIndex) {
    case 0:
      return `January ${yearText}`
    case 1:
      return `February ${yearText}`
    case 2:
      return `March ${yearText}`
    case 3:
      return `April ${yearText}`
    case 4:
      return `May ${yearText}`
    case 5:
      return `June ${yearText}`
    case 6:
      return `July ${yearText}`
    case 7:
      return `August ${yearText}`
    case 8:
      return `September ${yearText}`
    case 9:
      return `October ${yearText}`
    case 10:
      return `November ${yearText}`
    case 11:
      return `December ${yearText}`
    default:
      return MONTHS_LONG[0] + ` ${yearText}`
  }
}

export function shortMonthLabel(monthKey: string): string {
  const [yearText, monthText] = monthKey.split('-')
  const monthIndex = Number(monthText) - 1
  if (monthIndex < 0 || monthIndex > 11) return monthKey
  return `${MONTHS_SHORT[monthIndex]} ${yearText}`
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

export function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return count === 1 ? singular : (plural ?? `${singular}s`)
}
