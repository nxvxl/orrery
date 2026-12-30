/**
 * "Today" belongs to the space, not the device: the API rejects dates after
 * today in the space's timezone.
 */
export function todayInTimeZone(timeZone?: string | null, now: Date = new Date()): string {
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
      // Unknown zone on this device: fall back to the device date below.
    }
  }
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function currentMonthKey(timeZone?: string | null, now: Date = new Date()): string {
  return todayInTimeZone(timeZone, now).slice(0, 7)
}

/** First and last day of a `YYYY-MM` month, for transaction date filters. */
export function monthRange(monthKey: string): { from: string; to: string } {
  const [year, month] = monthKey.split('-').map(Number)
  if (!year || !month || month < 1 || month > 12) {
    return { from: `${monthKey}-01`, to: `${monthKey}-01` }
  }
  const lastDay = new Date(year, month, 0).getDate()
  return { from: `${monthKey}-01`, to: `${monthKey}-${String(lastDay).padStart(2, '0')}` }
}
