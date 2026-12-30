import { Archive, ArchiveRestore, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  createAccount,
  deleteAccount,
  setAccountArchived,
  updateAccount,
  type Account,
  type Space,
} from '@/lib/api'
import { ACCOUNT_TYPES, ACCOUNT_TYPE_LABEL } from '@/lib/catalog'
import {
  currencySymbol,
  formatAmountInput,
  formatMoney,
  parseAmount,
  pluralize,
} from '@/lib/format'
import { AccountGlyph } from '@/components/ui/glyphs'
import { Button, ConfirmDialog, FieldError, Modal } from '@/components/ui/controls'
import type { AccountType as UiAccountType } from '@/lib/ui-types'
import { cn } from '@/lib/cn'
import { useLiveWorkspace } from '@/features/workspace/workspace-context'
import {
  apiAccountType,
  apiErrorToFields,
  currencyOf,
  uiAccountType,
} from '@/features/workspace/data'
import { errorBanner } from '@/components/ui/error-banner'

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
