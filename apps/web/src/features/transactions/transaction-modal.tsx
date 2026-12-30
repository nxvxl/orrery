import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CalendarDays, Trash2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useQueryClient, useQuery } from '@tanstack/react-query'
import {
  createTransaction,
  deleteTransaction,
  updateTransaction,
  type Account,
  type Category,
  type Space,
  type Transaction,
  type TransactionType,
  getTransaction,
} from '@/lib/api'
import { newIdempotencyKey, todayInTimeZone } from '@orrery/api-client'
import {
  currencySymbol,
  formatAmountInput,
  formatDate,
  formatMoney,
  parseAmount,
} from '@/lib/format'
import { CategoryGlyph } from '@/components/ui/glyphs'
import {
  Button,
  ConfirmDialog,
  FieldError,
  Modal,
  SegmentedControl,
  Select,
} from '@/components/ui/controls'
import { useLiveWorkspace } from '@/features/workspace/workspace-context'
import {
  apiErrorToFields,
  categoryIcon,
  currencyOf,
  transactionMeta,
  transactionTitle,
  useLiveAccounts,
  useLiveCategories,
} from '@/features/workspace/data'
import { errorBanner } from '@/components/ui/error-banner'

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
  const lookupId = providedTransaction ? undefined : transactionId
  const lookupQuery = useQuery({
    queryKey: ['live', 'transaction', space.id, lookupId],
    queryFn: () => getTransaction(space.id, lookupId!),
    enabled: Boolean(lookupId),
  })

  const loading =
    accountsQuery.isPending ||
    categoriesQuery.isPending ||
    Boolean(lookupId && lookupQuery.isPending)

  if (loading) {
    return (
      <Modal title={providedTransaction || transactionId ? 'Edit transaction' : 'Record a transaction'} onClose={onClose}>
        <p className="py-4 text-sm text-ink-soft">Loading transaction…</p>
      </Modal>
    )
  }

  const transaction =
    providedTransaction ??
    lookupQuery.data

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
  const today = todayInTimeZone(space.timezone)
  const [date, setDate] = useState(transaction?.date ?? today)
  // One key per open form, so a retried save cannot create a second entry.
  const [idempotencyKey] = useState(newIdempotencyKey)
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
      else await createTransaction(space.id, input, idempotencyKey)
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
                max={today}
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
