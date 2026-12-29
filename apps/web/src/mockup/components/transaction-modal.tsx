import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarDays,
  Trash2,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import {
  TODAY_ISO,
  currencySymbol,
  formatAmountInput,
  formatDate,
  formatMoney,
  parseAmount,
  titleCase,
} from '../format'
import { activeCategories, accountName, findCategory } from '../selectors'
import { useMockup } from '../use-mockup'
import type { Transaction, TransactionType } from '../types'
import { CategoryGlyph } from './glyphs'
import { Button, ConfirmDialog, FieldError, Modal, SegmentedControl, Select } from './ui'

type FieldErrors = {
  amount?: string
  categoryId?: string
  accountId?: string
  toAccountId?: string
  date?: string
}

const TYPE_META: Record<TransactionType, { label: string; hint: string }> = {
  expense: { label: 'Expense', hint: 'Money out' },
  income: { label: 'Income', hint: 'Money in' },
  transfer: { label: 'Transfer', hint: 'Between your accounts' },
}

export function TransactionModal({
  initialType,
  transaction,
  onClose,
}: {
  initialType?: TransactionType
  transaction?: Transaction
  onClose: () => void
}) {
  const { activeSpace, saveTransaction, deleteTransaction, pushToast } = useMockup()
  const navigate = useNavigate()

  const activeAccounts = useMemo(
    () => activeSpace.accounts.filter((account) => !account.archived),
    [activeSpace.accounts],
  )

  const [type, setType] = useState<TransactionType>(
    transaction?.type ?? initialType ?? 'expense',
  )
  const [amount, setAmount] = useState(
    transaction ? formatAmountInput(transaction.amount, activeSpace.currency) : '',
  )
  const [categoryId, setCategoryId] = useState(() => {
    const existing = transaction?.categoryId
    const matching = activeCategories(activeSpace, transaction?.type === 'income' ? 'income' : 'expense')
    return existing ?? matching[0]?.id ?? ''
  })
  const [accountId, setAccountId] = useState(() => {
    const existing = transaction?.accountId
    if (existing) return existing
    return activeAccounts[0]?.id ?? ''
  })
  const [toAccountId, setToAccountId] = useState(() => {
    const existing = transaction?.toAccountId
    if (existing) return existing
    return activeAccounts[1]?.id ?? ''
  })
  const [date, setDate] = useState(transaction?.date ?? TODAY_ISO)
  const [note, setNote] = useState(transaction?.note ?? '')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const currency = activeSpace.currency
  const symbol = currencySymbol(currency)
  const isEditing = Boolean(transaction)
  const isIncome = type === 'income'
  const isTransfer = type === 'transfer'

  const categoryOptions = useMemo(() => {
    const kind = isIncome ? 'income' : 'expense'
    const active = activeCategories(activeSpace, kind)
    const current = findCategory(activeSpace, categoryId)
    if (current && current.kind === kind && !active.some((item) => item.id === current.id)) {
      return [current, ...active]
    }
    return active
  }, [activeSpace, categoryId, isIncome])

  // Keep archived accounts visible when they are already referenced by this entry.
  const accountOptions = useMemo(() => {
    const referenced = new Set<string>([accountId, toAccountId])
    if (transaction?.accountId) referenced.add(transaction.accountId)
    if (transaction?.toAccountId) referenced.add(transaction.toAccountId)
    return activeSpace.accounts
      .filter((account) => !account.archived || referenced.has(account.id))
      .sort((a, b) => Number(a.archived) - Number(b.archived))
  }, [accountId, activeSpace.accounts, toAccountId, transaction])

  const handleTypeChange = (next: TransactionType) => {
    setType(next)
    setSubmitError(null)
    setErrors({})

    if (next !== 'transfer') {
      const current = findCategory(activeSpace, categoryId)
      if (!current || current.kind !== next || current.archived) {
        setCategoryId(activeCategories(activeSpace, next)[0]?.id ?? '')
      }
    } else {
      const available = activeSpace.accounts.filter((account) => !account.archived)
      if (!available.some((account) => account.id === accountId)) {
        setAccountId(available[0]?.id ?? '')
      }
      const source = available.some((account) => account.id === accountId)
        ? accountId
        : (available[0]?.id ?? '')
      if (!available.some((account) => account.id === toAccountId) || toAccountId === source) {
        setToAccountId(available.find((account) => account.id !== source)?.id ?? '')
      }
    }

    if (next !== 'transfer' && activeSpace.accounts.some((account) => account.id === accountId && account.archived)) {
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
          {activeSpace.name} has no active accounts yet. Add one first, then record an entry.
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
          You have one active account in {activeSpace.name}. Add a second one to record transfers.
        </div>
      </Modal>
    )
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitError(null)
    const nextErrors: FieldErrors = {}

    const parsed = parseAmount(amount, currency)
    if (!parsed.ok) nextErrors.amount = parsed.error
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) nextErrors.date = 'Choose a date.'
    if (!accountId) {
      nextErrors.accountId = isTransfer ? 'Choose the account money leaves from.' : 'Choose an account.'
    }
    if (isTransfer) {
      if (!toAccountId) nextErrors.toAccountId = 'Choose where the money is going.'
      else if (toAccountId === accountId) nextErrors.toAccountId = 'Choose a different account.'
    } else if (!categoryId) {
      nextErrors.categoryId = 'Choose a category.'
    }

    if (!parsed.ok || Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    const result = saveTransaction(
      activeSpace.id,
      {
        type,
        amount: parsed.minor,
        date,
        accountId,
        toAccountId: isTransfer ? toAccountId : undefined,
        categoryId: isTransfer ? undefined : categoryId,
        note,
      },
      transaction?.id,
    )

    if (!result.ok) {
      setSubmitError(result.error)
      return
    }

    const typeLabel = TYPE_META[type].label.toLowerCase()
    const amountLabel = formatMoney(parsed.minor, currency)
    pushToast(
      isEditing
        ? `Transaction updated. Balances now reflect ${amountLabel}.`
        : `${titleCase(typeLabel)} recorded: ${amountLabel}.`,
    )
    onClose()
  }

  const sourceLabel = isIncome ? 'Received into' : isTransfer ? 'From' : 'Paid from'
  const sourceHint = isIncome
    ? 'Where the money arrives.'
    : isTransfer
      ? 'Where the money leaves.'
      : 'The account it is paid from.'
  const currentCategory = findCategory(activeSpace, categoryId)

  return (
    <>
      <Modal
        title={isEditing ? 'Edit transaction' : 'Record a transaction'}
        description={`${TYPE_META[type].hint} in ${activeSpace.name}.`}
        onClose={onClose}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="transaction-form" variant="primary">
              {isEditing ? 'Save changes' : `Record ${type}`}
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

          {submitError && (
            <div
              role="alert"
              className="rounded-[0.375rem] border border-danger-600/25 bg-danger-50 px-3.5 py-2.5 text-xs font-semibold leading-5 text-danger-700"
            >
              {submitError}
            </div>
          )}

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
                    if (errors.categoryId) setErrors((current) => ({ ...current, categoryId: undefined }))
                  }}
                  aria-invalid={errors.categoryId ? 'true' : undefined}
                  aria-describedby={errors.categoryId ? 'tx-category-error' : undefined}
                >
                  {categoryOptions.length === 0 && <option value="">No categories available</option>}
                  {categoryOptions.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                      {category.archived ? ' (archived)' : ''}
                    </option>
                  ))}
                </Select>
                {errors.categoryId && <FieldError id="tx-category-error">{errors.categoryId}</FieldError>}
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
                  if (errors.accountId) setErrors((current) => ({ ...current, accountId: undefined }))
                  if (isTransfer && event.target.value === toAccountId) {
                    setToAccountId('')
                  }
                }}
                aria-invalid={errors.accountId ? 'true' : undefined}
                aria-describedby={errors.accountId ? 'tx-account-error' : 'tx-account-hint'}
              >
                {accountOptions.length === 0 && <option value="">No accounts</option>}
                {accountOptions.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                    {account.archived ? ' (archived)' : ''}
                  </option>
                ))}
              </Select>
              {errors.accountId ? (
                <FieldError id="tx-account-error">{errors.accountId}</FieldError>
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
                    if (errors.toAccountId) setErrors((current) => ({ ...current, toAccountId: undefined }))
                  }}
                  aria-invalid={errors.toAccountId ? 'true' : undefined}
                  aria-describedby={errors.toAccountId ? 'tx-to-account-error' : 'tx-to-account-hint'}
                >
                  <option value="">Choose an account</option>
                  {accountOptions
                    .filter((account) => account.id !== accountId)
                    .map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                        {account.archived ? ' (archived)' : ''}
                      </option>
                    ))}
                </Select>
                {errors.toAccountId ? (
                  <FieldError id="tx-to-account-error">{errors.toAccountId}</FieldError>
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
              maxLength={80}
              placeholder={
                isTransfer
                  ? 'e.g. Card payment'
                  : isIncome
                    ? 'e.g. Monthly salary'
                    : 'e.g. Weekend market run'
              }
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className="field-input"
            />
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
                <CategoryGlyph
                  icon={currentCategory?.icon}
                  kind={transaction.type}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate text-[0.8125rem] font-bold">
                    {transaction.note || currentCategory?.name || 'Transfer'}
                  </p>
                  <p className="text-[0.6875rem] text-ink-soft">
                    {transaction.type === 'transfer'
                      ? `${accountName(activeSpace, transaction.accountId)} → ${accountName(activeSpace, transaction.toAccountId)}`
                      : `${currentCategory?.name ?? 'Uncategorized'} · ${accountName(activeSpace, transaction.accountId)}`}
                  </p>
                </div>
              </div>
              <Button variant="danger-soft" size="sm" onClick={() => setConfirmDelete(true)}>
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
          description={`“${transaction.note || currentCategory?.name || 'Transfer'}” (${formatMoney(transaction.amount, currency)}) will be removed. Account balances and monthly summaries will update to match.`}
          confirmLabel="Delete transaction"
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => {
            deleteTransaction(activeSpace.id, transaction.id)
            setConfirmDelete(false)
            pushToast('Transaction deleted. Balances and summaries were updated.', 'info')
            onClose()
          }}
        >
          <div className="rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.8125rem] leading-5 text-ink-soft">
            This removes the entry dated {formatDate(transaction.date, 'long')}. It cannot be undone.
          </div>
        </ConfirmDialog>
      )}
    </>
  )
}
