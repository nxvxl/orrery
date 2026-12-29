export type CurrencyCode = 'USD' | 'EUR' | 'IDR' | 'GBP' | 'SGD' | 'JPY'

export type AccountType = 'cash' | 'bank' | 'ewallet' | 'credit' | 'other'

export type CategoryKind = 'income' | 'expense'

export type TransactionType = 'income' | 'expense' | 'transfer'

export type AssetClassKey =
  | 'gold'
  | 'silver'
  | 'stocks'
  | 'bonds'
  | 'property'
  | 'vehicle'
  | 'other'

export type Role = 'owner' | 'editor' | 'viewer'

export type Account = {
  id: string
  name: string
  type: AccountType
  /** Opening balance in minor units. Credit cards may be negative. */
  opening: number
  archived: boolean
}

export type Category = {
  id: string
  name: string
  kind: CategoryKind
  icon: string
  isDefault: boolean
  archived: boolean
}

export type Transaction = {
  id: string
  type: TransactionType
  /** Always a positive amount in minor units. */
  amount: number
  date: string
  /** Source for expenses and transfers, target for income. */
  accountId: string
  /** Target account for transfers only. */
  toAccountId?: string
  categoryId?: string
  note: string
  /** Stable ordering hint for entries recorded on the same day. */
  seq: number
}

export type Asset = {
  id: string
  name: string
  assetClass: AssetClassKey
  /** Total purchase price in minor units. */
  price: number
  date: string
  quantity?: string
  unit?: string
  accountId?: string
  note: string
}

export type Member = {
  id: string
  name: string
  username: string
  role: Role
  isYou?: boolean
  tone: 'ink' | 'graphite' | 'mist' | 'signal'
}

export type Invitation = {
  id: string
  username: string
  role: Exclude<Role, 'owner'>
  invitedLabel: string
  expiresLabel: string
}

export type Space = {
  id: string
  name: string
  currency: CurrencyCode
  timezone: string
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  assets: Asset[]
  members: Member[]
  invitations: Invitation[]
}

export type User = {
  displayName: string
  username: string
}

export type AccountDraft = {
  name: string
  type: AccountType
  opening: number
}

export type CategoryDraft = {
  name: string
  kind: CategoryKind
  icon: string
}

export type TransactionDraft = {
  type: TransactionType
  amount: number
  date: string
  accountId: string
  toAccountId?: string
  categoryId?: string
  note: string
}

export type AssetDraft = {
  name: string
  assetClass: AssetClassKey
  price: number
  date: string
  quantity?: string
  unit?: string
  accountId?: string
  note: string
}

export type SpaceDraft = {
  name: string
  currency: CurrencyCode
  timezone: string
}

export type NewSpaceInput = SpaceDraft
