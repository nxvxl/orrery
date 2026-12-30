import { ApiError, parseApiError } from './errors'
import type {
  Account,
  AccountInput,
  AccountListResponse,
  Asset,
  AssetInput,
  AssetListResponse,
  Category,
  CategoryInput,
  ChangePasswordInput,
  CreateSpaceInput,
  HealthResponse,
  Invitation,
  InviteMemberInput,
  LoginInput,
  Member,
  OverviewResponse,
  OwnershipTransfer,
  RegisterInput,
  SessionResponse,
  Space,
  SpaceRole,
  Transaction,
  TransactionFilters,
  TransactionInput,
  TransactionListResponse,
  TransactionSummary,
  UpdateCategoryInput,
  UpdateSpaceInput,
  User,
} from './types'

export type FetchLike = typeof fetch
export type ClientType = 'web' | 'mobile'

export type ApiClientOptions = {
  /** API base URL including the versioned prefix, for example `/api/v1`. */
  baseUrl: string
  /** `web` uses the HttpOnly refresh cookie; `mobile` uses body refresh tokens. */
  clientType?: ClientType
  /** Optional fetch implementation; defaults to globalThis.fetch at call time. */
  fetch?: FetchLike
  /** Fetch credentials mode; defaults to `include` for web and `omit` for mobile. */
  credentials?: RequestCredentials
  /** Mobile only: read the persisted refresh token from OS-protected secure storage. */
  getRefreshToken?: () => string | null | Promise<string | null>
  /** Mobile only: persist or clear (with null) the rotated refresh token. */
  setRefreshToken?: (token: string | null) => void | Promise<void>
  /** Called when a background refresh fails and the session is no longer valid. */
  onSessionExpired?: () => void
}

function jsonRequest(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}

function filterQuery(filters: TransactionFilters): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value !== '' && value !== undefined && value !== null) params.set(key, String(value))
  }
  const query = params.toString()
  return query ? `?${query}` : ''
}

function isAuthPath(path: string): boolean {
  return path === '/auth' || path.startsWith('/auth/')
}

function networkError(error: unknown): ApiError {
  const reason = error instanceof Error ? error.message : 'Unknown network error'
  return new ApiError(`Unable to reach the Orrery API: ${reason}`, 0, 'network_error')
}

/**
 * Framework-agnostic Orrery API client. Owns the in-memory access token and
 * refresh orchestration; the caller supplies transport and (for mobile)
 * secure-storage hooks. No React, DOM, or React Native imports.
 */
export class ApiClient {
  readonly clientType: ClientType

  private baseUrlValue: string
  private authEpoch = 0

  private readonly fetcher?: FetchLike
  private readonly credentials: RequestCredentials
  private readonly getRefreshToken?: () => string | null | Promise<string | null>
  private readonly setRefreshToken?: (token: string | null) => void | Promise<void>

  private accessToken: string | null = null
  private sessionExpiredHandler: (() => void) | null
  private refreshInFlight: Promise<SessionResponse | null> | null = null

  constructor(options: ApiClientOptions) {
    this.baseUrlValue = options.baseUrl.replace(/\/+$/, '')
    this.clientType = options.clientType ?? 'web'
    this.fetcher = options.fetch
    this.credentials = options.credentials ?? (this.clientType === 'mobile' ? 'omit' : 'include')
    this.getRefreshToken = options.getRefreshToken
    this.setRefreshToken = options.setRefreshToken
    this.sessionExpiredHandler = options.onSessionExpired ?? null
  }

  // --- Session state ---

  get baseUrl(): string {
    return this.baseUrlValue
  }

  getBaseUrl(): string {
    return this.baseUrlValue
  }

  /**
   * Point subsequent requests at a different API base URL. Clears the
   * in-memory access token and any in-flight refresh so credentials from the
   * previous server are never sent to the new one.
   */
  setBaseUrl(baseUrl: string): void {
    const normalized = baseUrl.replace(/\/+$/, '')
    if (normalized === this.baseUrlValue) return
    this.baseUrlValue = normalized
    this.accessToken = null
    this.authEpoch += 1
    this.refreshInFlight = null
  }

  getAccessToken(): string | null {
    return this.accessToken
  }

  setAccessToken(token: string | null): void {
    this.accessToken = token
  }

  setSessionExpiredHandler(handler: (() => void) | null): void {
    this.sessionExpiredHandler = handler
  }

  private resolveFetch(fetcher?: FetchLike): FetchLike {
    if (fetcher) return fetcher
    if (this.fetcher) return this.fetcher
    return (input, init) => globalThis.fetch(input, init)
  }

  private async readRefreshToken(): Promise<string | null> {
    if (!this.getRefreshToken) return null
    return (await this.getRefreshToken()) ?? null
  }

  private async writeRefreshToken(token: string | null): Promise<void> {
    if (!this.setRefreshToken) return
    await this.setRefreshToken(token)
  }

  private async clearRefreshTokenQuietly(): Promise<void> {
    try {
      await this.writeRefreshToken(null)
    } catch {
      // Best-effort cleanup; the in-memory access token is already cleared.
    }
  }

  private async applySession(session: SessionResponse): Promise<void> {
    this.accessToken = session.access_token
    if (this.clientType === 'mobile') {
      await this.writeRefreshToken(session.refresh_token ?? null)
    }
  }

  // --- Transport and refresh ---

  private async rawRequest(
    path: string,
    init: RequestInit | undefined,
    fetcher: FetchLike | undefined,
  ): Promise<Response> {
    const headers = new Headers(init?.headers)
    headers.set('Accept', 'application/json')
    if (this.clientType === 'mobile') {
      headers.set('X-Client-Type', 'mobile')
    }

    try {
      return await this.resolveFetch(fetcher)(`${this.baseUrl}${path}`, {
        ...init,
        headers,
        credentials: init?.credentials ?? this.credentials,
      })
    } catch (error) {
      throw networkError(error)
    }
  }

  private async refreshRequestInit(): Promise<RequestInit> {
    if (this.clientType !== 'mobile') {
      return { method: 'POST' }
    }
    const refreshToken = await this.readRefreshToken()
    return {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken ?? '' }),
    }
  }

  private runRefresh(fetcher: FetchLike | undefined, notifyOnFailure: boolean): Promise<SessionResponse | null> {
    if (this.refreshInFlight) return this.refreshInFlight

    const epoch = this.authEpoch
    let request: Promise<SessionResponse | null> | null = null
    request = (async () => {
      try {
        const init = await this.refreshRequestInit()
        const response = await this.rawRequest('/auth/refresh', init, fetcher)
        if (epoch !== this.authEpoch) return null
        if (!response.ok) {
          this.accessToken = null
          if (this.clientType === 'mobile') {
            await this.clearRefreshTokenQuietly()
          }
          if (notifyOnFailure) this.sessionExpiredHandler?.()
          return null
        }
        const session = (await response.json()) as SessionResponse
        if (epoch !== this.authEpoch) return null
        await this.applySession(session)
        return session
      } catch (error) {
        if (epoch !== this.authEpoch) return null
        this.accessToken = null
        if (notifyOnFailure) {
          this.sessionExpiredHandler?.()
          return null
        }
        throw error
      } finally {
        if (this.refreshInFlight === request) this.refreshInFlight = null
      }
    })()
    this.refreshInFlight = request

    return request
  }

  private async performRequest(
    path: string,
    init: RequestInit | undefined,
    fetcher: FetchLike | undefined,
    allowRefresh: boolean,
  ): Promise<Response> {
    const headers = new Headers(init?.headers)
    if (this.accessToken) {
      headers.set('Authorization', `Bearer ${this.accessToken}`)
    }

    const response = await this.rawRequest(path, { ...init, headers }, fetcher)

    if (response.status === 401 && allowRefresh && !isAuthPath(path)) {
      const refreshed = await this.runRefresh(fetcher, true)
      if (refreshed) {
        return this.performRequest(path, init, fetcher, false)
      }
    }

    return response
  }

  async apiRequest<T>(path: string, init?: RequestInit, fetcher?: FetchLike): Promise<T> {
    const response = await this.performRequest(path, init, fetcher, true)

    if (!response.ok) {
      throw await parseApiError(response)
    }
    if (response.status === 204) {
      return undefined as T
    }
    return (await response.json()) as T
  }

  // --- Health ---

  getHealth(fetcher?: FetchLike): Promise<HealthResponse> {
    return this.apiRequest<HealthResponse>('/health', undefined, fetcher)
  }

  // --- Auth ---

  async register(input: RegisterInput): Promise<SessionResponse> {
    const session = await this.apiRequest<SessionResponse>('/auth/register', jsonRequest('POST', input))
    await this.applySession(session)
    return session
  }

  async login(input: LoginInput): Promise<SessionResponse> {
    const session = await this.apiRequest<SessionResponse>('/auth/login', jsonRequest('POST', input))
    await this.applySession(session)
    return session
  }

  /** Refresh the session using the web cookie or the mobile refresh token. */
  async refreshSession(fetcher?: FetchLike): Promise<SessionResponse | null> {
    return this.runRefresh(fetcher, false)
  }

  async logout(fetcher?: FetchLike): Promise<void> {
    try {
      const init: RequestInit =
        this.clientType === 'mobile'
          ? jsonRequest('POST', { refresh_token: (await this.readRefreshToken()) ?? '' })
          : { method: 'POST' }
      const response = await this.rawRequest('/auth/logout', init, fetcher)
      if (!response.ok) {
        throw await parseApiError(response)
      }
    } finally {
      this.accessToken = null
      if (this.clientType === 'mobile') {
        await this.clearRefreshTokenQuietly()
      }
    }
  }

  getMe(): Promise<User> {
    return this.apiRequest<User>('/me')
  }

  updateMe(input: { display_name: string }): Promise<User> {
    return this.apiRequest<User>('/me', jsonRequest('PATCH', input))
  }

  changePassword(input: ChangePasswordInput): Promise<void> {
    return this.apiRequest<void>('/me/password', jsonRequest('POST', input))
  }

  // --- Spaces ---

  async listSpaces(): Promise<Space[]> {
    const response = await this.apiRequest<{ spaces: Space[] }>('/spaces')
    return response.spaces
  }

  createSpace(input: CreateSpaceInput): Promise<Space> {
    return this.apiRequest<Space>('/spaces', jsonRequest('POST', input))
  }

  getSpace(spaceId: string): Promise<Space> {
    return this.apiRequest<Space>(`/spaces/${spaceId}`)
  }

  updateSpace(spaceId: string, input: UpdateSpaceInput): Promise<Space> {
    return this.apiRequest<Space>(`/spaces/${spaceId}`, jsonRequest('PATCH', input))
  }

  deleteSpace(spaceId: string): Promise<void> {
    return this.apiRequest<void>(`/spaces/${spaceId}`, { method: 'DELETE' })
  }

  // --- Overview ---

  getOverview(spaceId: string, month?: string): Promise<OverviewResponse> {
    const query = month ? `?month=${encodeURIComponent(month)}` : ''
    return this.apiRequest<OverviewResponse>(`/spaces/${spaceId}/overview${query}`)
  }

  // --- Accounts ---

  listAccounts(spaceId: string, includeArchived = true): Promise<AccountListResponse> {
    return this.apiRequest<AccountListResponse>(
      `/spaces/${spaceId}/accounts?include_archived=${includeArchived}`,
    )
  }

  getAccount(spaceId: string, accountId: string): Promise<Account> {
    return this.apiRequest<Account>(`/spaces/${spaceId}/accounts/${accountId}`)
  }

  createAccount(spaceId: string, input: AccountInput): Promise<Account> {
    return this.apiRequest<Account>(`/spaces/${spaceId}/accounts`, jsonRequest('POST', input))
  }

  updateAccount(spaceId: string, accountId: string, input: Partial<AccountInput>): Promise<Account> {
    return this.apiRequest<Account>(
      `/spaces/${spaceId}/accounts/${accountId}`,
      jsonRequest('PATCH', input),
    )
  }

  setAccountArchived(spaceId: string, accountId: string, archived: boolean): Promise<Account> {
    return this.apiRequest<Account>(
      `/spaces/${spaceId}/accounts/${accountId}/${archived ? 'archive' : 'unarchive'}`,
      { method: 'POST' },
    )
  }

  deleteAccount(spaceId: string, accountId: string): Promise<void> {
    return this.apiRequest<void>(`/spaces/${spaceId}/accounts/${accountId}`, { method: 'DELETE' })
  }

  // --- Categories ---

  async listCategories(spaceId: string, includeArchived = false): Promise<Category[]> {
    const response = await this.apiRequest<{ categories: Category[] }>(
      `/spaces/${spaceId}/categories?include_archived=${includeArchived}`,
    )
    return response.categories
  }

  createCategory(spaceId: string, input: CategoryInput): Promise<Category> {
    return this.apiRequest<Category>(`/spaces/${spaceId}/categories`, jsonRequest('POST', input))
  }

  updateCategory(spaceId: string, categoryId: string, input: UpdateCategoryInput): Promise<Category> {
    return this.apiRequest<Category>(
      `/spaces/${spaceId}/categories/${categoryId}`,
      jsonRequest('PATCH', input),
    )
  }

  setCategoryArchived(spaceId: string, categoryId: string, archived: boolean): Promise<Category> {
    return this.apiRequest<Category>(
      `/spaces/${spaceId}/categories/${categoryId}/${archived ? 'archive' : 'unarchive'}`,
      { method: 'POST' },
    )
  }

  deleteCategory(spaceId: string, categoryId: string, reassignTo?: string): Promise<void> {
    const query = reassignTo ? `?reassign_to_category_id=${encodeURIComponent(reassignTo)}` : ''
    return this.apiRequest<void>(`/spaces/${spaceId}/categories/${categoryId}${query}`, {
      method: 'DELETE',
    })
  }

  // --- Transactions ---

  getTransaction(spaceId: string, transactionId: string): Promise<Transaction> {
    return this.apiRequest<Transaction>(`/spaces/${spaceId}/transactions/${transactionId}`)
  }

  listTransactions(
    spaceId: string,
    filters: TransactionFilters = {},
  ): Promise<TransactionListResponse> {
    return this.apiRequest<TransactionListResponse>(
      `/spaces/${spaceId}/transactions${filterQuery(filters)}`,
    )
  }

  getTransactionSummary(spaceId: string, filters: TransactionFilters = {}): Promise<TransactionSummary> {
    return this.apiRequest<TransactionSummary>(
      `/spaces/${spaceId}/transaction-summary${filterQuery(filters)}`,
    )
  }

  createTransaction(spaceId: string, input: TransactionInput, idempotencyKey?: string): Promise<Transaction> {
    const init = jsonRequest('POST', input)
    if (idempotencyKey) {
      init.headers = { ...(init.headers as Record<string, string>), 'Idempotency-Key': idempotencyKey }
    }
    return this.apiRequest<Transaction>(`/spaces/${spaceId}/transactions`, init)
  }

  updateTransaction(spaceId: string, transactionId: string, input: TransactionInput): Promise<Transaction> {
    return this.apiRequest<Transaction>(
      `/spaces/${spaceId}/transactions/${transactionId}`,
      jsonRequest('PUT', input),
    )
  }

  deleteTransaction(spaceId: string, transactionId: string): Promise<void> {
    return this.apiRequest<void>(`/spaces/${spaceId}/transactions/${transactionId}`, {
      method: 'DELETE',
    })
  }

  // --- Assets ---

  listAssets(spaceId: string): Promise<AssetListResponse> {
    return this.apiRequest<AssetListResponse>(`/spaces/${spaceId}/assets`)
  }

  createAsset(spaceId: string, input: AssetInput): Promise<Asset> {
    return this.apiRequest<Asset>(`/spaces/${spaceId}/assets`, jsonRequest('POST', input))
  }

  updateAsset(spaceId: string, assetId: string, input: AssetInput): Promise<Asset> {
    return this.apiRequest<Asset>(`/spaces/${spaceId}/assets/${assetId}`, jsonRequest('PUT', input))
  }

  deleteAsset(spaceId: string, assetId: string): Promise<void> {
    return this.apiRequest<void>(`/spaces/${spaceId}/assets/${assetId}`, { method: 'DELETE' })
  }

  // --- Members and invitations ---

  async listMembers(spaceId: string): Promise<Member[]> {
    const response = await this.apiRequest<{ members: Member[] }>(`/spaces/${spaceId}/members`)
    return response.members
  }

  updateMemberRole(
    spaceId: string,
    userId: string,
    role: Exclude<SpaceRole, 'owner'>,
  ): Promise<Member> {
    return this.apiRequest<Member>(
      `/spaces/${spaceId}/members/${userId}`,
      jsonRequest('PATCH', { role }),
    )
  }

  removeMember(spaceId: string, userId: string): Promise<void> {
    return this.apiRequest<void>(`/spaces/${spaceId}/members/${userId}`, { method: 'DELETE' })
  }

  leaveSpace(spaceId: string): Promise<void> {
    return this.apiRequest<void>(`/spaces/${spaceId}/members/me`, { method: 'DELETE' })
  }

  transferOwnership(spaceId: string, userId: string): Promise<OwnershipTransfer> {
    return this.apiRequest<OwnershipTransfer>(
      `/spaces/${spaceId}/ownership/transfer`,
      jsonRequest('POST', { user_id: userId }),
    )
  }

  async listSpaceInvitations(spaceId: string): Promise<Invitation[]> {
    const response = await this.apiRequest<{ invitations: Invitation[] }>(
      `/spaces/${spaceId}/invitations`,
    )
    return response.invitations
  }

  inviteMember(spaceId: string, input: InviteMemberInput): Promise<Invitation> {
    return this.apiRequest<Invitation>(
      `/spaces/${spaceId}/invitations`,
      jsonRequest('POST', input),
    )
  }

  revokeInvitation(spaceId: string, invitationId: string): Promise<void> {
    return this.apiRequest<void>(`/spaces/${spaceId}/invitations/${invitationId}`, {
      method: 'DELETE',
    })
  }

  async listInbox(): Promise<Invitation[]> {
    const response = await this.apiRequest<{ invitations: Invitation[] }>('/invitations')
    return response.invitations
  }

  acceptInvitation(invitationId: string): Promise<Member> {
    return this.apiRequest<Member>(`/invitations/${invitationId}/accept`, { method: 'POST' })
  }

  declineInvitation(invitationId: string): Promise<void> {
    return this.apiRequest<void>(`/invitations/${invitationId}/decline`, { method: 'POST' })
  }
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  return new ApiClient(options)
}

export { ApiError, parseApiError } from './errors'
export type { FieldError } from './errors'
