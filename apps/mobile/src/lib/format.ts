const digitsCache = new Map<string, number>()

export function currencyDigits(currency: string): number {
  const cached = digitsCache.get(currency)
  if (cached !== undefined) return cached
  const digits =
    new Intl.NumberFormat('en-US', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  digitsCache.set(currency, digits)
  return digits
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

export function currentMonthKey(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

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

export function todayInTimeZone(timeZone?: string | null): string {
  const now = new Date()
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(now)
      const year = parts.find((part) => part.type === 'year')?.value
      const month = parts.find((part) => part.type === 'month')?.value
      const day = parts.find((part) => part.type === 'day')?.value
      if (year && month && day) return `${year}-${month}-${day}`
    } catch {
      // Fall back to the device date below.
    }
  }
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function monthRange(monthKey: string): { from: string; to: string } {
  const [yearText, monthText] = monthKey.split('-')
  const year = Number(yearText)
  const month = Number(monthText)
  if (!year || !month || month < 1 || month > 12) {
    return { from: `${monthKey}-01`, to: `${monthKey}-01` }
  }
  const lastDay = new Date(year, month, 0).getDate()
  return {
    from: `${yearText}-${String(month).padStart(2, '0')}-01`,
    to: `${yearText}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
  }
}

export function formatAmountInput(minor: number, currency: string): string {
  const digits = currencyDigits(currency)
  return (minor / 10 ** digits).toFixed(digits)
}

export function parseAmount(
  raw: string,
  currency: string,
  options: { allowNegative?: boolean; allowZero?: boolean } = {},
): { ok: true; minor: number } | { ok: false; error: string } {
  const cleaned = raw.trim().replace(/,/g, '').replace(/\s+/g, '')
  if (!cleaned) return { ok: false, error: 'Enter an amount.' }

  const digits = currencyDigits(currency)
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(cleaned)
  if (!match) {
    return { ok: false, error: 'Use digits only, like 1250 or 1250.50.' }
  }

  const negative = match[1] === '-'
  if (negative && !options.allowNegative) {
    return { ok: false, error: 'Amount must be greater than zero.' }
  }

  const whole = match[2]
  const fraction = match[3] ?? ''
  if (fraction.length > digits) {
    return {
      ok: false,
      error:
        digits === 0
          ? `${currency} amounts don't use decimal places.`
          : `${currency} amounts can have at most ${digits} decimal places.`,
    }
  }

  const padded = digits === 0 ? '' : fraction.padEnd(digits, '0')
  const minor = Number(whole + padded)
  if (!Number.isSafeInteger(minor)) return { ok: false, error: 'That amount is too large to record.' }
  if (minor === 0 && !options.allowZero) {
    return { ok: false, error: 'Amount must be greater than zero.' }
  }

  return { ok: true, minor: negative ? -minor : minor }
}
