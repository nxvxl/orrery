import { createContext } from 'react'
import type {
  AccountDraft,
  AssetDraft,
  CategoryDraft,
  Role,
  Space,
  SpaceDraft,
  TransactionDraft,
  User,
} from './types'

export type ToastTone = 'success' | 'info'

export type ToastMessage = {
  id: number
  message: string
  tone: ToastTone
}

export type ActionResult = { ok: true } | { ok: false; error: string }

export type CreateSpaceResult = { ok: true; space: Space } | { ok: false; error: string }

export type MockupContextValue = {
  authed: boolean
  user: User
  spaces: Space[]
  activeSpace: Space
  toasts: ToastMessage[]
  signIn: (username: string, password: string) => ActionResult
  register: (input: { username: string; displayName: string; password: string }) => ActionResult
  signOut: () => void
  updateDisplayName: (displayName: string) => ActionResult
  switchSpace: (spaceId: string) => void
  updateSpace: (spaceId: string, draft: SpaceDraft) => ActionResult
  createSpace: (draft: SpaceDraft) => CreateSpaceResult
  deleteSpace: (spaceId: string) => void
  inviteMember: (
    spaceId: string,
    input: { username: string; role: Exclude<Role, 'owner'> },
  ) => ActionResult
  revokeInvitation: (spaceId: string, invitationId: string) => void
  setMemberRole: (spaceId: string, memberId: string, role: Exclude<Role, 'owner'>) => void
  removeMember: (spaceId: string, memberId: string) => void
  addAccount: (spaceId: string, draft: AccountDraft) => ActionResult
  updateAccount: (spaceId: string, accountId: string, draft: AccountDraft) => ActionResult
  setAccountArchived: (spaceId: string, accountId: string, archived: boolean) => void
  deleteAccount: (spaceId: string, accountId: string) => ActionResult
  addCategory: (spaceId: string, draft: CategoryDraft) => ActionResult
  updateCategory: (spaceId: string, categoryId: string, draft: CategoryDraft) => ActionResult
  setCategoryArchived: (spaceId: string, categoryId: string, archived: boolean) => void
  deleteCategory: (spaceId: string, categoryId: string) => ActionResult
  deleteCategoryWithReassign: (
    spaceId: string,
    categoryId: string,
    replacementId: string,
  ) => ActionResult
  saveTransaction: (
    spaceId: string,
    draft: TransactionDraft,
    existingId?: string,
  ) => ActionResult
  deleteTransaction: (spaceId: string, transactionId: string) => void
  saveAsset: (spaceId: string, draft: AssetDraft, existingId?: string) => ActionResult
  deleteAsset: (spaceId: string, assetId: string) => void
  resetDemo: () => void
  pushToast: (message: string, tone?: ToastTone) => void
  dismissToast: (id: number) => void
}

export const MockupContext = createContext<MockupContextValue | null>(null)
