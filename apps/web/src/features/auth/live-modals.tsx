import {
  Archive,
  ArchiveRestore,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Info,
  Plus,
  Trash2,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import {
  ApiError,
  createAccount,
  createAsset,
  createCategory,
  createSpace,
  createTransaction,
  deleteAccount,
  deleteAsset,
  deleteCategory,
  deleteTransaction,
  setAccountArchived,
  setCategoryArchived,
  updateAccount,
  updateAsset,
  updateCategory,
  updateTransaction,
  type Account,
  type Asset,
  type AssetClass,
  type Category,
  type CategoryKind,
  type Space,
  type Transaction,
  type TransactionType,
} from '@/lib/api'
import {
  ACCOUNT_TYPES,
  ACCOUNT_TYPE_LABEL,
  ASSET_CLASSES,
  ASSET_CLASS_MAP,
} from '@/mockup/catalog'
import {
  currencySymbol,
  formatAmountInput,
  formatDate,
  formatMoney,
  parseAmount,
  pluralize,
} from '@/mockup/format'
import { AccountGlyph, AssetGlyph, CategoryGlyph } from '@/mockup/components/glyphs'
import {
  Button,
  ConfirmDialog,
  FieldError,
  Modal,
  SegmentedControl,
  Select,
} from '@/mockup/components/ui'
import type { AccountType as UiAccountType } from '@/mockup/types'
import { cn } from '@/lib/cn'
import { useLiveWorkspace } from './live-workspace-context'
import {
  CURRENCY_FALLBACK,
  TIMEZONE_FALLBACK,
  accountNameOf,
  apiAccountType,
  apiErrorToFields,
  categoryIcon,
  currencyLabel,
  currencyOf,
  defaultTimezone,
  supportedValues,
  timezoneLabel,
  todayLocalISO,
  transactionMeta,
  transactionTitle,
  uiAccountType,
  useLiveAccounts,
  useLiveAllTransactions,
  useLiveCategories,
} from './live-data'

function errorBanner(message: string) {
  return (
    <div
      role="alert"
      className="rounded-[0.375rem] border border-danger-600/25 bg-danger-50 px-3.5 py-2.5 text-xs font-semibold leading-5 text-danger-700"
    >
      {message}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Transaction modal
// ---------------------------------------------------------------------------

type TxErrors = {
  amount?: string
  date?: string
  category?: string
  source?: string
  target?: string
  note?: string
  form?: string
}

export function LiveTransactionModal({
  initialType,
  transaction: providedTransaction,
  transactionId,
  onClose,
}: {
  initialType?: TransactionType
  transaction?: Transaction
  transactionId?: string
  onClose: () => void
}) {
  const { activeSpace } = useLiveWorkspace()
  if (!activeSpace) return null
  return (
    <LiveTransactionModalInner
      key={`${activeSpace.id}-${providedTransaction?.id ?? transactionId ?? initialType ?? 'new'}`}
      space={activeSpace}
      initialType={initialType}
      providedTransaction={providedTransaction}
      transactionId={transactionId}
      onClose={onClose}
    />
  )
}

function LiveTransactionModalInner({
  space,
  initialType,
  providedTransaction,
  transactionId,
  onClose,
}: {
  space: Space
  initialType?: TransactionType
  providedTransaction?: Transaction
  transactionId?: string
  onClose: () => void
}) {
  const accountsQuery = useLiveAccounts(space.id)
  const categoriesQuery = useLiveCategories(space.id)
  const allTransactionsQuery = useLiveAllTransactions(space.id)

  const loading =
    accountsQuery.isPending ||
    categoriesQuery.isPending ||
    Boolean(transactionId && !providedTransaction && allTransactionsQuery.isPending)

  if (loading) {
    return (
      <Modal title={providedTransaction || transactionId ? 'Edit transaction' : 'Record a transaction'} onClose={onClose}>
        <p className="py-4 text-sm text-ink-soft">Loading transaction…</p>
      </Modal>
    )
  }

  const transaction =
    providedTransaction ??
    (transactionId ? allTransactionsQuery.data?.find((item) => item.id === transactionId) : undefined)

  if (transactionId && !transaction) {
    return (
      <Modal
        title="Transaction not found"
        description="It may have been deleted from another session."
        onClose={onClose}
        footer={<Button variant="secondary" onClick={onClose}>Close</Button>}
      >
        <p className="text-[0.8125rem] leading-5 text-ink-soft">
          Refresh the ledger to see the latest entries.
        </p>
      </Modal>
    )
  }

  return (
    <TransactionForm
      key={transaction?.id ?? 'new'}
      space={space}
      accounts={accountsQuery.data?.accounts ?? []}
      categories={categoriesQuery.data ?? []}
      transaction={transaction}
      initialType={initialType}
      onClose={onClose}
    />
  )
}

function TransactionForm({
  space,
  accounts,
  categories,
  transaction,
  initialType,
  onClose,
}: {
  space: Space
  accounts: Account[]
  categories: Category[]
  transaction?: Transaction
  initialType?: TransactionType
  onClose: () => void
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const currency = currencyOf(space)
  const symbol = currencySymbol(currency)
  const isEditing = Boolean(transaction)

  const activeAccounts = useMemo(
    () => accounts.filter((account) => !account.archived_at),
    [accounts],
  )

  const initialKind: 'income' | 'expense' =
    (transaction?.type ?? initialType) === 'income' ? 'income' : 'expense'
  const activeCategoriesFor = (kind: 'income' | 'expense') =>
    categories.filter((category) => category.kind === kind && !category.archived_at)

  const [type, setType] = useState<TransactionType>(transaction?.type ?? initialType ?? 'expense')
  const [amount, setAmount] = useState(
    transaction ? formatAmountInput(transaction.amount_minor, currency) : '',
  )
  const [categoryId, setCategoryId] = useState(() => {
    if (transaction?.category_id) return transaction.category_id
    if (transaction?.type === 'transfer') return ''
    return activeCategoriesFor(initialKind)[0]?.id ?? ''
  })
  const [accountId, setAccountId] = useState(() => {
    if (transaction) {
      return (transaction.type === 'income'
        ? transaction.target_account_id
        : transaction.source_account_id) ?? ''
    }
    return activeAccounts[0]?.id ?? ''
  })
  const [toAccountId, setToAccountId] = useState(() => {
    if (transaction?.target_account_id) return transaction.target_account_id
    return activeAccounts[1]?.id ?? ''
  })
  const [date, setDate] = useState(transaction?.date ?? todayLocalISO())
  const [note, setNote] = useState(transaction?.note ?? '')
  const [errors, setErrors] = useState<TxErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const isIncome = type === 'income'
  const isTransfer = type === 'transfer'

  const categoryOptions = useMemo(() => {
    if (isTransfer) return []
    const kind = isIncome ? 'income' : 'expense'
    const active = categories
      .filter((category) => category.kind === kind && !category.archived_at)
      .sort((a, b) => {
        if (a.is_default !== b.is_default) return a.is_default ? -1 : 1
        return a.name.localeCompare(b.name)
      })
    const current = categories.find((category) => category.id === categoryId)
    if (current && !active.some((item) => item.id === current.id)) return [current, ...active]
    return active
  }, [categories, categoryId, isIncome, isTransfer])

  const accountOptions = useMemo(() => {
    const referenced = new Set<string>([accountId, toAccountId])
    if (transaction?.source_account_id) referenced.add(transaction.source_account_id)
    if (transaction?.target_account_id) referenced.add(transaction.target_account_id)
    return accounts
      .filter((account) => !account.archived_at || referenced.has(account.id))
      .sort((a, b) => Number(Boolean(a.archived_at)) - Number(Boolean(b.archived_at)))
  }, [accountId, accounts, toAccountId, transaction])

  function handleTypeChange(next: TransactionType) {
    setType(next)
    setErrors({})
    if (next === 'transfer') {
      const available = accounts.filter((account) => !account.archived_at)
      let source = accountId
      if (!available.some((account) => account.id === source)) {
        source = available[0]?.id ?? ''
        setAccountId(source)
      }
      if (!available.some((account) => account.id === toAccountId) || toAccountId === source) {
        setToAccountId(available.find((account) => account.id !== source)?.id ?? '')
      }
      return
    }
    const current = categories.find((category) => category.id === categoryId)
    if (!current || current.kind !== next || current.archived_at) {
      setCategoryId(activeCategoriesFor(next)[0]?.id ?? '')
    }
    if (!activeAccounts.some((account) => account.id === accountId)) {
      setAccountId(activeAccounts[0]?.id ?? '')
    }
  }

  if (!isEditing && activeAccounts.length === 0) {
    return (
      <Modal
        title="Add an account first"
        description="Transactions need somewhere for the money to come from or go into."
        onClose={onClose}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Not now
            </Button>
            <Button
              onClick={() => {
                onClose()
                navigate('/accounts')
              }}
            >
              Go to accounts
            </Button>
          </>
        }
      >
        <div className="rounded-[0.375rem] border border-line bg-surface-soft p-3.5 text-[0.8125rem] leading-5 text-ink-soft">
          {space.name} has no active accounts yet. Add one first, then record an entry.
        </div>
      </Modal>
    )
  }

  if (isTransfer && activeAccounts.length < 2) {
    return (
      <Modal
        title="Transfers need two accounts"
        description="Add another active account in this space to move money between them."
        onClose={onClose}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Not now
            </Button>
            <Button
              onClick={() => {
                onClose()
                navigate('/accounts')
              }}
            >
              Go to accounts
            </Button>
          </>
        }
      >
        <div className="rounded-[0.375rem] border border-line bg-surface-soft p-3.5 text-[0.8125rem] leading-5 text-ink-soft">
          You have one active account in {space.name}. Add a second one to record transfers.
        </div>
      </Modal>
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrors({})
    const nextErrors: TxErrors = {}
    const parsed = parseAmount(amount, currency)
    if (!parsed.ok) nextErrors.amount = parsed.error
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) nextErrors.date = 'Choose a date.'
    if (!accountId) {
      nextErrors.source = isTransfer
        ? 'Choose the account money leaves from.'
        : isIncome
          ? 'Choose where the money arrives.'
          : 'Choose an account.'
    }
    if (isTransfer) {
      if (!toAccountId) nextErrors.target = 'Choose where the money is going.'
      else if (toAccountId === accountId) nextErrors.target = 'Choose a different account.'
    } else if (!categoryId) {
      nextErrors.category = 'Choose a category.'
    }
    if (!parsed.ok || Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setSubmitting(true)
    try {
      const input = {
        type,
        amount_minor: parsed.minor,
        date,
        note: note.trim() || null,
        source_account_id: type === 'income' ? null : accountId || null,
        target_account_id:
          type === 'expense' ? null : type === 'income' ? accountId || null : toAccountId || null,
        category_id: type === 'transfer' ? null : categoryId || null,
      }
      if (transaction) await updateTransaction(space.id, transaction.id, input)
      else await createTransaction(space.id, input, crypto.randomUUID())
      await queryClient.invalidateQueries({ queryKey: ['live'] })
      onClose()
    } catch (error) {
      const { fields, message } = apiErrorToFields(error)
      setErrors({
        amount: fields.amount_minor,
        date: fields.date,
        category: fields.category_id,
        source: fields.source_account_id,
        target: fields.target_account_id,
        note: fields.note,
        form: message,
      })
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete() {
    if (!transaction) return
    setDeleting(true)
    setErrors({})
    try {
      await deleteTransaction(space.id, transaction.id)
      await queryClient.invalidateQueries({ queryKey: ['live'] })
      setConfirmDelete(false)
      onClose()
    } catch (error) {
      const { message } = apiErrorToFields(error)
      setErrors({ form: message ?? 'Could not delete this transaction.' })
      setConfirmDelete(false)
    } finally {
      setDeleting(false)
    }
  }

  const currentCategory = categories.find((category) => category.id === categoryId)
  const sourceLabel = isIncome ? 'Received into' : isTransfer ? 'From' : 'Paid from'
  const sourceHint = isIncome
    ? 'Where the money arrives.'
    : isTransfer
      ? 'Where the money leaves.'
      : 'The account it is paid from.'

  return (
    <>
      <Modal
        title={isEditing ? 'Edit transaction' : 'Record a transaction'}
        description={`${isTransfer ? 'Between your accounts' : isIncome ? 'Money in' : 'Money out'} in ${space.name}.`}
        onClose={onClose}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="transaction-form" variant="primary" disabled={submitting || deleting}>
              {submitting ? 'Saving…' : isEditing ? 'Save changes' : `Record ${type}`}
            </Button>
          </>
        }
      >
        <form id="transaction-form" onSubmit={handleSubmit} noValidate className="space-y-4">
          <SegmentedControl<TransactionType>
            label="Entry type"
            value={type}
            onChange={handleTypeChange}
            className="w-full sm:w-auto"
            options={[
              {
                value: 'expense',
                label: (
                  <>
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    Expense
                  </>
                ),
              },
              {
                value: 'income',
                label: (
                  <>
                    <ArrowDownLeft className="size-3.5" aria-hidden="true" />
                    Income
                  </>
                ),
              },
              {
                value: 'transfer',
                label: (
                  <>
                    <ArrowLeftRight className="size-3.5" aria-hidden="true" />
                    Transfer
                  </>
                ),
              },
            ]}
          />

          {errors.form && errorBanner(errors.form)}

          <div>
            <label htmlFor="tx-amount" className="field-label">
              Amount
            </label>
            <div
              className={
                errors.amount
                  ? 'flex items-center gap-2.5 rounded-control border border-danger-600 bg-neutral-50 px-3.5 py-2.5 ring-[3px] ring-danger-600/10'
                  : 'flex items-center gap-2.5 rounded-control border border-line-strong bg-surface px-3.5 py-2.5 shadow-[inset_0_1px_2px_rgb(10_10_10/0.06)] transition-[border-color,box-shadow] focus-within:border-neutral-700 focus-within:ring-[3px] focus-within:ring-neutral-700/15'
              }
            >
              <span className="font-figure text-2xl font-semibold leading-none text-ink-faint" aria-hidden="true">
                {symbol}
              </span>
              <input
                id="tx-amount"
                name="amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value)
                  if (errors.amount) setErrors((current) => ({ ...current, amount: undefined }))
                }}
                aria-invalid={errors.amount ? 'true' : undefined}
                aria-describedby={errors.amount ? 'tx-amount-error' : 'tx-amount-hint'}
                className="min-w-0 flex-1 bg-transparent font-figure text-[1.85rem] font-semibold leading-none tracking-[-0.03em] text-ink outline-none placeholder:text-ink-faint/50"
              />
              <span className="rounded-[0.2rem] border border-line bg-surface-muted px-2 py-0.5 text-[0.625rem] font-bold uppercase tracking-[0.06em] text-ink-soft">
                {currency}
              </span>
            </div>
            {errors.amount ? (
              <FieldError id="tx-amount-error">{errors.amount}</FieldError>
            ) : (
              <p id="tx-amount-hint" className="field-hint">
                {isTransfer
                  ? 'Moves between accounts. Not income or an expense.'
                  : `Enter the amount in ${currency}.`}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {!isTransfer && (
              <div>
                <label htmlFor="tx-category" className="field-label">
                  Category
                </label>
                <Select
                  id="tx-category"
                  value={categoryId}
                  onChange={(event) => {
                    setCategoryId(event.target.value)
                    if (errors.category) setErrors((current) => ({ ...current, category: undefined }))
                  }}
                  aria-invalid={errors.category ? 'true' : undefined}
                  aria-describedby={errors.category ? 'tx-category-error' : undefined}
                >
                  {categoryOptions.length === 0 && <option value="">No categories available</option>}
                  {categoryOptions.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                      {category.archived_at ? ' (archived)' : ''}
                    </option>
                  ))}
                </Select>
                {errors.category && <FieldError id="tx-category-error">{errors.category}</FieldError>}
              </div>
            )}

            <div className={isTransfer ? 'sm:col-span-2' : undefined}>
              <label htmlFor="tx-date" className="field-label">
                Date
              </label>
              <input
                id="tx-date"
                name="date"
                type="date"
                max={todayLocalISO()}
                value={date}
                onChange={(event) => {
                  setDate(event.target.value)
                  if (errors.date) setErrors((current) => ({ ...current, date: undefined }))
                }}
                aria-invalid={errors.date ? 'true' : undefined}
                aria-describedby={errors.date ? 'tx-date-error' : undefined}
                className="field-input"
              />
              {errors.date && <FieldError id="tx-date-error">{errors.date}</FieldError>}
            </div>
          </div>

          <div className={isTransfer ? 'grid grid-cols-1 gap-3.5 sm:grid-cols-2' : 'grid gap-3.5'}>
            <div>
              <label htmlFor="tx-account" className="field-label">
                {sourceLabel}
              </label>
              <Select
                id="tx-account"
                value={accountId}
                onChange={(event) => {
                  setAccountId(event.target.value)
                  if (errors.source) setErrors((current) => ({ ...current, source: undefined }))
                  if (isTransfer && event.target.value === toAccountId) setToAccountId('')
                }}
                aria-invalid={errors.source ? 'true' : undefined}
                aria-describedby={errors.source ? 'tx-account-error' : 'tx-account-hint'}
              >
                {accountOptions.length === 0 && <option value="">No accounts</option>}
                {accountOptions.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                    {account.archived_at ? ' (archived)' : ''}
                  </option>
                ))}
              </Select>
              {errors.source ? (
                <FieldError id="tx-account-error">{errors.source}</FieldError>
              ) : (
                <p id="tx-account-hint" className="field-hint">
                  {sourceHint}
                </p>
              )}
            </div>

            {isTransfer && (
              <div>
                <label htmlFor="tx-to-account" className="field-label">
                  To
                </label>
                <Select
                  id="tx-to-account"
                  value={toAccountId}
                  onChange={(event) => {
                    setToAccountId(event.target.value)
                    if (errors.target) setErrors((current) => ({ ...current, target: undefined }))
                  }}
                  aria-invalid={errors.target ? 'true' : undefined}
                  aria-describedby={errors.target ? 'tx-to-account-error' : 'tx-to-account-hint'}
                >
                  <option value="">Choose an account</option>
                  {accountOptions
                    .filter((account) => account.id !== accountId)
                    .map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                        {account.archived_at ? ' (archived)' : ''}
                      </option>
                    ))}
                </Select>
                {errors.target ? (
                  <FieldError id="tx-to-account-error">{errors.target}</FieldError>
                ) : (
                  <p id="tx-to-account-hint" className="field-hint">
                    Where the money arrives.
                  </p>
                )}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="tx-note" className="field-label">
              Note <span className="font-normal text-ink-faint">(optional)</span>
            </label>
            <input
              id="tx-note"
              name="note"
              type="text"
              maxLength={500}
              placeholder={
                isTransfer
                  ? 'e.g. Card payment'
                  : isIncome
                    ? 'e.g. Monthly salary'
                    : 'e.g. Weekend market run'
              }
              value={note}
              onChange={(event) => {
                setNote(event.target.value)
                if (errors.note) setErrors((current) => ({ ...current, note: undefined }))
              }}
              aria-invalid={errors.note ? 'true' : undefined}
              aria-describedby={errors.note ? 'tx-note-error' : undefined}
              className="field-input"
            />
            {errors.note && <FieldError id="tx-note-error">{errors.note}</FieldError>}
          </div>

          {!isEditing && (
            <p className="flex items-start gap-2 text-[0.6875rem] leading-4 text-ink-faint">
              <CalendarDays className="mt-px size-3.5 shrink-0" aria-hidden="true" />
              Editable later. Double submissions are blocked.
            </p>
          )}

          {isEditing && transaction && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[0.375rem] border border-line bg-surface-soft p-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <CategoryGlyph icon={categoryIcon(currentCategory)} kind={transaction.type} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-[0.8125rem] font-bold">
                    {transactionTitle(transaction, currentCategory)}
                  </p>
                  <p className="text-[0.6875rem] text-ink-soft">
                    {transactionMeta(
                      transaction,
                      accounts,
                      currentCategory,
                    )}
                  </p>
                </div>
              </div>
              <Button variant="danger-soft" size="sm" onClick={() => setConfirmDelete(true)} disabled={deleting}>
                <Trash2 className="size-4" aria-hidden="true" />
                Delete
              </Button>
            </div>
          )}
        </form>
      </Modal>

      {confirmDelete && transaction && (
        <ConfirmDialog
          title="Delete this transaction?"
          description={`“${transactionTitle(transaction, currentCategory)}” (${formatMoney(transaction.amount_minor, currency)}) will be removed. Account balances and monthly summaries will update to match.`}
          confirmLabel="Delete transaction"
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => void handleDelete()}
        >
          <div className="rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.8125rem] leading-5 text-ink-soft">
            This removes the entry dated {formatDate(transaction.date, 'long')}. It cannot be undone.
          </div>
        </ConfirmDialog>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Account modal
// ---------------------------------------------------------------------------

type AccountErrors = { name?: string; opening?: string; form?: string }

export function LiveAccountModal({
  account,
  activityCount,
  onClose,
}: {
  account?: Account
  activityCount: number
  onClose: () => void
}) {
  const { activeSpace } = useLiveWorkspace()
  if (!activeSpace) return null
  return (
    <LiveAccountModalInner
      key={`${activeSpace.id}-${account?.id ?? 'new'}`}
      space={activeSpace}
      account={account}
      activityCount={activityCount}
      onClose={onClose}
    />
  )
}

function LiveAccountModalInner({
  space,
  account,
  activityCount,
  onClose,
}: {
  space: Space
  account?: Account
  activityCount: number
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const currency = currencyOf(space)
  const symbol = currencySymbol(currency)
  const isEditing = Boolean(account)

  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState<UiAccountType>(account ? uiAccountType(account.type) : 'bank')
  const [opening, setOpening] = useState(
    account ? formatAmountInput(account.opening_balance_minor, currency) : '',
  )
  const [errors, setErrors] = useState<AccountErrors>({})
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['live'] })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrors({})
    const nextErrors: AccountErrors = {}
    const cleanName = name.trim()
    if (!cleanName) nextErrors.name = 'Give the account a name.'

    let parsedOpening = 0
    if (opening.trim() !== '') {
      const parsed = parseAmount(opening, currency, { allowNegative: true, allowZero: true })
      if (!parsed.ok) nextErrors.opening = parsed.error
      else parsedOpening = parsed.minor
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setBusy(true)
    try {
      const apiType = apiAccountType(type)
      if (account) {
        await updateAccount(space.id, account.id, {
          name: cleanName,
          type: apiType,
          opening_balance_minor: parsedOpening,
        })
      } else {
        await createAccount(space.id, {
          name: cleanName,
          type: apiType,
          opening_balance_minor: parsedOpening,
        })
      }
      await refresh()
      onClose()
    } catch (error) {
      const { fields, message } = apiErrorToFields(error)
      setErrors({
        name: fields.name,
        opening: fields.opening_balance_minor,
        form: message,
      })
    } finally {
      setBusy(false)
    }
  }

  async function handleArchiveToggle() {
    if (!account) return
    setBusy(true)
    setErrors({})
    try {
      await setAccountArchived(space.id, account.id, !account.archived_at)
      await refresh()
      onClose()
    } catch (error) {
      const { message } = apiErrorToFields(error)
      setErrors({ form: message })
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (!account) return
    setBusy(true)
    setErrors({})
    try {
      await deleteAccount(space.id, account.id)
      await refresh()
      setConfirmDelete(false)
      onClose()
    } catch (error) {
      const { message } = apiErrorToFields(error)
      setErrors({ form: message ?? 'Could not delete this account.' })
      setConfirmDelete(false)
    } finally {
      setBusy(false)
    }
  }

  const selectedMeta = ACCOUNT_TYPES.find((option) => option.value === type)

  return (
    <>
      <Modal
        title={isEditing ? 'Edit account' : 'Add an account'}
        description={
          isEditing
            ? 'Rename, change type, or correct the opening balance.'
            : `A place for money in ${space.name}.`
        }
        onClose={onClose}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="account-form" variant="primary" disabled={busy}>
              {busy ? 'Saving…' : isEditing ? 'Save changes' : 'Add account'}
            </Button>
          </>
        }
      >
        <form id="account-form" onSubmit={handleSubmit} noValidate className="space-y-4">
          {errors.form && errorBanner(errors.form)}

          {account && (
            <div className="flex items-center gap-3 rounded-[0.375rem] border border-line bg-surface-soft p-3.5">
              <AccountGlyph type={uiAccountType(account.type)} size="lg" />
              <div className="min-w-0">
                <p className="text-[0.625rem] font-bold uppercase tracking-[0.12em] text-ink-faint">
                  Current balance
                </p>
                <p
                  className={cn(
                    'figure mt-1 break-words text-[1.7rem] leading-none',
                    account.current_balance_minor < 0 ? 'text-expense' : 'text-ink',
                  )}
                >
                  {formatMoney(account.current_balance_minor, currency)}
                </p>
                <p className="mt-1 text-[0.6875rem] text-ink-soft">
                  {activityCount === 0
                    ? 'No activity yet'
                    : `${activityCount} ${pluralize(activityCount, 'entry', 'entries')} affecting this account`}
                </p>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="account-name" className="field-label">
              Account name
            </label>
            <input
              id="account-name"
              name="accountName"
              type="text"
              maxLength={80}
              placeholder="e.g. Main Bank, Everyday Wallet"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                if (errors.name) setErrors((current) => ({ ...current, name: undefined }))
              }}
              aria-invalid={errors.name ? 'true' : undefined}
              aria-describedby={errors.name ? 'account-name-error' : undefined}
              className="field-input"
            />
            {errors.name && <FieldError id="account-name-error">{errors.name}</FieldError>}
          </div>

          <fieldset>
            <legend className="field-label">Account type</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {ACCOUNT_TYPES.map((option) => {
                const selected = option.value === type
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setType(option.value)}
                    title={option.hint}
                    className={cn(
                      'flex min-h-11 items-center gap-2 rounded-control border px-2.5 py-2 text-left text-[0.8125rem] font-bold transition-colors',
                      selected
                        ? 'border-neutral-800 bg-neutral-100 text-neutral-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),inset_0_0_0_1px_rgba(0,0,0,0.18)]'
                        : 'border-line-strong bg-surface text-ink-soft hover:border-neutral-700/35 hover:bg-surface-soft hover:text-ink',
                    )}
                  >
                    <AccountGlyph type={option.value} size="sm" />
                    {option.label}
                  </button>
                )
              })}
            </div>
            <p className="field-hint">{selectedMeta?.hint}.</p>
          </fieldset>

          <div>
            <label htmlFor="account-opening" className="field-label">
              Opening balance
            </label>
            <div
              className={cn(
                'flex min-h-11 items-center gap-2 rounded-control border bg-surface px-3 shadow-[inset_0_1px_2px_rgb(10_10_10/0.06)] transition-[border-color,box-shadow] focus-within:border-neutral-700 focus-within:ring-[3px] focus-within:ring-neutral-700/15',
                errors.opening ? 'border-danger-600 ring-[3px] ring-danger-600/10' : 'border-line-strong',
              )}
            >
              <span className="text-[0.8125rem] font-bold text-ink-faint" aria-hidden="true">
                {symbol}
              </span>
              <input
                id="account-opening"
                name="openingBalance"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                value={opening}
                onChange={(event) => {
                  setOpening(event.target.value)
                  if (errors.opening) setErrors((current) => ({ ...current, opening: undefined }))
                }}
                aria-invalid={errors.opening ? 'true' : undefined}
                aria-describedby={errors.opening ? 'account-opening-error' : 'account-opening-hint'}
                className="min-w-0 flex-1 bg-transparent py-2 text-[0.875rem] font-bold text-ink outline-none placeholder:font-normal placeholder:text-ink-faint"
              />
              <span className="rounded-[0.2rem] border border-line bg-surface-muted px-1.5 py-0.5 text-[0.625rem] font-bold uppercase tracking-[0.06em] text-ink-soft">
                {currency}
              </span>
            </div>
            {errors.opening ? (
              <FieldError id="account-opening-error">{errors.opening}</FieldError>
            ) : (
              <p id="account-opening-hint" className="field-hint">
                {type === 'credit'
                  ? 'Cards can be negative: enter what you owe as a negative amount, or 0.'
                  : `What this account held when you started tracking in ${space.name}. Blank means zero.`}
              </p>
            )}
          </div>

          {account && (
            <div className="border-t border-line pt-4">
              <p className="field-label">Manage account</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => void handleArchiveToggle()} disabled={busy}>
                  {account.archived_at ? (
                    <ArchiveRestore className="size-4" aria-hidden="true" />
                  ) : (
                    <Archive className="size-4" aria-hidden="true" />
                  )}
                  {account.archived_at ? 'Unarchive account' : 'Archive account'}
                </Button>
                {activityCount === 0 ? (
                  <Button variant="danger-soft" size="sm" onClick={() => setConfirmDelete(true)} disabled={busy}>
                    <Trash2 className="size-4" aria-hidden="true" />
                    Delete account
                  </Button>
                ) : (
                  <p className="flex max-w-sm items-start self-center text-xs leading-5 text-ink-soft">
                    Accounts with activity can be archived, not deleted, so past records stay whole.
                  </p>
                )}
              </div>
              {activityCount === 0 && (
                <p className="mt-2.5 text-[0.6875rem] leading-4 text-ink-faint">
                  {account.archived_at
                    ? 'Archived and unused. Delete it or bring it back.'
                    : 'Archiving hides it from new entries. With no activity, it can also be deleted.'}
                </p>
              )}
            </div>
          )}

          {!account && (
            <p className="rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.6875rem] leading-4 text-ink-soft">
              The opening balance is the starting point. Every later income, expense, transfer, and
              asset purchase adjusts it automatically.
            </p>
          )}
        </form>
      </Modal>

      {confirmDelete && account && (
        <ConfirmDialog
          title={`Delete ${account.name}?`}
          description={`“${account.name}” (${ACCOUNT_TYPE_LABEL[uiAccountType(account.type)]}, opening ${formatMoney(account.opening_balance_minor, currency)}) has no recorded activity and will be removed from ${space.name}.`}
          confirmLabel="Delete account"
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => void handleDelete()}
        >
          <div className="rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.8125rem] leading-5 text-ink-soft">
            This cannot be undone. The account has no transactions, transfers, or linked purchases.
          </div>
        </ConfirmDialog>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Asset modal
// ---------------------------------------------------------------------------

type AssetErrors = {
  name?: string
  price?: string
  date?: string
  quantity?: string
  unit?: string
  account?: string
  note?: string
  form?: string
}

export function LiveAssetModal({ asset, onClose }: { asset?: Asset; onClose: () => void }) {
  const { activeSpace } = useLiveWorkspace()
  if (!activeSpace) return null
  return (
    <LiveAssetModalInner
      key={`${activeSpace.id}-${asset?.id ?? 'new'}`}
      space={activeSpace}
      asset={asset}
      onClose={onClose}
    />
  )
}

function LiveAssetModalInner({
  space,
  asset,
  onClose,
}: {
  space: Space
  asset?: Asset
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const accountsQuery = useLiveAccounts(space.id)
  const accounts = useMemo(() => accountsQuery.data?.accounts ?? [], [accountsQuery.data])
  const currency = currencyOf(space)
  const symbol = currencySymbol(currency)
  const isEditing = Boolean(asset)

  const [name, setName] = useState(asset?.name ?? '')
  const [assetClass, setAssetClass] = useState<AssetClass>(asset?.class ?? 'gold')
  const [price, setPrice] = useState(
    asset ? formatAmountInput(asset.purchase_price_minor, currency) : '',
  )
  const [date, setDate] = useState(asset?.purchase_date ?? todayLocalISO())
  const [quantity, setQuantity] = useState(asset?.quantity ?? '')
  const [unit, setUnit] = useState(asset?.unit ?? '')
  const [accountId, setAccountId] = useState(asset?.source_account_id ?? '')
  const [note, setNote] = useState(asset?.note ?? '')
  const [errors, setErrors] = useState<AssetErrors>({})
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const accountOptions = useMemo(() => {
    return accounts
      .filter((account) => !account.archived_at || account.id === asset?.source_account_id)
      .sort((a, b) => Number(Boolean(a.archived_at)) - Number(Boolean(b.archived_at)))
  }, [accounts, asset?.source_account_id])

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['live'] })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrors({})
    const nextErrors: AssetErrors = {}
    const cleanName = name.trim()
    if (!cleanName) nextErrors.name = 'Give this purchase a name.'

    const parsedPrice = parseAmount(price, currency, { allowZero: true })
    if (!parsedPrice.ok) nextErrors.price = parsedPrice.error

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) nextErrors.date = 'Choose the purchase date.'

    const cleanQuantity = quantity.trim()
    const cleanUnit = unit.trim()
    if (cleanQuantity && !cleanUnit) nextErrors.unit = 'Unit is required when a quantity is provided.'
    if (!cleanQuantity && cleanUnit) nextErrors.quantity = 'Quantity is required when a unit is provided.'

    if (!parsedPrice.ok || Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setBusy(true)
    try {
      const input = {
        name: cleanName,
        class: assetClass,
        purchase_price_minor: parsedPrice.minor,
        purchase_date: date,
        quantity: cleanQuantity || null,
        unit: cleanUnit || null,
        source_account_id: accountId || null,
        note: note.trim() || null,
      }
      if (asset) await updateAsset(space.id, asset.id, input)
      else await createAsset(space.id, input)
      await refresh()
      onClose()
    } catch (error) {
      const { fields, message } = apiErrorToFields(error)
      setErrors({
        name: fields.name,
        price: fields.purchase_price_minor,
        date: fields.purchase_date,
        quantity: fields.quantity,
        unit: fields.unit,
        account: fields.source_account_id,
        note: fields.note,
        form: message,
      })
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (!asset) return
    setBusy(true)
    setErrors({})
    try {
      await deleteAsset(space.id, asset.id)
      await refresh()
      setConfirmDelete(false)
      onClose()
    } catch (error) {
      const { message } = apiErrorToFields(error)
      setErrors({ form: message ?? 'Could not delete this purchase.' })
      setConfirmDelete(false)
    } finally {
      setBusy(false)
    }
  }

  const classMeta = ASSET_CLASS_MAP[assetClass]
  const linkedAccount = accounts.find((account) => account.id === asset?.source_account_id)
  const currentLinkedAccount = accounts.find((account) => account.id === accountId)

  return (
    <>
      <Modal
        title={isEditing ? 'Edit asset purchase' : 'Record an asset purchase'}
        description={
          isEditing
            ? 'Correct the purchase. Totals and any linked account adjust automatically.'
            : `What you paid in ${space.name}.`
        }
        onClose={onClose}
        variant="wide"
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="asset-form" variant="primary" disabled={busy}>
              {busy ? 'Saving…' : isEditing ? 'Save changes' : 'Record purchase'}
            </Button>
          </>
        }
      >
        <form id="asset-form" onSubmit={handleSubmit} noValidate className="space-y-4">
          {errors.form && errorBanner(errors.form)}

          <div className="flex items-start gap-2.5 rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.6875rem] leading-4 text-ink-soft">
            <Info className="mt-px size-3.5 shrink-0 text-neutral-700" aria-hidden="true" />
            <p>
              <span className="font-bold text-ink">Cost basis only.</span> Orrery stores the total
              purchase price — no market value, live prices, or gain and loss.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
            <div>
              <label htmlFor="asset-name" className="field-label">
                What did you buy?
              </label>
              <input
                id="asset-name"
                name="assetName"
                type="text"
                maxLength={100}
                placeholder="e.g. Antam gold bar 10 g"
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                  if (errors.name) setErrors((current) => ({ ...current, name: undefined }))
                }}
                aria-invalid={errors.name ? 'true' : undefined}
                aria-describedby={errors.name ? 'asset-name-error' : undefined}
                className="field-input"
              />
              {errors.name && <FieldError id="asset-name-error">{errors.name}</FieldError>}
            </div>

            <div>
              <label htmlFor="asset-date" className="field-label">
                Purchase date
              </label>
              <input
                id="asset-date"
                name="purchaseDate"
                type="date"
                max={todayLocalISO()}
                value={date}
                onChange={(event) => {
                  setDate(event.target.value)
                  if (errors.date) setErrors((current) => ({ ...current, date: undefined }))
                }}
                aria-invalid={errors.date ? 'true' : undefined}
                aria-describedby={errors.date ? 'asset-date-error' : undefined}
                className="field-input"
              />
              {errors.date && <FieldError id="asset-date-error">{errors.date}</FieldError>}
            </div>
          </div>

          <fieldset>
            <legend className="field-label">Asset class</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ASSET_CLASSES.map((option) => {
                const selected = option.value === assetClass
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setAssetClass(option.value)}
                    title={option.hint}
                    className={cn(
                      'flex min-h-11 items-center gap-2 rounded-control border px-2 py-2 text-left text-[0.8125rem] font-bold transition-colors',
                      selected
                        ? 'border-neutral-800 bg-neutral-100 text-neutral-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),inset_0_0_0_1px_rgba(0,0,0,0.18)]'
                        : 'border-line-strong bg-surface text-ink-soft hover:border-neutral-700/35 hover:bg-surface-soft hover:text-ink',
                    )}
                  >
                    <AssetGlyph assetClass={option.value} size="sm" />
                    <span className="truncate">{option.label}</span>
                  </button>
                )
              })}
            </div>
            <p className="field-hint">
              <span className="font-semibold" style={{ color: classMeta.ink }}>
                {classMeta.label}
              </span>
              : {classMeta.hint}.
            </p>
          </fieldset>

          <div>
            <label htmlFor="asset-price" className="field-label">
              Purchase price (total paid)
            </label>
            <div
              className={cn(
                'flex min-h-12 items-center gap-2.5 rounded-control border bg-surface px-3.5 shadow-[inset_0_1px_2px_rgb(10_10_10/0.06)] transition-[border-color,box-shadow] focus-within:border-neutral-700 focus-within:ring-[3px] focus-within:ring-neutral-700/15',
                errors.price ? 'border-danger-600 ring-[3px] ring-danger-600/10' : 'border-line-strong',
              )}
            >
              <span className="font-figure text-xl font-semibold leading-none text-ink-faint" aria-hidden="true">
                {symbol}
              </span>
              <input
                id="asset-price"
                name="purchasePrice"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                value={price}
                onChange={(event) => {
                  setPrice(event.target.value)
                  if (errors.price) setErrors((current) => ({ ...current, price: undefined }))
                }}
                aria-invalid={errors.price ? 'true' : undefined}
                aria-describedby={errors.price ? 'asset-price-error' : 'asset-price-hint'}
                className="min-w-0 flex-1 bg-transparent py-2 font-figure text-[1.55rem] font-semibold leading-none tracking-[-0.03em] text-ink outline-none placeholder:text-ink-faint/50"
              />
              <span className="rounded-[0.2rem] border border-line bg-surface-muted px-2 py-0.5 text-[0.625rem] font-bold uppercase tracking-[0.06em] text-ink-soft">
                {currency}
              </span>
            </div>
            {errors.price ? (
              <FieldError id="asset-price-error">{errors.price}</FieldError>
            ) : (
              <p id="asset-price-hint" className="field-hint">
                The total amount you paid, including any fees. Enter it as a positive amount.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="asset-quantity" className="field-label">
                Quantity <span className="font-normal text-ink-faint">(optional)</span>
              </label>
              <input
                id="asset-quantity"
                name="quantity"
                type="text"
                inputMode="decimal"
                placeholder="e.g. 10"
                value={quantity}
                onChange={(event) => {
                  setQuantity(event.target.value)
                  if (errors.quantity) setErrors((current) => ({ ...current, quantity: undefined }))
                }}
                aria-invalid={errors.quantity ? 'true' : undefined}
                aria-describedby={errors.quantity ? 'asset-quantity-error' : 'asset-quantity-hint'}
                className="field-input"
              />
              {errors.quantity && <FieldError id="asset-quantity-error">{errors.quantity}</FieldError>}
            </div>
            <div>
              <label htmlFor="asset-unit" className="field-label">
                Unit <span className="font-normal text-ink-faint">(optional)</span>
              </label>
              <input
                id="asset-unit"
                name="unit"
                type="text"
                maxLength={20}
                placeholder="e.g. g, coins, units"
                value={unit}
                onChange={(event) => {
                  setUnit(event.target.value)
                  if (errors.unit) setErrors((current) => ({ ...current, unit: undefined }))
                }}
                aria-invalid={errors.unit ? 'true' : undefined}
                aria-describedby={errors.unit ? 'asset-unit-error' : 'asset-quantity-hint'}
                className="field-input"
              />
              {errors.unit && <FieldError id="asset-unit-error">{errors.unit}</FieldError>}
            </div>
          </div>
          <p id="asset-quantity-hint" className="-mt-2 text-[0.6875rem] leading-4 text-ink-soft">
            Shown as entered. Totals always use the purchase price.
          </p>

          <div>
            <label htmlFor="asset-account" className="field-label">
              Paid from <span className="font-normal text-ink-faint">(optional)</span>
            </label>
            <Select
              id="asset-account"
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
              aria-describedby="asset-account-hint"
            >
              <option value="">No linked account — do not change balances</option>
              {accountOptions.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                  {account.archived_at ? ' (archived)' : ''}
                </option>
              ))}
            </Select>
            <p id="asset-account-hint" className="field-hint">
              {currentLinkedAccount
                ? 'Debits the account by the purchase price. Not an expense; net worth stays the same.'
                : 'Untracked source? Leave unlinked. It adds to net worth without changing an account.'}
            </p>
            {errors.account && <FieldError>{errors.account}</FieldError>}
          </div>

          <div>
            <label htmlFor="asset-note" className="field-label">
              Note <span className="font-normal text-ink-faint">(optional)</span>
            </label>
            <textarea
              id="asset-note"
              name="assetNote"
              maxLength={500}
              rows={2}
              placeholder="Where you bought it, certificate number, or a reminder."
              value={note}
              onChange={(event) => {
                setNote(event.target.value)
                if (errors.note) setErrors((current) => ({ ...current, note: undefined }))
              }}
              aria-invalid={errors.note ? 'true' : undefined}
              className="field-input"
            />
            {errors.note && <FieldError>{errors.note}</FieldError>}
          </div>

          {isEditing && asset && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[0.375rem] border border-line bg-surface-soft p-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <AssetGlyph assetClass={asset.class} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-[0.8125rem] font-bold">{asset.name}</p>
                  <p className="text-[0.6875rem] text-ink-soft">
                    Recorded at {formatMoney(asset.purchase_price_minor, currency)}
                    {asset.source_account_id
                      ? ` · paid from ${accountNameOf(accounts, asset.source_account_id)}`
                      : ' · no linked account'}
                  </p>
                </div>
              </div>
              <Button variant="danger-soft" size="sm" onClick={() => setConfirmDelete(true)} disabled={busy}>
                <Trash2 className="size-4" aria-hidden="true" />
                Delete purchase
              </Button>
            </div>
          )}
        </form>
      </Modal>

      {confirmDelete && asset && (
        <ConfirmDialog
          title={`Delete ${asset.name}?`}
          description={
            linkedAccount
              ? `“${asset.name}” (purchase price ${formatMoney(asset.purchase_price_minor, currency)}) will be removed. ${linkedAccount.name} will be credited ${formatMoney(asset.purchase_price_minor, currency)}, so net worth stays the same.`
              : `“${asset.name}” (purchase price ${formatMoney(asset.purchase_price_minor, currency)}) will be removed from ${space.name}. No account balance changes.`
          }
          confirmLabel="Delete purchase"
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => void handleDelete()}
        >
          <div className="rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.8125rem] leading-5 text-ink-soft">
            This removes the purchase from assets and cannot be undone. Net worth and
            allocation update immediately.
          </div>
        </ConfirmDialog>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Category modal and delete dialog
// ---------------------------------------------------------------------------

export function LiveCategoryModal({
  category,
  initialKind = 'expense',
  onClose,
}: {
  category?: Category
  initialKind?: CategoryKind
  onClose: () => void
}) {
  const { activeSpace } = useLiveWorkspace()
  if (!activeSpace) return null
  return (
    <LiveCategoryModalInner
      key={`${activeSpace.id}-${category?.id ?? `new-${initialKind}`}`}
      space={activeSpace}
      category={category}
      initialKind={initialKind}
      onClose={onClose}
    />
  )
}

function LiveCategoryModalInner({
  space,
  category,
  initialKind,
  onClose,
}: {
  space: Space
  category?: Category
  initialKind: CategoryKind
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const allTransactionsQuery = useLiveAllTransactions(space.id)
  const transactions = allTransactionsQuery.data ?? []
  const isEditing = Boolean(category)

  const [kind, setKind] = useState<CategoryKind>(category?.kind ?? initialKind)
  const [name, setName] = useState(category?.name ?? '')
  const [nameError, setNameError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const usage = category
    ? transactions.filter((transaction) => transaction.category_id === category.id).length
    : 0

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setNameError(null)
    const cleanName = name.trim()
    if (!cleanName) {
      setNameError('Give the category a name.')
      return
    }
    setBusy(true)
    try {
      if (category) await updateCategory(space.id, category.id, { name: cleanName })
      else await createCategory(space.id, { name: cleanName, kind })
      await queryClient.invalidateQueries({ queryKey: ['live'] })
      onClose()
    } catch (err) {
      const { fields, message } = apiErrorToFields(err)
      if (fields.name) setNameError(fields.name)
      else setError(message ?? 'Could not save this category.')
      setBusy(false)
    }
  }

  return (
    <Modal
      title={isEditing ? 'Edit category' : 'New category'}
      description={
        isEditing
          ? 'Rename it. The income or expense kind stays fixed.'
          : `A new label for ${space.name}, available in pickers right away.`
      }
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="category-form" variant="primary" disabled={busy}>
            {busy ? 'Saving…' : isEditing ? 'Save changes' : 'Add category'}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {error && errorBanner(error)}

        {isEditing && category ? (
          <div className="flex items-center gap-3 rounded-[0.375rem] border border-line bg-surface-soft p-3.5">
            <CategoryGlyph icon={categoryIcon(category)} kind={category.kind} size="lg" />
            <div className="min-w-0">
              <p className="text-[0.8125rem] font-bold text-ink">{category.name}</p>
              <p className="mt-0.5 text-[0.6875rem] leading-4 text-ink-soft">
                {category.kind === 'income' ? 'Income' : 'Expense'} category ·{' '}
                {category.is_default ? 'Default' : 'Custom'} ·{' '}
                {usage === 0
                  ? 'not used yet'
                  : `${usage} ${pluralize(usage, 'entry', 'entries')}`}
              </p>
            </div>
          </div>
        ) : (
          <div>
            <p className="field-label" id="category-kind-label">
              Kind
            </p>
            <SegmentedControl<CategoryKind>
              label="Category kind"
              value={kind}
              onChange={setKind}
              options={[
                { value: 'expense', label: 'Expense' },
                { value: 'income', label: 'Income' },
              ]}
            />
            <p className="field-hint">
              Fixed at creation, so income and expense choices never mix.
            </p>
          </div>
        )}

        <div>
          <label htmlFor="category-name" className="field-label">
            Name
          </label>
          <input
            id="category-name"
            name="categoryName"
            type="text"
            maxLength={30}
            placeholder={kind === 'income' ? 'e.g. Dividends, Royalties' : 'e.g. Pets, Home office'}
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              if (nameError) setNameError(null)
            }}
            aria-invalid={nameError ? 'true' : undefined}
            aria-describedby={nameError ? 'category-name-error' : 'category-name-hint'}
            className="field-input"
          />
          {nameError ? (
            <FieldError id="category-name-error">{nameError}</FieldError>
          ) : (
            <p id="category-name-hint" className="field-hint">
              {isEditing
                ? 'Every entry using this category updates with the new name.'
                : 'Keep it short and neutral. Rename or archive it later.'}
            </p>
          )}
        </div>
      </form>
    </Modal>
  )
}

export function LiveDeleteCategoryDialog({
  category,
  usage,
  categories,
  onClose,
}: {
  category: Category
  usage: number
  categories: Category[]
  onClose: () => void
}) {
  const { activeSpace } = useLiveWorkspace()
  const queryClient = useQueryClient()
  const replacements = useMemo(
    () =>
      categories
        .filter(
          (item) =>
            item.kind === category.kind && item.id !== category.id && !item.archived_at,
        )
        .sort((a, b) => {
          if (a.is_default !== b.is_default) return a.is_default ? -1 : 1
          return a.name.localeCompare(b.name)
        }),
    [categories, category.id, category.kind],
  )

  const [replacementId, setReplacementId] = useState(replacements[0]?.id ?? '')
  const [showReassign, setShowReassign] = useState(usage > 0)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!activeSpace) return null
  const kindLabel = category.kind === 'income' ? 'income' : 'expense'
  const replacement = replacements.find((item) => item.id === replacementId)

  async function invalidate() {
    await queryClient.invalidateQueries({ queryKey: ['live'] })
  }

  async function handleDirectDelete() {
    setError(null)
    setBusy(true)
    try {
      await deleteCategory(activeSpace!.id, category.id)
      await invalidate()
      onClose()
    } catch (err) {
      if (err instanceof ApiError && err.code === 'category_in_use') {
        setShowReassign(true)
        setError('This category is used by existing entries. Choose a replacement to move them to.')
      } else {
        const { message } = apiErrorToFields(err)
        setError(message ?? 'Could not delete this category.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleReassignDelete() {
    setError(null)
    if (!replacement) {
      setError('Choose an active category to move these entries into.')
      return
    }
    setBusy(true)
    try {
      await deleteCategory(activeSpace!.id, category.id, replacement.id)
      await invalidate()
      onClose()
    } catch (err) {
      const { message } = apiErrorToFields(err)
      setError(message ?? 'Could not delete this category.')
    } finally {
      setBusy(false)
    }
  }

  async function handleArchiveInstead() {
    setError(null)
    setBusy(true)
    try {
      await setCategoryArchived(activeSpace!.id, category.id, true)
      await invalidate()
      onClose()
    } catch (err) {
      const { message } = apiErrorToFields(err)
      setError(message ?? 'Could not archive this category.')
    } finally {
      setBusy(false)
    }
  }

  if (!showReassign) {
    return (
      <ConfirmDialog
        title={`Delete ${category.name}?`}
        description={`“${category.name}” is a custom ${kindLabel} category that isn’t used by any entries. It will be removed from ${activeSpace.name}.`}
        confirmLabel="Delete category"
        onClose={onClose}
        onConfirm={() => void handleDirectDelete()}
      >
        <div className="rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.8125rem] leading-5 text-ink-soft">
          {error ? (
            <FieldError>{error}</FieldError>
          ) : (
            'Nothing else changes. You can always create a category with this name again later.'
          )}
        </div>
      </ConfirmDialog>
    )
  }

  const usageLabel = usage > 0 ? `${usage} ${pluralize(usage, 'entry', 'entries')}` : 'existing entries'

  return (
    <Modal
      title={`Delete ${category.name}?`}
      description={`“${category.name}” is used by ${usageLabel}. Choose another active ${kindLabel} category to move them to before deleting it.`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => void handleReassignDelete()}
            disabled={!replacement || busy}
          >
            Delete and move {usageLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <div className="rounded-[0.375rem] border border-danger-600/25 bg-danger-50 px-3.5 py-2.5 text-[0.8125rem] font-medium leading-5 text-danger-700">
            {error}
          </div>
        )}

        {replacements.length === 0 ? (
          <div className="rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.8125rem] leading-5 text-ink-soft">
            There is no other active {kindLabel} category to move these entries into. Unarchive or
            create one first, or archive “{category.name}” instead to keep its history unchanged.
          </div>
        ) : (
          <div>
            <label htmlFor="category-replacement" className="field-label">
              Move {usageLabel} to
            </label>
            <Select
              id="category-replacement"
              value={replacementId}
              onChange={(event) => {
                setReplacementId(event.target.value)
                setError(null)
              }}
              aria-describedby="category-replacement-hint"
            >
              {replacements.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                  {item.is_default ? ' (default)' : ''}
                </option>
              ))}
            </Select>
            <p id="category-replacement-hint" className="field-hint">
              {replacement
                ? `${usageLabel} will move from “${category.name}” to “${replacement.name}”. Amounts, dates, and balances stay exactly the same.`
                : 'Pick a replacement category to continue.'}
            </p>
          </div>
        )}

        <div className="flex flex-col gap-3 rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <Archive className="mt-0.5 size-3.5 shrink-0 text-neutral-700" aria-hidden="true" />
            <p className="text-[0.75rem] leading-5 text-ink-soft">
              <span className="font-bold text-ink">Rather keep old entries untouched?</span> Archive it
              instead. It stays on past entries and leaves new-entry pickers.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="shrink-0 self-start sm:self-center"
            onClick={() => void handleArchiveInstead()}
            disabled={busy}
          >
            <Archive className="size-4" aria-hidden="true" />
            Archive instead
          </Button>
        </div>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Space creation modal
// ---------------------------------------------------------------------------

type SpaceErrors = { name?: string; form?: string }

export function LiveSpaceModal({ onClose }: { onClose: () => void }) {
  const { selectSpace } = useLiveWorkspace()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const currencies = useMemo(() => supportedValues('currency', CURRENCY_FALLBACK), [])
  const timezones = useMemo(() => {
    const list = supportedValues('timeZone', TIMEZONE_FALLBACK)
    return list.includes('UTC') ? list : ['UTC', ...list]
  }, [])

  const [name, setName] = useState('')
  const [currency, setCurrency] = useState('USD')
  const [timezone, setTimezone] = useState(defaultTimezone)
  const [errors, setErrors] = useState<SpaceErrors>({})
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrors({})
    const cleanName = name.trim()
    if (!cleanName) {
      setErrors({ name: 'Give the new space a name.' })
      return
    }
    setBusy(true)
    try {
      const created = await createSpace({
        name: cleanName,
        base_currency: currency,
        timezone,
      })
      await queryClient.invalidateQueries({ queryKey: ['live'] })
      selectSpace(created.id)
      onClose()
      navigate('/')
    } catch (err) {
      const { fields, message } = apiErrorToFields(err)
      const next: SpaceErrors = {}
      if (fields.name) next.name = fields.name
      if (fields.base_currency) next.form = fields.base_currency
      if (fields.timezone) next.form = fields.timezone
      if (!next.name && !next.form) next.form = message ?? 'Could not create the space.'
      setErrors(next)
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Create a new space"
      description="A separate set of books with its own currency, accounts, categories, and people."
      onClose={onClose}
      variant="wide"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="space-create-form" variant="primary" disabled={busy}>
            <Plus className="size-4" aria-hidden="true" />
            {busy ? 'Creating…' : 'Create space'}
          </Button>
        </>
      }
    >
      <form id="space-create-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {errors.form && errorBanner(errors.form)}

        <div>
          <label htmlFor="new-space-name" className="field-label">
            Space name
          </label>
          <input
            id="new-space-name"
            name="spaceName"
            type="text"
            maxLength={80}
            autoFocus
            placeholder="e.g. Side project, Household, Bali trip"
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              if (errors.name) setErrors((current) => ({ ...current, name: undefined }))
            }}
            aria-invalid={errors.name ? 'true' : undefined}
            aria-describedby={errors.name ? 'new-space-name-error' : 'new-space-name-hint'}
            className="field-input"
          />
          {errors.name ? (
            <FieldError id="new-space-name-error">{errors.name}</FieldError>
          ) : (
            <p id="new-space-name-hint" className="field-hint">
              Rename it any time. Names are visible only to members.
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="new-space-currency" className="field-label">
              Base currency
            </label>
            <Select
              id="new-space-currency"
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
              aria-describedby="new-space-currency-hint"
            >
              {currencies.map((code) => (
                <option key={code} value={code}>
                  {currencyLabel(code)}
                </option>
              ))}
            </Select>
            <p id="new-space-currency-hint" className="field-hint">
              One currency per space, no conversion. Changeable until the first account or asset.
            </p>
          </div>
          <div>
            <label htmlFor="new-space-timezone" className="field-label">
              Reporting timezone
            </label>
            <Select
              id="new-space-timezone"
              value={timezone}
              onChange={(event) => setTimezone(event.target.value)}
              aria-describedby="new-space-timezone-hint"
            >
              {timezones.map((zone) => (
                <option key={zone} value={zone}>
                  {timezoneLabel(zone)}
                </option>
              ))}
            </Select>
            <p id="new-space-timezone-hint" className="field-hint">
              Dates are read in this timezone for “today” and monthly reports.
            </p>
          </div>
        </div>

        <div className="rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.75rem] leading-5 text-ink-soft">
          <span className="font-bold text-ink">Included:</span> 15 default categories, you as owner,
          and no accounts or entries. Nothing is copied from other spaces.
        </div>
        <p className="flex items-center gap-1.5 text-[0.6875rem] leading-4 text-ink-faint">
          <Check className="size-3.5 shrink-0" aria-hidden="true" />
          No exchange rates between spaces. Each keeps its own currency and timezone.
        </p>
      </form>
    </Modal>
  )
}
