export type HealthResponse = {
  status: string
  service: string
  version: string
  time: string
}

// --- Auth ---

export type User = {
  id: string
  username: string
  display_name: string
  created_at: string
  updated_at: string
}

export type SessionResponse = {
  user: User
  access_token: string
  token_type: 'Bearer'
  expires_in: number
  refresh_token?: string
  refresh_expires_in: number
}

// --- Spaces ---

export type SpaceRole = 'owner' | 'editor' | 'viewer'

export type Space = {
  id: string
  name: string
  base_currency: string | null
  timezone: string | null
  onboarding_complete: boolean
  role: SpaceRole
  created_at: string
  updated_at: string
}

export type CreateSpaceInput = {
  name: string
  base_currency: string
  timezone: string
}

export type UpdateSpaceInput = {
  name?: string
  base_currency?: string
  timezone?: string
}

// --- Overview ---

export type MonthSummary = {
  month: string
  income_minor: number
  expenses_minor: number
  net_savings_minor: number
  savings_rate: number | null
}

export type NetWorthSummary = {
  total_minor: number
  accounts_total_minor: number
  assets_total_minor: number
}

export type AssetAllocation = {
  class: string
  value_minor: number
}

export type AssetSummary = {
  id: string
  name: string
  class: string
  purchase_price_minor: number
  purchase_date: string
  source_account_id: string | null
}

export type TransactionType = 'income' | 'expense' | 'transfer'

export type Transaction = {
  id: string
  space_id: string
  type: TransactionType
  amount_minor: number
  date: string
  note: string | null
  source_account_id: string | null
  target_account_id: string | null
  category_id: string | null
  created_at: string
  updated_at: string
}

export type DailyFlowEntry = {
  date: string
  income_minor: number
  expense_minor: number
}

export type ExpenseCategoryTotal = {
  category_id: string
  category_name: string
  amount_minor: number
}

export type OverviewResponse = {
  space_id: string
  summary: MonthSummary
  net_worth: NetWorthSummary
  daily_flow: DailyFlowEntry[]
  expense_by_category: ExpenseCategoryTotal[]
  asset_allocation: AssetAllocation[]
  assets: AssetSummary[]
  recent_transactions: Transaction[]
  has_accounts: boolean
  has_transactions: boolean
  has_assets: boolean
}

// --- Accounts ---

export type AccountType = 'cash' | 'bank' | 'ewallet' | 'credit_card' | 'other'

export type Account = {
  id: string
  space_id: string
  name: string
  type: AccountType
  opening_balance_minor: number
  current_balance_minor: number
  transaction_count: number
  archived_at: string | null
  created_at: string
  updated_at: string
}

export type AccountListResponse = {
  accounts: Account[]
  total_balance_minor: number
}

export type AccountInput = {
  name: string
  type: AccountType
  opening_balance_minor?: number
}

// --- Categories ---

export type CategoryKind = 'income' | 'expense'

export type Category = {
  id: string
  space_id: string
  name: string
  kind: CategoryKind
  is_default: boolean
  transaction_count: number
  archived_at: string | null
  created_at: string
  updated_at: string
}

export type CategoryInput = {
  name: string
  kind: CategoryKind
}

export type UpdateCategoryInput = {
  name?: string
  kind?: CategoryKind
}

// --- Transactions ---

export type TransactionInput = {
  type: TransactionType
  amount_minor: number
  date: string
  note?: string | null
  source_account_id?: string | null
  target_account_id?: string | null
  category_id?: string | null
}

export type TransactionFilters = {
  type?: TransactionType | ''
  account_id?: string
  category_id?: string
  from?: string
  to?: string
  q?: string
  limit?: number
  cursor?: string
}

/** Totals over every transaction matching a filter. */
export type TransactionSummary = {
  count: number
  income_minor: number
  expense_minor: number
  first_date: string | null
}

export type TransactionListResponse = {
  transactions: Transaction[]
  next_cursor: string | null
}

// --- Assets ---

export type AssetClass = 'gold' | 'silver' | 'stocks' | 'bonds' | 'property' | 'vehicle' | 'other'

export type Asset = {
  id: string
  space_id: string
  name: string
  class: AssetClass
  purchase_price_minor: number
  purchase_date: string
  quantity: string | null
  unit: string | null
  source_account_id: string | null
  note: string | null
  created_by_user_id: string | null
  created_at: string
  updated_at: string
}

export type AssetInput = {
  name: string
  class: AssetClass
  purchase_price_minor: number
  purchase_date: string
  quantity?: string | null
  unit?: string | null
  source_account_id?: string | null
  note?: string | null
}

export type AssetListResponse = {
  assets: Asset[]
  total_value_minor: number
  allocation: AssetAllocation[]
}

// --- Members and invitations ---

export type Member = {
  space_id: string
  user_id: string
  username: string
  display_name: string
  role: SpaceRole
  joined_at: string
}

export type Invitation = {
  id: string
  space_id: string
  space_name: string
  invitee_user_id: string
  invitee_username: string
  invitee_display_name: string
  inviter_user_id: string
  inviter_username: string
  inviter_display_name: string
  role: Exclude<SpaceRole, 'owner'>
  status: string
  expires_at: string
  responded_at: string | null
  created_at: string
}

export type OwnershipTransfer = {
  space_id: string
  owner_user_id: string
  previous_owner_role: string
}

export type RegisterInput = {
  username: string
  password: string
  display_name?: string
}

export type LoginInput = {
  username: string
  password: string
}

export type ChangePasswordInput = {
  current_password: string
  new_password: string
}

export type InviteMemberInput = {
  username: string
  role: Exclude<SpaceRole, 'owner'>
}
