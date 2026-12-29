import type {
  Account,
  Asset,
  AssetClassKey,
  Category,
  CategoryKind,
  Space,
  Transaction,
} from './types'

export function sortedTransactions(space: Space): Transaction[] {
  return [...space.transactions].sort(
    (a, b) => b.date.localeCompare(a.date) || b.seq - a.seq,
  )
}

export function computeAccountBalances(space: Space): Map<string, number> {
  const balances = new Map<string, number>()
  for (const account of space.accounts) {
    balances.set(account.id, account.opening)
  }

  for (const tx of space.transactions) {
    if (tx.type === 'income') {
      balances.set(tx.accountId, (balances.get(tx.accountId) ?? 0) + tx.amount)
    } else if (tx.type === 'expense') {
      balances.set(tx.accountId, (balances.get(tx.accountId) ?? 0) - tx.amount)
    } else {
      balances.set(tx.accountId, (balances.get(tx.accountId) ?? 0) - tx.amount)
      if (tx.toAccountId) {
        balances.set(tx.toAccountId, (balances.get(tx.toAccountId) ?? 0) + tx.amount)
      }
    }
  }

  for (const asset of space.assets) {
    if (asset.accountId) {
      balances.set(asset.accountId, (balances.get(asset.accountId) ?? 0) - asset.price)
    }
  }

  return balances
}

export function accountBalance(space: Space, accountId: string): number {
  return computeAccountBalances(space).get(accountId) ?? 0
}

export function accountActivityCount(space: Space, accountId: string): number {
  const fromTransactions = space.transactions.filter(
    (tx) => tx.accountId === accountId || tx.toAccountId === accountId,
  ).length
  const fromAssets = space.assets.filter((asset) => asset.accountId === accountId).length
  return fromTransactions + fromAssets
}

export function accountBalanceRows(space: Space) {
  const balances = computeAccountBalances(space)
  return space.accounts.map((account) => ({
    account,
    balance: balances.get(account.id) ?? 0,
    activityCount: accountActivityCount(space, account.id),
  }))
}

export type SpaceTotals = {
  accountsTotal: number
  assetsTotal: number
  netWorth: number
  balances: Map<string, number>
}

export function spaceTotals(space: Space): SpaceTotals {
  const balances = computeAccountBalances(space)
  let accountsTotal = 0
  for (const account of space.accounts) {
    // Archived accounts still count; they are part of the space's money.
    accountsTotal += balances.get(account.id) ?? 0
  }
  const assetsTotal = space.assets.reduce((sum, asset) => sum + asset.price, 0)
  return {
    accountsTotal,
    assetsTotal,
    netWorth: accountsTotal + assetsTotal,
    balances,
  }
}

export type MonthSummary = {
  income: number
  expenses: number
  net: number
  savingsRate: number | null
  count: number
}

export function monthSummary(space: Space, monthKey: string): MonthSummary {
  let income = 0
  let expenses = 0
  let count = 0

  for (const tx of space.transactions) {
    if (!tx.date.startsWith(monthKey)) continue
    count += 1
    if (tx.type === 'income') income += tx.amount
    if (tx.type === 'expense') expenses += tx.amount
  }

  const net = income - expenses
  return {
    income,
    expenses,
    net,
    savingsRate: income > 0 ? (net / income) * 100 : null,
    count,
  }
}

export function monthKeysWithData(space: Space): string[] {
  const keys = new Set<string>()
  for (const tx of space.transactions) keys.add(tx.date.slice(0, 7))
  for (const asset of space.assets) keys.add(asset.date.slice(0, 7))
  return [...keys].sort((a, b) => b.localeCompare(a))
}

export function findAccount(space: Space, accountId: string | undefined): Account | undefined {
  if (!accountId) return undefined
  return space.accounts.find((account) => account.id === accountId)
}

export function accountName(space: Space, accountId: string | undefined): string {
  return findAccount(space, accountId)?.name ?? 'Unknown account'
}

export function findCategory(space: Space, categoryId: string | undefined): Category | undefined {
  if (!categoryId) return undefined
  return space.categories.find((category) => category.id === categoryId)
}

export function categoryUsage(space: Space, categoryId: string): number {
  return space.transactions.filter((tx) => tx.categoryId === categoryId).length
}

export function sortedCategories(space: Space, kind: CategoryKind): Category[] {
  return space.categories
    .filter((category) => category.kind === kind)
    .sort((a, b) => {
      if (a.archived !== b.archived) return a.archived ? 1 : -1
      if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1
      return a.name.localeCompare(b.name)
    })
}

export function activeCategories(space: Space, kind: CategoryKind): Category[] {
  return sortedCategories(space, kind).filter((category) => !category.archived)
}

export type AssetClassGroup = {
  key: AssetClassKey
  total: number
  share: number
  items: Asset[]
}

export function assetsByClass(space: Space): AssetClassGroup[] {
  const total = space.assets.reduce((sum, asset) => sum + asset.price, 0)
  const grouped = new Map<AssetClassKey, Asset[]>()
  for (const asset of space.assets) {
    const group = grouped.get(asset.assetClass) ?? []
    group.push(asset)
    grouped.set(asset.assetClass, group)
  }

  // Keep a stable, meaningful class order (largest share first) so the
  // allocation band and its legend always read the same way.
  return [...grouped.entries()]
    .map(([key, items]) => {
      const classTotal = items.reduce((sum, item) => sum + item.price, 0)
      return {
        key,
        total: classTotal,
        share: total > 0 ? (classTotal / total) * 100 : 0,
        items: items.sort((a, b) => b.date.localeCompare(a.date)),
      }
    })
    .sort((a, b) => b.total - a.total)
}

export function sortedAssets(space: Space): Asset[] {
  return [...space.assets].sort(
    (a, b) => b.date.localeCompare(a.date) || b.price - a.price,
  )
}

export function isCreditAccount(account: Account): boolean {
  return account.type === 'credit'
}
