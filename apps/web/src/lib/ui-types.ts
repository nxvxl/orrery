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

export type Member = {
  id: string
  name: string
  username: string
  role: Role
  isYou?: boolean
  tone: 'ink' | 'graphite' | 'mist' | 'signal'
}
