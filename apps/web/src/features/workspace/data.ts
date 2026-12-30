import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import {
  ApiError,
  listAccounts,
  listAssets,
  listCategories,
  getTransactionSummary,
  listTransactions,
  type Account,
  type AccountType as ApiAccountType,
  type Asset,
  type AssetClass,
  type Category,
  type Transaction,
  type TransactionFilters,
} from '@/lib/api'
import {
  formatMoney,
  formatSignedMoney,
  TIMEZONES,
} from '@/lib/format'
import type { AccountType as UiAccountType } from '@/lib/ui-types'

export const CURRENCY_FALLBACK = [
  'USD', 'EUR', 'GBP', 'IDR', 'SGD', 'MYR', 'JPY', 'AUD', 'CAD', 'CHF', 'CNY', 'INR',
  'KRW', 'NZD', 'THB', 'PHP', 'VND', 'AED', 'SAR', 'BRL', 'MXN', 'ZAR', 'TRY', 'PLN',
  'SEK', 'NOK', 'DKK', 'HKD', 'TWD',
]

export const TIMEZONE_FALLBACK = [
  'UTC', 'Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'Asia/Singapore', 'Asia/Kuala_Lumpur',
  'Asia/Tokyo', 'Asia/Seoul', 'Asia/Shanghai', 'Asia/Kolkata', 'Asia/Dubai', 'Europe/London',
  'Europe/Berlin', 'Europe/Paris', 'America/New_York', 'America/Chicago', 'America/Los_Angeles',
  'Australia/Sydney',
]

type IntlWithSupportedValues = { supportedValuesOf?: (key: string) => string[] }

export function supportedValues(key: 'currency' | 'timeZone', fallback: string[]): string[] {
  const intl = Intl as unknown as IntlWithSupportedValues
  try {
    const values = intl.supportedValuesOf?.(key)
    if (values && values.length > 0) return values
  } catch {
    // Fall back to the curated list.
  }
  return fallback
}

export function defaultTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

export function currencyLabel(code: string): string {
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'currency' }).of(code)
    return name && name !== code ? `${code} — ${name}` : code
  } catch {
    return code
  }
}

export function timezoneLabel(zone: string): string {
  const known = TIMEZONES.find((item) => item.value === zone)
  if (known) return known.label
  if (zone === 'UTC') return 'UTC'
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      timeZoneName: 'shortOffset',
    }).formatToParts(new Date())
    const offset = parts.find((part) => part.type === 'timeZoneName')?.value
    return offset ? `${zone} (${offset})` : zone
  } catch {
    return zone
  }
}

export function currencyOf(space: { base_currency: string | null } | undefined): string {
  return space?.base_currency ?? 'USD'
}

export function uiAccountType(type: ApiAccountType): UiAccountType {
  return type === 'credit_card' ? 'credit' : type
}

export function apiAccountType(type: UiAccountType): ApiAccountType {
  return type === 'credit' ? 'credit_card' : type
}

const ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: 'Current password is incorrect.',
}

export function apiErrorToFields(error: unknown): {
  fields: Record<string, string | undefined>
  message: string | undefined
} {
  if (error instanceof ApiError) {
    const fields: Record<string, string | undefined> = {}
    for (const detail of error.details) fields[detail.field] = detail.message
    const message = error.details.length > 0
      ? undefined
      : (ERROR_MESSAGES[error.code] ?? error.message)
    return { fields, message }
  }
  return { fields: {}, message: 'Something went wrong. Please try again.' }
}

const CATEGORY_ICON_BY_NAME: Record<string, string> = {
  salary: 'briefcase',
  freelance: 'laptop',
  'gifts received': 'gift',
  interest: 'hand-coins',
  'other income': 'tag',
  dining: 'utensils',
  groceries: 'basket',
  health: 'heart',
  housing: 'home',
  other: 'tag',
  shopping: 'bag',
  subscriptions: 'tv',
  transport: 'train',
  travel: 'plane',
  utilities: 'bolt',
}

const CATEGORY_ICON_RULES: Array<[RegExp, string]> = [
  [/salary|paycheck|wage|payroll/, 'briefcase'],
  [/freelance|client|consult|design|contract/, 'laptop'],
  [/gift|bonus|present/, 'gift'],
  [/interest|dividend|invest|return/, 'hand-coins'],
  [/dining|restaurant|lunch|dinner|breakfast|coffee|cafe|food/, 'utensils'],
  [/grocer|market|supermarket|basket/, 'basket'],
  [/health|doctor|medical|pharmacy|dentist|gym|fitness/, 'heart'],
  [/utilit|electric|water|internet|phone|bill|power/, 'bolt'],
  [/home|rent|mortgage|house|housing/, 'home'],
  [/shop|cloth|apparel|shoe|fashion/, 'bag'],
  [/subscri|stream|movie|music|software|cloud/, 'tv'],
  [/transport|train|bus|taxi|fuel|gas|commute|parking/, 'train'],
  [/travel|flight|hotel|trip|vacation|holiday/, 'plane'],
  [/book|course|school|tuition|education|class/, 'book'],
  [/pet|pets|vet/, 'heart'],
  [/hobby|craft|art|paint/, 'palette'],
]

/** Live categories have no stored icon, so derive a stable topic glyph from the label. */
export function categoryIcon(category: Pick<Category, 'name'> | undefined): string | undefined {
  if (!category) return undefined
  const key = category.name.trim().toLowerCase()
  if (CATEGORY_ICON_BY_NAME[key]) return CATEGORY_ICON_BY_NAME[key]
  for (const [pattern, icon] of CATEGORY_ICON_RULES) {
    if (pattern.test(key)) return icon
  }
  return 'tag'
}

export function accountNameOf(accounts: Account[], accountId: string | null | undefined): string {
  if (!accountId) return 'Unknown account'
  return accounts.find((account) => account.id === accountId)?.name ?? 'Unknown account'
}

export function transactionTitle(
  tx: Transaction,
  category: Category | undefined,
): string {
  if (tx.note) return tx.note
  if (tx.type === 'transfer') return 'Transfer'
  return category?.name ?? (tx.type === 'income' ? 'Income' : 'Expense')
}

export function transactionMeta(
  tx: Transaction,
  accounts: Account[],
  category: Category | undefined,
  includeCategory = true,
): string {
  if (tx.type === 'transfer') {
    return `${accountNameOf(accounts, tx.source_account_id)} → ${accountNameOf(accounts, tx.target_account_id)}`
  }
  const account = accountNameOf(accounts, tx.type === 'income' ? tx.target_account_id : tx.source_account_id)
  if (!includeCategory) return account
  return `${category?.name ?? 'Uncategorized'} · ${account}`
}

export function signedTransactionAmount(tx: Transaction, currency: string): string {
  if (tx.type === 'income') return formatSignedMoney(tx.amount_minor, currency, 'plus')
  if (tx.type === 'expense') return formatSignedMoney(tx.amount_minor, currency, 'minus')
  return formatMoney(tx.amount_minor, currency)
}

export function sortCategoriesForKind(categories: Category[], kind: 'income' | 'expense'): Category[] {
  return categories
    .filter((category) => category.kind === kind)
    .sort((a, b) => {
      const aArchived = Boolean(a.archived_at)
      const bArchived = Boolean(b.archived_at)
      if (aArchived !== bArchived) return aArchived ? 1 : -1
      if (a.is_default !== b.is_default) return a.is_default ? -1 : 1
      return a.name.localeCompare(b.name)
    })
}

export function assetsSortedNewest(assets: Asset[]): Asset[] {
  return [...assets].sort(
    (a, b) =>
      b.purchase_date.localeCompare(a.purchase_date) ||
      b.created_at.localeCompare(a.created_at) ||
      b.id.localeCompare(a.id),
  )
}

export type AssetClassGroup = {
  key: AssetClass
  total: number
  share: number
  items: Asset[]
}

export function groupAssetsByClass(assets: Asset[]): AssetClassGroup[] {
  const total = assets.reduce((sum, asset) => sum + asset.purchase_price_minor, 0)
  const grouped = new Map<AssetClass, Asset[]>()
  for (const asset of assets) {
    const group = grouped.get(asset.class) ?? []
    group.push(asset)
    grouped.set(asset.class, group)
  }
  return [...grouped.entries()]
    .map(([key, items]) => {
      const classTotal = items.reduce((sum, item) => sum + item.purchase_price_minor, 0)
      return {
        key,
        total: classTotal,
        share: total > 0 ? (classTotal / total) * 100 : 0,
        items: [...items].sort((a, b) => b.purchase_date.localeCompare(a.purchase_date)),
      }
    })
    .sort((a, b) => b.total - a.total)
}

export function useLiveAccounts(spaceId: string | undefined) {
  return useQuery({
    queryKey: ['live', 'accounts', spaceId],
    queryFn: () => listAccounts(spaceId!, true),
    enabled: Boolean(spaceId),
  })
}

export function useLiveCategories(spaceId: string | undefined) {
  return useQuery({
    queryKey: ['live', 'categories', spaceId],
    queryFn: () => listCategories(spaceId!, true),
    enabled: Boolean(spaceId),
  })
}

export function useLiveAssets(spaceId: string | undefined) {
  return useQuery({
    queryKey: ['live', 'assets', spaceId],
    queryFn: () => listAssets(spaceId!),
    enabled: Boolean(spaceId),
  })
}

const PAGE_SIZE = 50

export function useLiveTransactionPages(spaceId: string | undefined, filters: TransactionFilters) {
  return useInfiniteQuery({
    queryKey: ['live', 'transaction-pages', spaceId, filters],
    queryFn: ({ pageParam }) =>
      listTransactions(spaceId!, { ...filters, limit: PAGE_SIZE, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    // Keep the old rows while search or type filters change within one period,
    // but never carry them over to another space or another month.
    placeholderData: (previous, query) => {
      const [, , previousSpace, previousFilters] = query?.queryKey ?? []
      const period = previousFilters as TransactionFilters | undefined
      const samePeriod = period?.from === filters.from && period?.to === filters.to
      return previousSpace === spaceId && samePeriod ? previous : undefined
    },
    enabled: Boolean(spaceId),
  })
}

export function useLiveTransactionSummary(spaceId: string | undefined, filters: TransactionFilters = {}) {
  return useQuery({
    queryKey: ['live', 'transaction-summary', spaceId, filters],
    queryFn: () => getTransactionSummary(spaceId!, filters),
    enabled: Boolean(spaceId),
  })
}
