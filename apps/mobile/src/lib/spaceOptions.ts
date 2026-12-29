export const CURRENCIES = [
  { code: 'USD', name: 'US dollar' },
  { code: 'EUR', name: 'Euro' },
  { code: 'GBP', name: 'British pound' },
  { code: 'IDR', name: 'Indonesian rupiah' },
  { code: 'SGD', name: 'Singapore dollar' },
  { code: 'JPY', name: 'Japanese yen' },
  { code: 'MYR', name: 'Malaysian ringgit' },
  { code: 'AUD', name: 'Australian dollar' },
  { code: 'INR', name: 'Indian rupee' },
]

export const COMMON_TIMEZONES = [
  { value: 'Asia/Jakarta', label: 'Jakarta (GMT+7)' },
  { value: 'Asia/Makassar', label: 'Makassar (GMT+8)' },
  { value: 'Asia/Jayapura', label: 'Jayapura (GMT+9)' },
  { value: 'Asia/Singapore', label: 'Singapore (GMT+8)' },
  { value: 'Asia/Kuala_Lumpur', label: 'Kuala Lumpur (GMT+8)' },
  { value: 'Asia/Tokyo', label: 'Tokyo (GMT+9)' },
  { value: 'Europe/London', label: 'London (GMT)' },
  { value: 'Europe/Berlin', label: 'Berlin (GMT+1)' },
  { value: 'America/New_York', label: 'New York (GMT−5)' },
  { value: 'America/Los_Angeles', label: 'Los Angeles (GMT−8)' },
  { value: 'UTC', label: 'UTC' },
]

export function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export function timezoneOptionsFor(detectedTimezone: string) {
  if (COMMON_TIMEZONES.some((item) => item.value === detectedTimezone)) {
    return COMMON_TIMEZONES
  }
  return [{ value: detectedTimezone, label: detectedTimezone }, ...COMMON_TIMEZONES]
}

export function timezoneLabel(value: string): string {
  return COMMON_TIMEZONES.find((item) => item.value === value)?.label ?? value
}

export function currencyName(code: string): string {
  return CURRENCIES.find((item) => item.code === code)?.name ?? code
}
