import {
  Archive,
  ArchiveRestore,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  WalletCards,
} from 'lucide-react'
import { useState } from 'react'
import { ACCOUNT_TYPE_LABEL, ACCOUNT_TYPE_TONES } from '../catalog'
import { formatMoney, pluralize } from '../format'
import { accountBalanceRows, spaceTotals } from '../selectors'
import { useMockup } from '../use-mockup'
import type { Account } from '../types'
import { AccountGlyph } from '../components/glyphs'
import { AccountModal } from '../components/account-modal'
import { PageHeader } from '../components/page-header'
import { Button, ConfirmDialog, IconButton, Pill } from '../components/ui'
import { cn } from '@/lib/cn'

type ModalState = { mode: 'new' } | { mode: 'edit'; accountId: string } | null

export function AccountsPage() {
  const { activeSpace, setAccountArchived, deleteAccount, pushToast } = useMockup()
  const [modal, setModal] = useState<ModalState>(null)
  const [deleting, setDeleting] = useState<Account | null>(null)

  const currency = activeSpace.currency
  const totals = spaceTotals(activeSpace)
  const rows = accountBalanceRows(activeSpace)
  const activeRows = rows.filter((row) => !row.account.archived)
  const archivedRows = rows.filter((row) => row.account.archived)
  const editingAccount =
    modal?.mode === 'edit'
      ? activeSpace.accounts.find((account) => account.id === modal.accountId)
      : undefined

  const positiveRows = rows
    .filter((row) => row.balance > 0)
    .sort((a, b) => b.balance - a.balance)
  const positiveTotal = positiveRows.reduce((sum, row) => sum + row.balance, 0)

  // Each account type keeps its ink family; repeated types alternate within it.
  const mixColors = new Map<string, string>()
  const seenTypes = new Map<string, number>()
  for (const row of positiveRows) {
    const occurrence = seenTypes.get(row.account.type) ?? 0
    seenTypes.set(row.account.type, occurrence + 1)
    const fills = ACCOUNT_TYPE_TONES[row.account.type].fills
    mixColors.set(row.account.id, fills[occurrence % fills.length])
  }

  return (
    <div>
      <PageHeader
        title="Accounts"
        description={
          <>
            <span className="font-semibold text-ink">{activeSpace.name}</span> · balances follow every entry
          </>
        }
        actions={
          <Button variant="primary" onClick={() => setModal({ mode: 'new' })}>
            <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
            Add account
          </Button>
        }
      />

      {rows.length === 0 ? (
        <section className="rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-6">
          <div className="flex items-start gap-4">
            <span className="hidden size-11 shrink-0 items-center justify-center rounded-control border border-white/25 bg-neutral-900 text-white sm:flex">
              <WalletCards className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-balance font-display text-[1.55rem] font-bold leading-tight tracking-[-0.035em] sm:text-[1.8rem]">
                Add a place for your money.
              </h2>
              <p className="mt-2 max-w-xl text-[0.8125rem] leading-5 text-ink-soft">
                Bank, e-wallet, cash, or card. Each needs only a name, a type, and its opening
                balance.
              </p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {(['bank', 'ewallet', 'cash', 'credit'] as const).map((type) => (
                  <span
                    key={type}
                    className="inline-flex items-center gap-1.5 rounded-[0.3rem] border border-line bg-surface-soft py-1 pl-1 pr-2.5 text-[0.6875rem] font-semibold text-ink-soft"
                  >
                    <AccountGlyph type={type} size="sm" className="size-6" />
                    {ACCOUNT_TYPE_LABEL[type]}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <section
            aria-label="Account list"
            className="self-start overflow-hidden rounded-panel border border-line bg-surface shadow-panel xl:col-span-8"
          >
            <div className="flex flex-wrap items-end justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
              <div>
                <h2 className="font-display text-[1.05rem] font-bold leading-tight tracking-[-0.025em]">
                  Your accounts
                </h2>
                <p className="mt-0.5 text-[0.6875rem] text-ink-soft">
                  {activeRows.length} active
                  {archivedRows.length > 0 ? ` · ${archivedRows.length} archived` : ''}
                </p>
              </div>
              <p className="text-[0.6875rem] text-ink-faint">Archived accounts still count toward totals</p>
            </div>

            <ul className="divide-y divide-line/80">
              {activeRows.map((row) => (
                <AccountRow
                  key={row.account.id}
                  account={row.account}
                  balance={row.balance}
                  activityCount={row.activityCount}
                  currency={currency}
                  onEdit={() => setModal({ mode: 'edit', accountId: row.account.id })}
                  onArchive={() => {
                    setAccountArchived(activeSpace.id, row.account.id, true)
                    pushToast(`${row.account.name} archived. It still counts toward totals.`, 'info')
                  }}
                  onDelete={() => setDeleting(row.account)}
                />
              ))}
            </ul>

            {archivedRows.length > 0 && (
              <>
                <div className="flex items-center gap-2.5 border-y border-line bg-surface-soft px-4 py-2 sm:px-5">
                  <Archive className="size-3.5 text-ink-faint" aria-hidden="true" />
                  <h3 className="text-[0.625rem] font-bold uppercase tracking-[0.12em] text-ink-soft">
                    Archived
                  </h3>
                </div>
                <ul className="divide-y divide-line/80">
                  {archivedRows.map((row) => (
                    <AccountRow
                      key={row.account.id}
                      account={row.account}
                      balance={row.balance}
                      activityCount={row.activityCount}
                      currency={currency}
                      onEdit={() => setModal({ mode: 'edit', accountId: row.account.id })}
                      onArchive={() => {
                        setAccountArchived(activeSpace.id, row.account.id, false)
                        pushToast(`${row.account.name} restored to active accounts.`)
                      }}
                      onDelete={() => setDeleting(row.account)}
                    />
                  ))}
                </ul>
              </>
            )}
          </section>

          <div className="flex flex-col gap-4 xl:col-span-4">
            <section
              aria-labelledby="account-total-heading"
              className="on-dark relative isolate overflow-hidden rounded-panel border border-neutral-950/50 bg-neutral-900 p-5 text-white shadow-panel"
            >
              <div aria-hidden="true" className="panel-rules" />
              <div className="relative z-10">
                <h2 id="account-total-heading" className="text-[0.6875rem] font-bold uppercase tracking-[0.16em] text-white/65">
                  Total across accounts
                </h2>
                <p className="figure mt-2 break-words text-[2.1rem] leading-none text-white sm:text-[2.3rem]">
                  {formatMoney(totals.accountsTotal, currency)}
                </p>
                <p className="mt-2.5 text-[0.6875rem] leading-4 text-white/60">
                  Opening balances plus every entry. Card debt counts against the total.
                </p>

                {positiveRows.length > 0 && (
                  <>
                    <div
                      className="mt-4 flex h-2 gap-px overflow-hidden rounded-[2px] bg-white/10"
                      role="img"
                      aria-label={`Share of positive account balances: ${positiveRows
                        .map(
                          (row) =>
                            `${row.account.name} ${((row.balance / positiveTotal) * 100).toFixed(1)}%`,
                        )
                        .join(', ')}`}
                    >
                      {positiveRows.map((row) => (
                        <span
                          key={row.account.id}
                          className="block h-full"
                          style={{
                            width: `${(row.balance / positiveTotal) * 100}%`,
                            backgroundColor: mixColors.get(row.account.id),
                          }}
                        />
                      ))}
                    </div>
                    <ul className="mt-3 space-y-1.5">
                      {positiveRows.map((row) => (
                        <li key={row.account.id} className="flex items-center gap-2 text-[0.6875rem]">
                          <span
                            aria-hidden="true"
                            className="size-2 shrink-0 rounded-[1px]"
                            style={{ backgroundColor: mixColors.get(row.account.id) }}
                          />
                          <span className="min-w-0 flex-1 truncate text-white/70">
                            {row.account.name}
                          </span>
                          <span className="shrink-0 font-bold tabular-nums text-white">
                            {formatMoney(row.balance, currency)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {rows.some((row) => row.balance < 0) && (
                  <p className="mt-3 border-t border-white/10 pt-2.5 text-[0.6875rem] leading-4 text-white/65">
                    Negative balances:{' '}
                    {rows
                      .filter((row) => row.balance < 0)
                      .map((row, index) => (
                        <span key={row.account.id}>
                          {index > 0 ? ' · ' : ''}
                          <span className="font-semibold text-expense-bright">
                            {row.account.name} {formatMoney(row.balance, currency)}
                          </span>
                        </span>
                      ))}
                    . These are money owed and lower the total.
                  </p>
                )}
              </div>
            </section>

            <section
              aria-labelledby="balance-rules-heading"
              className="rounded-panel border border-line bg-surface p-5 shadow-panel"
            >
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-control border border-neutral-600/20 bg-neutral-100 text-neutral-700">
                  <ShieldCheck className="size-4" aria-hidden="true" />
                </span>
                <h2
                  id="balance-rules-heading"
                  className="font-display text-[1.05rem] font-bold leading-tight tracking-[-0.025em]"
                >
                  How balances move
                </h2>
              </div>
              <ul className="mt-3 space-y-2.5 border-t border-line pt-3 text-[0.8125rem] leading-5 text-ink-soft">
                <li className="flex gap-2.5">
                  <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-[1px] bg-income" />
                  Income adds to the account it arrives in.
                </li>
                <li className="flex gap-2.5">
                  <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-[1px] bg-expense" />
                  Expenses, transfers out, and asset purchases reduce the paying account.
                </li>
                <li className="flex gap-2.5">
                  <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-[1px] bg-transfer" />
                  Transfers credit the receiver; the total stays the same.
                </li>
              </ul>
            </section>
          </div>
        </div>
      )}

      {modal && (
        <AccountModal
          key={modal.mode === 'edit' ? modal.accountId : 'new'}
          account={editingAccount}
          onClose={() => setModal(null)}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.name}?`}
          description={`“${deleting.name}” (${ACCOUNT_TYPE_LABEL[deleting.type]}) has no recorded activity and will be removed from ${activeSpace.name}.`}
          confirmLabel="Delete account"
          onClose={() => setDeleting(null)}
          onConfirm={() => {
            const result = deleteAccount(activeSpace.id, deleting.id)
            setDeleting(null)
            if (!result.ok) {
              pushToast(result.error, 'info')
              return
            }
            pushToast(`${deleting.name} deleted.`, 'info')
          }}
        >
          <div className="rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.8125rem] leading-5 text-ink-soft">
            Deleting removes its opening balance from the total. This cannot be undone.
          </div>
        </ConfirmDialog>
      )}
    </div>
  )
}

function AccountRow({
  account,
  balance,
  activityCount,
  currency,
  onEdit,
  onArchive,
  onDelete,
}: {
  account: Account
  balance: number
  activityCount: number
  currency: string
  onEdit: () => void
  onArchive: () => void
  onDelete: () => void
}) {
  const activityLabel =
    activityCount === 0
      ? 'No activity yet'
      : `${activityCount} ${pluralize(activityCount, 'entry', 'entries')}`

  return (
    <li className={cn('flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-3 sm:px-5', account.archived && 'bg-surface-soft/50')}>
      <button
        type="button"
        onClick={onEdit}
        className="group grid min-h-11 w-full min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 text-left"
      >
        <AccountGlyph type={account.type} className={account.archived ? 'opacity-75' : undefined} />
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="truncate text-[0.8125rem] font-bold text-ink">
              {account.name}
            </span>
            {account.archived && <Pill tone="neutral">Archived</Pill>}
            {account.type === 'credit' && <Pill tone="negative">Card</Pill>}
          </span>
          <span className="mt-0.5 block text-[0.6875rem] leading-4 text-ink-soft sm:truncate">
            {ACCOUNT_TYPE_LABEL[account.type]} · Opening {formatMoney(account.opening, currency)} ·{' '}
            {activityLabel}
          </span>
        </span>
        <span
          className={cn(
            'shrink-0 text-right text-[0.8125rem] font-bold tabular-nums',
            balance < 0 ? 'text-expense' : 'text-ink',
          )}
        >
          {formatMoney(balance, currency)}
          <span className="mt-0.5 block text-[0.625rem] font-medium leading-4 text-ink-faint">
            {balance < 0 ? 'owed' : 'current'}
          </span>
        </span>
      </button>

      <div className="flex items-center justify-end gap-1 border-t border-line/70 pt-2 sm:border-t-0 sm:pt-0">
        <IconButton label={`Edit ${account.name}`} size="sm" onClick={onEdit}>
          <Pencil className="size-4" aria-hidden="true" />
        </IconButton>
        <IconButton
          label={account.archived ? `Unarchive ${account.name}` : `Archive ${account.name}`}
          size="sm"
          onClick={onArchive}
        >
          {account.archived ? (
            <ArchiveRestore className="size-4" aria-hidden="true" />
          ) : (
            <Archive className="size-4" aria-hidden="true" />
          )}
        </IconButton>
        {activityCount === 0 && (
          <IconButton label={`Delete ${account.name}`} tone="danger" size="sm" onClick={onDelete}>
            <Trash2 className="size-4" aria-hidden="true" />
          </IconButton>
        )}
      </div>
    </li>
  )
}
