import { createApiClient } from '@orrery/api-client'
import type {
  AccountInput,
  AssetInput,
  ChangePasswordInput,
  CreateSpaceInput,
  InviteMemberInput,
  LoginInput,
  RegisterInput,
  SpaceRole,
  TransactionFilters,
  TransactionInput,
  UpdateCategoryInput,
  UpdateSpaceInput,
} from '@orrery/api-client'

const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim()

export const API_BASE_URL = (configuredBaseUrl || '/api/v1').replace(/\/+$/, '')

const client = createApiClient({ baseUrl: API_BASE_URL, clientType: 'web' })

export type {
  Account,
  AccountInput,
  AccountListResponse,
  AccountType,
  Asset,
  AssetAllocation,
  AssetClass,
  AssetInput,
  AssetListResponse,
  AssetSummary,
  Category,
  CategoryInput,
  CategoryKind,
  ChangePasswordInput,
  CreateSpaceInput,
  FieldError,
  HealthResponse,
  Invitation,
  LoginInput,
  Member,
  MonthSummary,
  NetWorthSummary,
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
  TransactionType,
  UpdateCategoryInput,
  UpdateSpaceInput,
  User,
} from '@orrery/api-client'

export { ApiError } from '@orrery/api-client'

export function getAccessToken(): string | null {
  return client.getAccessToken()
}

export function setAccessToken(token: string | null): void {
  client.setAccessToken(token)
}

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  client.setSessionExpiredHandler(handler)
}

export function apiRequest<T>(
  path: string,
  init?: RequestInit,
  fetcher: typeof fetch = fetch,
): Promise<T> {
  return client.apiRequest<T>(path, init, fetcher)
}

// --- Health ---

export function getHealth(fetcher: typeof fetch = fetch) {
  return client.getHealth(fetcher)
}

// --- Auth ---

export function register(input: RegisterInput) {
  return client.register(input)
}

export function login(input: LoginInput) {
  return client.login(input)
}

/** Bootstrap or manually refresh the web session using the HttpOnly cookie. */
export function refreshSession() {
  return client.refreshSession()
}

export function logout(): Promise<void> {
  return client.logout()
}

export function getMe() {
  return client.getMe()
}

export function updateMe(input: { display_name: string }) {
  return client.updateMe(input)
}

export function changePassword(input: ChangePasswordInput): Promise<void> {
  return client.changePassword(input)
}

// --- Spaces ---

export function listSpaces() {
  return client.listSpaces()
}

export function createSpace(input: CreateSpaceInput) {
  return client.createSpace(input)
}

export function getSpace(spaceId: string) {
  return client.getSpace(spaceId)
}

export function updateSpace(spaceId: string, input: UpdateSpaceInput) {
  return client.updateSpace(spaceId, input)
}

export function deleteSpace(spaceId: string): Promise<void> {
  return client.deleteSpace(spaceId)
}

// --- Overview ---

export function getOverview(spaceId: string, month?: string) {
  return client.getOverview(spaceId, month)
}

// --- Accounts ---

export function listAccounts(spaceId: string, includeArchived = true) {
  return client.listAccounts(spaceId, includeArchived)
}

export function getAccount(spaceId: string, accountId: string) {
  return client.getAccount(spaceId, accountId)
}

export function createAccount(spaceId: string, input: AccountInput) {
  return client.createAccount(spaceId, input)
}

export function updateAccount(spaceId: string, accountId: string, input: Partial<AccountInput>) {
  return client.updateAccount(spaceId, accountId, input)
}

export function setAccountArchived(spaceId: string, accountId: string, archived: boolean) {
  return client.setAccountArchived(spaceId, accountId, archived)
}

export function deleteAccount(spaceId: string, accountId: string): Promise<void> {
  return client.deleteAccount(spaceId, accountId)
}

// --- Categories ---

export function listCategories(spaceId: string, includeArchived = false) {
  return client.listCategories(spaceId, includeArchived)
}

export function createCategory(spaceId: string, input: { name: string; kind: 'income' | 'expense' }) {
  return client.createCategory(spaceId, input)
}

export function updateCategory(spaceId: string, categoryId: string, input: UpdateCategoryInput) {
  return client.updateCategory(spaceId, categoryId, input)
}

export function setCategoryArchived(spaceId: string, categoryId: string, archived: boolean) {
  return client.setCategoryArchived(spaceId, categoryId, archived)
}

export function deleteCategory(spaceId: string, categoryId: string, reassignTo?: string): Promise<void> {
  return client.deleteCategory(spaceId, categoryId, reassignTo)
}

// --- Transactions ---

export function getTransaction(spaceId: string, transactionId: string) {
  return client.getTransaction(spaceId, transactionId)
}

export function listTransactions(spaceId: string, filters: TransactionFilters = {}) {
  return client.listTransactions(spaceId, filters)
}

export function getTransactionSummary(spaceId: string, filters: TransactionFilters = {}) {
  return client.getTransactionSummary(spaceId, filters)
}

export function createTransaction(spaceId: string, input: TransactionInput, idempotencyKey?: string) {
  return client.createTransaction(spaceId, input, idempotencyKey)
}

export function updateTransaction(spaceId: string, transactionId: string, input: TransactionInput) {
  return client.updateTransaction(spaceId, transactionId, input)
}

export function deleteTransaction(spaceId: string, transactionId: string): Promise<void> {
  return client.deleteTransaction(spaceId, transactionId)
}

// --- Assets ---

export function listAssets(spaceId: string) {
  return client.listAssets(spaceId)
}

export function createAsset(spaceId: string, input: AssetInput) {
  return client.createAsset(spaceId, input)
}

export function updateAsset(spaceId: string, assetId: string, input: AssetInput) {
  return client.updateAsset(spaceId, assetId, input)
}

export function deleteAsset(spaceId: string, assetId: string): Promise<void> {
  return client.deleteAsset(spaceId, assetId)
}

// --- Members and invitations ---

export function listMembers(spaceId: string) {
  return client.listMembers(spaceId)
}

export function updateMemberRole(spaceId: string, userId: string, role: Exclude<SpaceRole, 'owner'>) {
  return client.updateMemberRole(spaceId, userId, role)
}

export function removeMember(spaceId: string, userId: string): Promise<void> {
  return client.removeMember(spaceId, userId)
}

export function leaveSpace(spaceId: string): Promise<void> {
  return client.leaveSpace(spaceId)
}

export function transferOwnership(spaceId: string, userId: string) {
  return client.transferOwnership(spaceId, userId)
}

export function listSpaceInvitations(spaceId: string) {
  return client.listSpaceInvitations(spaceId)
}

export function inviteMember(spaceId: string, input: InviteMemberInput) {
  return client.inviteMember(spaceId, input)
}

export function revokeInvitation(spaceId: string, invitationId: string): Promise<void> {
  return client.revokeInvitation(spaceId, invitationId)
}

export function listInbox() {
  return client.listInbox()
}

export function acceptInvitation(invitationId: string) {
  return client.acceptInvitation(invitationId)
}

export function declineInvitation(invitationId: string): Promise<void> {
  return client.declineInvitation(invitationId)
}
