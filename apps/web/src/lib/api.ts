const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim()

export const API_BASE_URL = (configuredBaseUrl || '/api/v1').replace(/\/+$/, '')

export type FieldError = {
  field: string
  code: string
  message: string
}

type ApiErrorPayload = {
  error?: {
    code?: string
    message?: string
    details?: FieldError[]
  }
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: FieldError[]

  constructor(message: string, status: number, code = 'request_failed', details: FieldError[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

type FetchLike = typeof fetch

let accessToken: string | null = null
let refreshInFlight: Promise<boolean> | null = null
let sessionExpiredHandler: (() => void) | null = null

export function getAccessToken(): string | null {
  return accessToken
}

export function setAccessToken(token: string | null): void {
  accessToken = token
}

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler
}

function isAuthPath(path: string): boolean {
  return path === '/auth' || path.startsWith('/auth/')
}

async function parseError(response: Response): Promise<ApiError> {
  let code = 'request_failed'
  let message = `Request failed with status ${response.status}.`
  let details: FieldError[] = []

  try {
    const payload = (await response.json()) as ApiErrorPayload
    if (payload.error?.code) code = payload.error.code
    if (payload.error?.message) message = payload.error.message
    if (Array.isArray(payload.error?.details)) details = payload.error.details
  } catch {
    // Keep generic error when the body is not a JSON error envelope.
  }

  return new ApiError(message, response.status, code, details)
}

async function performRequest(
  path: string,
  init: RequestInit | undefined,
  fetcher: FetchLike,
  allowRefresh: boolean,
): Promise<Response> {
  const headers = new Headers(init?.headers)
  headers.set('Accept', 'application/json')
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`)
  }

  let response: Response
  try {
    response = await fetcher(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
      credentials: 'include',
    })
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Unknown network error'
    throw new ApiError(`Unable to reach the Orrery API: ${reason}`, 0, 'network_error')
  }

  if (response.status === 401 && allowRefresh && !isAuthPath(path)) {
    const refreshed = await refreshAccessToken(fetcher)
    if (refreshed) {
      return performRequest(path, init, fetcher, false)
    }
  }

  return response
}

async function refreshAccessToken(fetcher: FetchLike): Promise<boolean> {
  if (refreshInFlight) {
    return refreshInFlight
  }

  refreshInFlight = (async () => {
    try {
      const response = await fetcher(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        credentials: 'include',
      })
      if (!response.ok) {
        accessToken = null
        sessionExpiredHandler?.()
        return false
      }
      const session = (await response.json()) as SessionResponse
      accessToken = session.access_token
      return true
    } catch {
      accessToken = null
      sessionExpiredHandler?.()
      return false
    } finally {
      refreshInFlight = null
    }
  })()

  return refreshInFlight
}

export async function apiRequest<T>(
  path: string,
  init?: RequestInit,
  fetcher: FetchLike = fetch,
): Promise<T> {
  const response = await performRequest(path, init, fetcher, true)

  if (!response.ok) {
    throw await parseError(response)
  }
  if (response.status === 204) {
    return undefined as T
  }
  return (await response.json()) as T
}

// --- Health ---

export type HealthResponse = {
  status: string
  service: string
  version: string
  time: string
}

export function getHealth(fetcher: FetchLike = fetch): Promise<HealthResponse> {
  return apiRequest<HealthResponse>('/health', undefined, fetcher)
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

function jsonRequest(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}

export async function register(input: {
  username: string
  password: string
  display_name?: string
}): Promise<SessionResponse> {
  const session = await apiRequest<SessionResponse>('/auth/register', jsonRequest('POST', input))
  setAccessToken(session.access_token)
  return session
}

export async function login(input: { username: string; password: string }): Promise<SessionResponse> {
  const session = await apiRequest<SessionResponse>('/auth/login', jsonRequest('POST', input))
  setAccessToken(session.access_token)
  return session
}

let bootstrapRefreshInFlight: Promise<SessionResponse | null> | null = null

/** Bootstrap or manually refresh the web session using the HttpOnly cookie. */
export async function refreshSession(): Promise<SessionResponse | null> {
  // Refresh tokens rotate and are single-use. Deduplicate concurrent bootstrap
  // calls (for example React StrictMode's double effect) so the second call
  // cannot replay a token that the first call just rotated.
  if (bootstrapRefreshInFlight) return bootstrapRefreshInFlight

  bootstrapRefreshInFlight = (async () => {
    try {
      const session = await apiRequest<SessionResponse>('/auth/refresh', { method: 'POST' })
      setAccessToken(session.access_token)
      return session
    } catch (error) {
      setAccessToken(null)
      if (error instanceof ApiError) {
        return null
      }
      throw error
    } finally {
      bootstrapRefreshInFlight = null
    }
  })()

  return bootstrapRefreshInFlight
}

export async function logout(): Promise<void> {
  try {
    await apiRequest<void>('/auth/logout', { method: 'POST' })
  } finally {
    setAccessToken(null)
  }
}

export function getMe(): Promise<User> {
  return apiRequest<User>('/me')
}

export async function updateMe(input: { display_name: string }): Promise<User> {
  return apiRequest<User>('/me', jsonRequest('PATCH', input))
}

export function changePassword(input: {
  current_password: string
  new_password: string
}): Promise<void> {
  return apiRequest<void>('/me/password', jsonRequest('POST', input))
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

export async function listSpaces(): Promise<Space[]> {
  const response = await apiRequest<{ spaces: Space[] }>('/spaces')
  return response.spaces
}

export function createSpace(input: CreateSpaceInput): Promise<Space> {
  return apiRequest<Space>('/spaces', jsonRequest('POST', input))
}

export function getSpace(spaceId: string): Promise<Space> {
  return apiRequest<Space>(`/spaces/${spaceId}`)
}

export function updateSpace(spaceId: string, input: UpdateSpaceInput): Promise<Space> {
  return apiRequest<Space>(`/spaces/${spaceId}`, jsonRequest('PATCH', input))
}

export function deleteSpace(spaceId: string): Promise<void> {
  return apiRequest<void>(`/spaces/${spaceId}`, { method: 'DELETE' })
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

export type Transaction = {
  id: string
  space_id: string
  type: 'income' | 'expense' | 'transfer'
  amount_minor: number
  date: string
  note: string | null
  source_account_id: string | null
  target_account_id: string | null
  category_id: string | null
  created_at: string
  updated_at: string
}

export type OverviewResponse = {
  space_id: string
  summary: MonthSummary
  net_worth: NetWorthSummary
  asset_allocation: AssetAllocation[]
  assets: AssetSummary[]
  recent_transactions: Transaction[]
  has_accounts: boolean
  has_transactions: boolean
  has_assets: boolean
}

export function getOverview(spaceId: string, month?: string): Promise<OverviewResponse> {
  const query = month ? `?month=${encodeURIComponent(month)}` : ''
  return apiRequest<OverviewResponse>(`/spaces/${spaceId}/overview${query}`)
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

export function listAccounts(spaceId: string, includeArchived = true): Promise<AccountListResponse> {
  return apiRequest<AccountListResponse>(`/spaces/${spaceId}/accounts?include_archived=${includeArchived}`)
}

export function getAccount(spaceId: string, accountId: string): Promise<Account> {
  return apiRequest<Account>(`/spaces/${spaceId}/accounts/${accountId}`)
}

export function createAccount(spaceId: string, input: AccountInput): Promise<Account> {
  return apiRequest<Account>(`/spaces/${spaceId}/accounts`, jsonRequest('POST', input))
}

export function updateAccount(spaceId: string, accountId: string, input: Partial<AccountInput>): Promise<Account> {
  return apiRequest<Account>(`/spaces/${spaceId}/accounts/${accountId}`, jsonRequest('PATCH', input))
}

export function setAccountArchived(spaceId: string, accountId: string, archived: boolean): Promise<Account> {
  return apiRequest<Account>(`/spaces/${spaceId}/accounts/${accountId}/${archived ? 'archive' : 'unarchive'}`, { method: 'POST' })
}

export function deleteAccount(spaceId: string, accountId: string): Promise<void> {
  return apiRequest<void>(`/spaces/${spaceId}/accounts/${accountId}`, { method: 'DELETE' })
}

// --- Categories ---

export type CategoryKind = 'income' | 'expense'

export type Category = {
  id: string
  space_id: string
  name: string
  kind: CategoryKind
  is_default: boolean
  archived_at: string | null
  created_at: string
  updated_at: string
}

export type CategoryInput = {
  name: string
  kind: CategoryKind
}

export function listCategories(spaceId: string, includeArchived = false): Promise<Category[]> {
  return apiRequest<{ categories: Category[] }>(`/spaces/${spaceId}/categories?include_archived=${includeArchived}`).then((r) => r.categories)
}

export function createCategory(spaceId: string, input: CategoryInput): Promise<Category> {
  return apiRequest<Category>(`/spaces/${spaceId}/categories`, jsonRequest('POST', input))
}

export function updateCategory(spaceId: string, categoryId: string, input: { name?: string }): Promise<Category> {
  return apiRequest<Category>(`/spaces/${spaceId}/categories/${categoryId}`, jsonRequest('PATCH', input))
}

export function setCategoryArchived(spaceId: string, categoryId: string, archived: boolean): Promise<Category> {
  return apiRequest<Category>(`/spaces/${spaceId}/categories/${categoryId}/${archived ? 'archive' : 'unarchive'}`, { method: 'POST' })
}

export function deleteCategory(spaceId: string, categoryId: string, reassignTo?: string): Promise<void> {
  const query = reassignTo ? `?reassign_to_category_id=${encodeURIComponent(reassignTo)}` : ''
  return apiRequest<void>(`/spaces/${spaceId}/categories/${categoryId}${query}`, { method: 'DELETE' })
}

// --- Transactions ---

export type TransactionType = Transaction['type']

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
  type?: Transaction['type'] | ''
  account_id?: string
  category_id?: string
  from?: string
  to?: string
  q?: string
  limit?: number
  cursor?: string
}

export type TransactionListResponse = {
  transactions: Transaction[]
  next_cursor: string | null
}

export function listTransactions(spaceId: string, filters: TransactionFilters = {}): Promise<TransactionListResponse> {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value !== '' && value !== undefined && value !== null) params.set(key, String(value))
  }
  const query = params.toString()
  return apiRequest<TransactionListResponse>(`/spaces/${spaceId}/transactions${query ? `?${query}` : ''}`)
}

export function createTransaction(spaceId: string, input: TransactionInput, idempotencyKey?: string): Promise<Transaction> {
  const init = jsonRequest('POST', input)
  if (idempotencyKey) init.headers = { ...(init.headers as Record<string, string>), 'Idempotency-Key': idempotencyKey }
  return apiRequest<Transaction>(`/spaces/${spaceId}/transactions`, init)
}

export function updateTransaction(spaceId: string, transactionId: string, input: TransactionInput): Promise<Transaction> {
  return apiRequest<Transaction>(`/spaces/${spaceId}/transactions/${transactionId}`, jsonRequest('PUT', input))
}

export function deleteTransaction(spaceId: string, transactionId: string): Promise<void> {
  return apiRequest<void>(`/spaces/${spaceId}/transactions/${transactionId}`, { method: 'DELETE' })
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

export function listAssets(spaceId: string): Promise<AssetListResponse> {
  return apiRequest<AssetListResponse>(`/spaces/${spaceId}/assets`)
}

export function createAsset(spaceId: string, input: AssetInput): Promise<Asset> {
  return apiRequest<Asset>(`/spaces/${spaceId}/assets`, jsonRequest('POST', input))
}

export function updateAsset(spaceId: string, assetId: string, input: AssetInput): Promise<Asset> {
  return apiRequest<Asset>(`/spaces/${spaceId}/assets/${assetId}`, jsonRequest('PUT', input))
}

export function deleteAsset(spaceId: string, assetId: string): Promise<void> {
  return apiRequest<void>(`/spaces/${spaceId}/assets/${assetId}`, { method: 'DELETE' })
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

export function listMembers(spaceId: string): Promise<Member[]> {
  return apiRequest<{ members: Member[] }>(`/spaces/${spaceId}/members`).then((r) => r.members)
}

export function updateMemberRole(spaceId: string, userId: string, role: Exclude<SpaceRole, 'owner'>): Promise<Member> {
  return apiRequest<Member>(`/spaces/${spaceId}/members/${userId}`, jsonRequest('PATCH', { role }))
}

export function removeMember(spaceId: string, userId: string): Promise<void> {
  return apiRequest<void>(`/spaces/${spaceId}/members/${userId}`, { method: 'DELETE' })
}

export function leaveSpace(spaceId: string): Promise<void> {
  return apiRequest<void>(`/spaces/${spaceId}/members/me`, { method: 'DELETE' })
}

export function transferOwnership(
  spaceId: string,
  userId: string,
): Promise<{ space_id: string; owner_user_id: string; previous_owner_role: string }> {
  return apiRequest(`/spaces/${spaceId}/ownership/transfer`, jsonRequest('POST', { user_id: userId }))
}

export function listSpaceInvitations(spaceId: string): Promise<Invitation[]> {
  return apiRequest<{ invitations: Invitation[] }>(`/spaces/${spaceId}/invitations`).then((r) => r.invitations)
}

export function inviteMember(spaceId: string, input: { username: string; role: Exclude<SpaceRole, 'owner'> }): Promise<Invitation> {
  return apiRequest<Invitation>(`/spaces/${spaceId}/invitations`, jsonRequest('POST', input))
}

export function revokeInvitation(spaceId: string, invitationId: string): Promise<void> {
  return apiRequest<void>(`/spaces/${spaceId}/invitations/${invitationId}`, { method: 'DELETE' })
}

export function listInbox(): Promise<Invitation[]> {
  return apiRequest<{ invitations: Invitation[] }>('/invitations').then((r) => r.invitations)
}

export function acceptInvitation(invitationId: string): Promise<Member> {
  return apiRequest<Member>(`/invitations/${invitationId}/accept`, { method: 'POST' })
}

export function declineInvitation(invitationId: string): Promise<void> {
  return apiRequest<void>(`/invitations/${invitationId}/decline`, { method: 'POST' })
}
