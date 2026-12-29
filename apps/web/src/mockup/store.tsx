import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CURRENCIES, titleCase } from './format'
import {
  MockupContext,
  type MockupContextValue,
  type ToastMessage,
  type ToastTone,
} from './mockup-context'
import { DEMO_SPACES, DEMO_USER, makeDefaultCategories } from './seed'
import { accountActivityCount } from './selectors'
import type {
  Account,
  Asset,
  AssetDraft,
  Category,
  Invitation,
  Role,
  Space,
  Transaction,
  User,
} from './types'

const AUTH_KEY = 'orrery-mock-authed'

function readAuthed(): boolean {
  try {
    return window.sessionStorage.getItem(AUTH_KEY) === '1'
  } catch {
    return false
  }
}

function writeAuthed(value: boolean) {
  try {
    if (value) window.sessionStorage.setItem(AUTH_KEY, '1')
    else window.sessionStorage.removeItem(AUTH_KEY)
  } catch {
    // Session storage is optional; the in-memory session still works.
  }
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

function withYouName(spaces: Space[], displayName: string): Space[] {
  return spaces.map((space) => ({
    ...space,
    members: space.members.map((member) =>
      member.isYou ? { ...member, name: displayName } : member,
    ),
  }))
}

function mapSpace(spaces: Space[], spaceId: string, updater: (space: Space) => Space): Space[] {
  return spaces.map((space) => (space.id === spaceId ? updater(space) : space))
}

function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@/, '').toLowerCase()
}

export function MockupProvider({ children }: { children: ReactNode }) {
  const [authed, setAuthed] = useState<boolean>(readAuthed)
  const [user, setUser] = useState<User>(DEMO_USER)
  const [spaces, setSpaces] = useState<Space[]>(DEMO_SPACES)
  const [activeSpaceId, setActiveSpaceId] = useState<string>(DEMO_SPACES[0].id)
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const toastId = useRef(0)
  const timers = useRef<number[]>([])

  useEffect(() => {
    const activeTimers = timers.current
    return () => {
      for (const timer of activeTimers) window.clearTimeout(timer)
    }
  }, [])

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const pushToast = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      toastId.current += 1
      const id = toastId.current
      setToasts((current) => [...current.slice(-2), { id, message, tone }])
      const timer = window.setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== id))
      }, 4200)
      timers.current.push(timer)
    },
    [],
  )

  const activeSpace = spaces.find((space) => space.id === activeSpaceId) ?? spaces[0]

  const applyUser = useCallback((next: User, nextSpaces: Space[], nextActive: string) => {
    setUser(next)
    setSpaces(nextSpaces)
    setActiveSpaceId(nextActive)
  }, [])

  const signIn = useCallback<MockupContextValue['signIn']>(
    (rawUsername, password) => {
      const username = normalizeUsername(rawUsername)
      if (!username) return { ok: false, error: 'Enter your username.' }
      if (!password) return { ok: false, error: 'Enter your password.' }

      const nextUser: User =
        username === user.username
          ? user
          : {
              username,
              displayName: titleCase(username),
            }
      setUser(nextUser)
      setSpaces((current) => withYouName(current, nextUser.displayName))
      setAuthed(true)
      writeAuthed(true)
      return { ok: true }
    },
    [user],
  )

  const register = useCallback<MockupContextValue['register']>(
    ({ username: rawUsername, displayName, password }) => {
      const username = normalizeUsername(rawUsername)
      if (!username) return { ok: false, error: 'Choose a username.' }
      if (!/^[a-z0-9_]{3,20}$/.test(username)) {
        return { ok: false, error: 'Use 3–20 letters, numbers, or underscores.' }
      }
      if (password.length < 8) return { ok: false, error: 'Use at least 8 characters.' }

      const nextUser: User = {
        username,
        displayName: displayName.trim() || titleCase(username),
      }
      setUser(nextUser)
      setSpaces((current) => withYouName(current, nextUser.displayName))
      setAuthed(true)
      writeAuthed(true)
      return { ok: true }
    },
    [],
  )

  const signOut = useCallback(() => {
    setAuthed(false)
    writeAuthed(false)
  }, [])

  const updateDisplayName = useCallback<MockupContextValue['updateDisplayName']>(
    (rawName) => {
      const displayName = rawName.trim()
      if (!displayName) return { ok: false, error: 'Display name cannot be empty.' }
      if (displayName.length > 40) return { ok: false, error: 'Keep it under 40 characters.' }
      setUser((current) => ({ ...current, displayName }))
      setSpaces((current) => withYouName(current, displayName))
      return { ok: true }
    },
    [],
  )

  const switchSpace = useCallback(
    (spaceId: string) => {
      if (spaces.some((space) => space.id === spaceId)) setActiveSpaceId(spaceId)
    },
    [spaces],
  )

  const updateSpace = useCallback<MockupContextValue['updateSpace']>(
    (spaceId, draft) => {
      const space = spaces.find((item) => item.id === spaceId)
      if (!space) return { ok: false, error: 'That space no longer exists.' }
      const name = draft.name.trim()
      if (!name) return { ok: false, error: 'Give the space a name.' }
      if (name.length > 40) return { ok: false, error: 'Keep the name under 40 characters.' }
      if (spaces.some((item) => item.id !== spaceId && item.name.toLowerCase() === name.toLowerCase())) {
        return { ok: false, error: 'You already have a space with that name.' }
      }
      if (!CURRENCIES.some((currency) => currency.code === draft.currency)) {
        return { ok: false, error: 'Choose a supported base currency.' }
      }
      if (
        draft.currency !== space.currency &&
        (space.accounts.length > 0 || space.assets.length > 0)
      ) {
        return {
          ok: false,
          error: 'Base currency is locked once an account or asset exists in the space.',
        }
      }
      if (!draft.timezone) return { ok: false, error: 'Choose a timezone.' }

      setSpaces((current) =>
        mapSpace(current, spaceId, (item) => ({
          ...item,
          name,
          currency: draft.currency,
          timezone: draft.timezone,
        })),
      )
      return { ok: true }
    },
    [spaces],
  )

  const createSpace = useCallback<MockupContextValue['createSpace']>(
    (draft) => {
      const name = draft.name.trim()
      if (!name) return { ok: false, error: 'Give the new space a name.' }
      if (name.length > 40) return { ok: false, error: 'Keep the name under 40 characters.' }
      if (spaces.some((space) => space.name.toLowerCase() === name.toLowerCase())) {
        return { ok: false, error: 'You already have a space with that name.' }
      }
      if (!CURRENCIES.some((currency) => currency.code === draft.currency)) {
        return { ok: false, error: 'Choose a supported base currency.' }
      }
      if (!draft.timezone) return { ok: false, error: 'Choose a timezone.' }

      const base = `space-${slugify(name) || 'new'}`
      let id = base
      let suffix = 2
      while (spaces.some((space) => space.id === id)) {
        id = `${base}-${suffix}`
        suffix += 1
      }

      const space: Space = {
        id,
        name,
        currency: draft.currency,
        timezone: draft.timezone,
        accounts: [],
        categories: makeDefaultCategories(id),
        transactions: [],
        assets: [],
        members: [
          {
            id: `m-${user.username}`,
            name: user.displayName,
            username: user.username,
            role: 'owner',
            isYou: true,
            tone: 'ink',
          },
        ],
        invitations: [],
      }

      setSpaces((current) => [...current, space])
      setActiveSpaceId(id)
      return { ok: true, space }
    },
    [spaces, user.displayName, user.username],
  )

  const deleteSpace = useCallback(
    (spaceId: string) => {
      if (spaces.length <= 1) return
      const remaining = spaces.filter((space) => space.id !== spaceId)
      setSpaces(remaining)
      if (spaceId === activeSpaceId) setActiveSpaceId(remaining[0].id)
    },
    [activeSpaceId, spaces],
  )

  const inviteMember = useCallback<MockupContextValue['inviteMember']>(
    (spaceId, input) => {
      const username = normalizeUsername(input.username)
      if (!username) return { ok: false, error: 'Enter the username of someone who already uses Orrery.' }
      const space = spaces.find((item) => item.id === spaceId)
      if (!space) return { ok: false, error: 'That space no longer exists.' }
      if (space.members.some((member) => member.username === username)) {
        return { ok: false, error: `@${username} is already a member of ${space.name}.` }
      }
      if (space.invitations.some((invite) => invite.username === username)) {
        return { ok: false, error: `@${username} already has a pending invitation.` }
      }
      const invitation: Invitation = {
        id: newId('inv'),
        username,
        role: input.role,
        invitedLabel: 'Invited just now',
        expiresLabel: 'Expires in 7 days',
      }
      setSpaces((current) =>
        mapSpace(current, spaceId, (item) => ({
          ...item,
          invitations: [...item.invitations, invitation],
        })),
      )
      return { ok: true }
    },
    [spaces],
  )

  const revokeInvitation = useCallback((spaceId: string, invitationId: string) => {
    setSpaces((current) =>
      mapSpace(current, spaceId, (space) => ({
        ...space,
        invitations: space.invitations.filter((invite) => invite.id !== invitationId),
      })),
    )
  }, [])

  const setMemberRole = useCallback(
    (spaceId: string, memberId: string, role: Exclude<Role, 'owner'>) => {
      setSpaces((current) =>
        mapSpace(current, spaceId, (space) => ({
          ...space,
          members: space.members.map((member) =>
            member.id === memberId && member.role !== 'owner' ? { ...member, role } : member,
          ),
        })),
      )
    },
    [],
  )

  const removeMember = useCallback((spaceId: string, memberId: string) => {
    setSpaces((current) =>
      mapSpace(current, spaceId, (space) => ({
        ...space,
        members: space.members.filter((member) => member.id !== memberId || member.isYou),
      })),
    )
  }, [])

  const addAccount = useCallback<MockupContextValue['addAccount']>(
    (spaceId, draft) => {
      const name = draft.name.trim()
      if (!name) return { ok: false, error: 'Give the account a name.' }
      if (name.length > 40) return { ok: false, error: 'Keep the name under 40 characters.' }
      const space = spaces.find((item) => item.id === spaceId)
      if (!space) return { ok: false, error: 'That space no longer exists.' }
      if (space.accounts.some((account) => account.name.toLowerCase() === name.toLowerCase())) {
        return { ok: false, error: 'An account with that name already exists in this space.' }
      }
      const account: Account = {
        id: newId('acc'),
        name,
        type: draft.type,
        opening: draft.opening,
        archived: false,
      }
      setSpaces((current) =>
        mapSpace(current, spaceId, (item) => ({ ...item, accounts: [...item.accounts, account] })),
      )
      return { ok: true }
    },
    [spaces],
  )

  const updateAccount = useCallback<MockupContextValue['updateAccount']>(
    (spaceId, accountId, draft) => {
      const name = draft.name.trim()
      if (!name) return { ok: false, error: 'Give the account a name.' }
      if (name.length > 40) return { ok: false, error: 'Keep the name under 40 characters.' }
      const space = spaces.find((item) => item.id === spaceId)
      if (!space) return { ok: false, error: 'That space no longer exists.' }
      if (
        space.accounts.some(
          (account) => account.id !== accountId && account.name.toLowerCase() === name.toLowerCase(),
        )
      ) {
        return { ok: false, error: 'An account with that name already exists in this space.' }
      }
      setSpaces((current) =>
        mapSpace(current, spaceId, (item) => ({
          ...item,
          accounts: item.accounts.map((account) =>
            account.id === accountId
              ? { ...account, name, type: draft.type, opening: draft.opening }
              : account,
          ),
        })),
      )
      return { ok: true }
    },
    [spaces],
  )

  const setAccountArchived = useCallback((spaceId: string, accountId: string, archived: boolean) => {
    setSpaces((current) =>
      mapSpace(current, spaceId, (space) => ({
        ...space,
        accounts: space.accounts.map((account) =>
          account.id === accountId ? { ...account, archived } : account,
        ),
      })),
    )
  }, [])

  const deleteAccount = useCallback<MockupContextValue['deleteAccount']>(
    (spaceId, accountId) => {
      const space = spaces.find((item) => item.id === spaceId)
      if (!space) return { ok: false, error: 'That space no longer exists.' }
      if (accountActivityCount(space, accountId) > 0) {
        return { ok: false, error: 'This account has activity. Archive it instead of deleting it.' }
      }
      setSpaces((current) =>
        mapSpace(current, spaceId, (item) => ({
          ...item,
          accounts: item.accounts.filter((account) => account.id !== accountId),
        })),
      )
      return { ok: true }
    },
    [spaces],
  )

  const addCategory = useCallback<MockupContextValue['addCategory']>(
    (spaceId, draft) => {
      const name = draft.name.trim()
      if (!name) return { ok: false, error: 'Give the category a name.' }
      if (name.length > 30) return { ok: false, error: 'Keep the name under 30 characters.' }
      const space = spaces.find((item) => item.id === spaceId)
      if (!space) return { ok: false, error: 'That space no longer exists.' }
      if (
        space.categories.some(
          (category) =>
            category.kind === draft.kind && category.name.toLowerCase() === name.toLowerCase(),
        )
      ) {
        return { ok: false, error: `A${draft.kind === 'income' ? 'n income' : 'n expense'} category with that name already exists.` }
      }
      const category: Category = {
        id: newId('cat'),
        name,
        kind: draft.kind,
        icon: draft.icon,
        isDefault: false,
        archived: false,
      }
      setSpaces((current) =>
        mapSpace(current, spaceId, (item) => ({
          ...item,
          categories: [...item.categories, category],
        })),
      )
      return { ok: true }
    },
    [spaces],
  )

  const updateCategory = useCallback<MockupContextValue['updateCategory']>(
    (spaceId, categoryId, draft) => {
      const name = draft.name.trim()
      if (!name) return { ok: false, error: 'Give the category a name.' }
      if (name.length > 30) return { ok: false, error: 'Keep the name under 30 characters.' }
      const space = spaces.find((item) => item.id === spaceId)
      if (!space) return { ok: false, error: 'That space no longer exists.' }
      if (
        space.categories.some(
          (category) =>
            category.id !== categoryId &&
            category.kind === draft.kind &&
            category.name.toLowerCase() === name.toLowerCase(),
        )
      ) {
        return { ok: false, error: 'Another category of the same kind already uses that name.' }
      }
      setSpaces((current) =>
        mapSpace(current, spaceId, (item) => ({
          ...item,
          categories: item.categories.map((category) =>
            category.id === categoryId
              ? { ...category, name, icon: draft.icon }
              : category,
          ),
        })),
      )
      return { ok: true }
    },
    [spaces],
  )

  const setCategoryArchived = useCallback(
    (spaceId: string, categoryId: string, archived: boolean) => {
      setSpaces((current) =>
        mapSpace(current, spaceId, (space) => ({
          ...space,
          categories: space.categories.map((category) =>
            category.id === categoryId ? { ...category, archived } : category,
          ),
        })),
      )
    },
    [],
  )

  const deleteCategory = useCallback<MockupContextValue['deleteCategory']>(
    (spaceId, categoryId) => {
      const space = spaces.find((item) => item.id === spaceId)
      const category = space?.categories.find((item) => item.id === categoryId)
      if (!space || !category) return { ok: false, error: 'That category no longer exists.' }
      if (category.isDefault) {
        return { ok: false, error: 'Default categories can be archived, but not deleted.' }
      }
      if (space.transactions.some((tx) => tx.categoryId === categoryId)) {
        return { ok: false, error: 'This category is in use. Reassign those transactions first.' }
      }
      setSpaces((current) =>
        mapSpace(current, spaceId, (item) => ({
          ...item,
          categories: item.categories.filter((entry) => entry.id !== categoryId),
        })),
      )
      return { ok: true }
    },
    [spaces],
  )

  const deleteCategoryWithReassign = useCallback<MockupContextValue['deleteCategoryWithReassign']>(
    (spaceId, categoryId, replacementId) => {
      const space = spaces.find((item) => item.id === spaceId)
      const category = space?.categories.find((item) => item.id === categoryId)
      const replacement = space?.categories.find((item) => item.id === replacementId)
      if (!space || !category) return { ok: false, error: 'That category no longer exists.' }
      if (category.isDefault) {
        return { ok: false, error: 'Default categories can be archived, but not deleted.' }
      }
      if (!replacement || replacement.archived || replacement.kind !== category.kind) {
        return { ok: false, error: 'Choose an active category of the same kind.' }
      }
      if (replacement.id === category.id) {
        return { ok: false, error: 'Choose a different category to move transactions into.' }
      }
      setSpaces((current) =>
        mapSpace(current, spaceId, (item) => ({
          ...item,
          categories: item.categories.filter((entry) => entry.id !== categoryId),
          transactions: item.transactions.map((tx) =>
            tx.categoryId === categoryId ? { ...tx, categoryId: replacementId } : tx,
          ),
        })),
      )
      return { ok: true }
    },
    [spaces],
  )

  const saveTransaction = useCallback<MockupContextValue['saveTransaction']>(
    (spaceId, draft, existingId) => {
      const space = spaces.find((item) => item.id === spaceId)
      if (!space) return { ok: false, error: 'That space no longer exists.' }
      if (!Number.isInteger(draft.amount) || draft.amount <= 0) {
        return { ok: false, error: 'Enter an amount greater than zero.' }
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) {
        return { ok: false, error: 'Choose a valid date.' }
      }
      const account = space.accounts.find((item) => item.id === draft.accountId)
      if (!account) return { ok: false, error: 'Choose an account.' }
      if (account.archived) return { ok: false, error: 'Archived accounts cannot receive new entries.' }

      if (draft.type === 'transfer') {
        const target = space.accounts.find((item) => item.id === draft.toAccountId)
        if (!target) return { ok: false, error: 'Choose where the money is going.' }
        if (target.archived) return { ok: false, error: 'Archived accounts cannot receive new entries.' }
        if (target.id === account.id) {
          return { ok: false, error: 'Choose two different accounts for a transfer.' }
        }
      } else {
        const category = space.categories.find((item) => item.id === draft.categoryId)
        if (!category) return { ok: false, error: 'Choose a category.' }
        if (category.kind !== draft.type) {
          return { ok: false, error: 'That category does not match this entry type.' }
        }
        const isExistingHistorical =
          existingId !== undefined &&
          space.transactions.some(
            (tx) => tx.id === existingId && tx.categoryId === category.id,
          )
        if (category.archived && !isExistingHistorical) {
          return { ok: false, error: 'That category is archived. Choose an active one.' }
        }
      }

      setSpaces((current) =>
        mapSpace(current, spaceId, (item) => {
          if (existingId) {
            return {
              ...item,
              transactions: item.transactions.map((tx) =>
                tx.id === existingId
                  ? {
                      ...tx,
                      type: draft.type,
                      amount: draft.amount,
                      date: draft.date,
                      accountId: draft.accountId,
                      toAccountId: draft.type === 'transfer' ? draft.toAccountId : undefined,
                      categoryId: draft.type === 'transfer' ? undefined : draft.categoryId,
                      note: draft.note.trim(),
                    }
                  : tx,
              ),
            }
          }
          const maxSeq = item.transactions.reduce((max, tx) => Math.max(max, tx.seq), 0)
          const transaction: Transaction = {
            id: newId('tx'),
            type: draft.type,
            amount: draft.amount,
            date: draft.date,
            accountId: draft.accountId,
            toAccountId: draft.type === 'transfer' ? draft.toAccountId : undefined,
            categoryId: draft.type === 'transfer' ? undefined : draft.categoryId,
            note: draft.note.trim(),
            seq: maxSeq + 1,
          }
          return { ...item, transactions: [...item.transactions, transaction] }
        }),
      )
      return { ok: true }
    },
    [spaces],
  )

  const deleteTransaction = useCallback((spaceId: string, transactionId: string) => {
    setSpaces((current) =>
      mapSpace(current, spaceId, (space) => ({
        ...space,
        transactions: space.transactions.filter((tx) => tx.id !== transactionId),
      })),
    )
  }, [])

  const saveAsset = useCallback<MockupContextValue['saveAsset']>(
    (spaceId, draft, existingId) => {
      const space = spaces.find((item) => item.id === spaceId)
      if (!space) return { ok: false, error: 'That space no longer exists.' }
      const name = draft.name.trim()
      if (!name) return { ok: false, error: 'Give the purchase a name.' }
      if (name.length > 60) return { ok: false, error: 'Keep the name under 60 characters.' }
      if (!Number.isInteger(draft.price) || draft.price <= 0) {
        return { ok: false, error: 'Enter the total purchase price.' }
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) {
        return { ok: false, error: 'Choose a valid purchase date.' }
      }
      if (draft.accountId) {
        const account = space.accounts.find((item) => item.id === draft.accountId)
        if (!account) return { ok: false, error: 'Choose an account from this space.' }
        const wasExistingAccount =
          existingId !== undefined &&
          space.assets.some(
            (asset) => asset.id === existingId && asset.accountId === draft.accountId,
          )
        if (account.archived && !wasExistingAccount) {
          return { ok: false, error: 'Archived accounts cannot pay for a new purchase.' }
        }
      }

      const cleanDraft: AssetDraft = {
        name,
        assetClass: draft.assetClass,
        price: draft.price,
        date: draft.date,
        quantity: draft.quantity?.trim() || undefined,
        unit: draft.unit?.trim() || undefined,
        accountId: draft.accountId || undefined,
        note: draft.note.trim(),
      }

      setSpaces((current) =>
        mapSpace(current, spaceId, (item) => {
          if (existingId) {
            return {
              ...item,
              assets: item.assets.map((asset) =>
                asset.id === existingId ? { ...asset, ...cleanDraft } : asset,
              ),
            }
          }
          const asset: Asset = { id: newId('asset'), ...cleanDraft }
          return { ...item, assets: [...item.assets, asset] }
        }),
      )
      return { ok: true }
    },
    [spaces],
  )

  const deleteAsset = useCallback((spaceId: string, assetId: string) => {
    setSpaces((current) =>
      mapSpace(current, spaceId, (space) => ({
        ...space,
        assets: space.assets.filter((asset) => asset.id !== assetId),
      })),
    )
  }, [])

  const resetDemo = useCallback(() => {
    applyUser(DEMO_USER, DEMO_SPACES, DEMO_SPACES[0].id)
    pushToast('Demo data restored to its original state.', 'info')
  }, [applyUser, pushToast])

  const value = useMemo<MockupContextValue>(
    () => ({
      authed,
      user,
      spaces,
      activeSpace,
      toasts,
      signIn,
      register,
      signOut,
      updateDisplayName,
      switchSpace,
      updateSpace,
      createSpace,
      deleteSpace,
      inviteMember,
      revokeInvitation,
      setMemberRole,
      removeMember,
      addAccount,
      updateAccount,
      setAccountArchived,
      deleteAccount,
      addCategory,
      updateCategory,
      setCategoryArchived,
      deleteCategory,
      deleteCategoryWithReassign,
      saveTransaction,
      deleteTransaction,
      saveAsset,
      deleteAsset,
      resetDemo,
      pushToast,
      dismissToast,
    }),
    [
      authed,
      user,
      spaces,
      activeSpace,
      toasts,
      signIn,
      register,
      signOut,
      updateDisplayName,
      switchSpace,
      updateSpace,
      createSpace,
      deleteSpace,
      inviteMember,
      revokeInvitation,
      setMemberRole,
      removeMember,
      addAccount,
      updateAccount,
      setAccountArchived,
      deleteAccount,
      addCategory,
      updateCategory,
      setCategoryArchived,
      deleteCategory,
      deleteCategoryWithReassign,
      saveTransaction,
      deleteTransaction,
      saveAsset,
      deleteAsset,
      resetDemo,
      pushToast,
      dismissToast,
    ],
  )

  return <MockupContext.Provider value={value}>{children}</MockupContext.Provider>
}
