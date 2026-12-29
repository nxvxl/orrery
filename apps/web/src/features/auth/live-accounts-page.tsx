import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Archive, ArchiveRestore, Pencil, Plus, ShieldCheck, Trash2, WalletCards } from 'lucide-react'
import { ACCOUNT_TYPE_LABEL, ACCOUNT_TYPE_TONES } from '@/mockup/catalog'
import { formatMoney, pluralize } from '@/mockup/format'
import { AccountGlyph } from '@/mockup/components/glyphs'
import { PageHeader } from '@/mockup/components/page-header'
import { Button, ConfirmDialog, IconButton, Pill } from '@/mockup/components/ui'
import { ApiError, deleteAccount, setAccountArchived, type Account } from '@/lib/api'
import { cn } from '@/lib/cn'
import { useLiveWorkspace } from './live-workspace-context'
import { LiveAccountModal } from './live-modals'
import {
  currencyOf,
  uiAccountType,
  useLiveAccounts,
  useLiveAllTransactions,
  useLiveAssets,
} from './live-data'

type ModalState = { mode: 'new' } | { mode: 'edit'; accountId: string } | null

export function LiveAccountsPage() {
  const { activeSpace } = useLiveWorkspace()
  const queryClient = useQueryClient()
  const spaceId = activeSpace?.id
  const accountsQuery = useLiveAccounts(spaceId)
  const transactionsQuery = useLiveAllTransactions(spaceId)
  const assetsQuery = useLiveAssets(spaceId)

  const [modal, setModal] = useState<ModalState>(null)
  const [deleting, setDeleting] = useState<Account | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Accounts — Orrery'
    return () => {
      document.title = 'Orrery — Personal finance in motion'
    }
  }, [])

  const currency = currencyOf(activeSpace)
  const accounts = useMemo(() => accountsQuery.data?.accounts ?? [], [accountsQuery.data])
  const transactions = useMemo(() => transactionsQuery.data ?? [], [transactionsQuery.data])
  const assets = useMemo(() => assetsQuery.data?.assets ?? [], [assetsQuery.data])

  const rows = useMemo(
    () =>
      accounts.map((account) => {
        const fromTransactions = transactions.filter(
          (transaction) =>
            transaction.source_account_id === account.id ||
            transaction.target_account_id === account.id,
        ).length
        const fromAssets = assets.filter((asset) => asset.source_account_id === account.id).length
        return {
          account,
          balance: account.current_balance_minor,
          activityCount: fromTransactions + fromAssets,
        }
      }),
    [accounts, assets, transactions],
  )

  const activeRows = rows.filter((row) => !row.account.archived_at)
  const archivedRows = rows.filter((row) => row.account.archived_at)
  const editingAccount =
    modal?.mode === 'edit' ? accounts.find((account) => account.id === modal.accountId) : undefined
  const editingRow = editingAccount
    ? rows.find((row) => row.account.id === editingAccount.id)
    : undefined

  const positiveRows = rows
    .filter((row) => row.balance > 0)
    .sort((a, b) => b.balance - a.balance)
  const positiveTotal = positiveRows.reduce((sum, row) => sum + row.balance, 0)

  const mixColors = new Map<string, string>()
  const seenTypes = new Map<string, number>()
  for (const row of positiveRows) {
    const type = uiAccountType(row.account.type)
    const occurrence = seenTypes.get(type) ?? 0
    seenTypes.set(type, occurrence + 1)
    const fills = ACCOUNT_TYPE_TONES[type].fills
    mixColors.set(row.account.id, fills[occurrence % fills.length])
  }

  const onboardingComplete = Boolean(activeSpace?.onboarding_complete)

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['live'] })
  }

  async function handleArchive(account: Account) {
    if (!spaceId) return
    setError(null)
    setBusyId(account.id)
    try {
      await setAccountArchived(spaceId, account.id, !account.archived_at)
      await refresh()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update this account.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete() {
    if (!spaceId || !deleting) return
    setError(null)
    setBusyId(deleting.id)
    try {
      await deleteAccount(spaceId, deleting.id)
      setDeleting(null)
      await refresh()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete this account.')
      setDeleting(null)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div>
      <PageHeader
        title="Accounts"
        description="Manage your accounts and monitor balances calculated from recorded transactions."
        actions={
          onboardingComplete ? (
            <Button variant="primary" onClick={() => setModal({ mode: 'new' })}>
              <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
              Add account
            </Button>
          ) : undefined
        }
      />

      {activeSpace && !activeSpace.onboarding_complete && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-panel border border-neutral-950 bg-neutral-900 p-4 text-white shadow-panel">
          <p className="text-sm">Finish onboarding for {activeSpace.name} before adding accounts.</p>
          <Link to={`/onboarding?space=${activeSpace.id}`} className="rounded-control bg-white px-3 py-2 text-xs font-bold text-neutral-950">
            Continue setup
          </Link>
        </div>
      )}

      {error && (
        <div role="alert" className="mb-4 rounded-control border border-neutral-950/20 bg-danger-50 px-4 py-3 text-sm font-semibold text-danger-700">
          {error}
        </div>
      )}

      {accountsQuery.isPending ? (
        <section className="rounded-panel border border-line bg-surface p-6 text-sm text-ink-soft shadow-panel">
          Loading accounts…
        </section>
      ) : accountsQuery.error ? (
        <section role="alert" className="rounded-panel border border-neutral-950/20 bg-danger-50 p-6 text-sm font-semibold text-danger-700 shadow-panel">
          {accountsQuery.error instanceof ApiError ? accountsQuery.error.message : 'Could not load accounts.'}
        </section>
      ) : rows.length === 0 ? (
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

            {activeRows.length === 0 ? (
              <p className="px-4 py-5 text-[0.8125rem] leading-5 text-ink-soft sm:px-5">
                No active accounts. Unarchive one below or add a new account.
              </p>
            ) : (
              <ul className="divide-y divide-line/80">
                {activeRows.map((row) => (
                  <AccountRow
                    key={row.account.id}
                    account={row.account}
                    balance={row.balance}
                    activityCount={row.activityCount}
                    currency={currency}
                    busy={busyId === row.account.id}
                    onEdit={() => setModal({ mode: 'edit', accountId: row.account.id })}
                    onArchive={() => void handleArchive(row.account)}
                    onDelete={() => setDeleting(row.account)}
                  />
                ))}
              </ul>
            )}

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
                      busy={busyId === row.account.id}
                      onEdit={() => setModal({ mode: 'edit', accountId: row.account.id })}
                      onArchive={() => void handleArchive(row.account)}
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
                  {formatMoney(accountsQuery.data?.total_balance_minor ?? 0, currency)}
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
        <LiveAccountModal
          key={modal.mode === 'edit' ? modal.accountId : 'new'}
          account={editingAccount}
          activityCount={editingRow?.activityCount ?? 0}
          onClose={() => setModal(null)}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.name}?`}
          description={`“${deleting.name}” (${ACCOUNT_TYPE_LABEL[uiAccountType(deleting.type)]}) has no recorded activity and will be removed from ${activeSpace?.name ?? 'this space'}.`}
          confirmLabel="Delete account"
          onClose={() => setDeleting(null)}
          onConfirm={() => void handleDelete()}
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
  busy,
  onEdit,
  onArchive,
  onDelete,
}: {
  account: Account
  balance: number
  activityCount: number
  currency: string
  busy: boolean
  onEdit: () => void
  onArchive: () => void
  onDelete: () => void
}) {
  const archived = Boolean(account.archived_at)
  const type = uiAccountType(account.type)
  const activityLabel =
    activityCount === 0
      ? 'No activity yet'
      : `${activityCount} ${pluralize(activityCount, 'entry', 'entries')}`

  return (
    <li className={cn('flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-3 sm:px-5', archived && 'bg-surface-soft/50')}>
      <button
        type="button"
        onClick={onEdit}
        className="group grid min-h-11 w-full min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 text-left"
      >
        <AccountGlyph type={type} className={archived ? 'opacity-75' : undefined} />
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="truncate text-[0.8125rem] font-bold text-ink">
              {account.name}
            </span>
            {archived && <Pill tone="neutral">Archived</Pill>}
            {type === 'credit' && <Pill tone="negative">Card</Pill>}
          </span>
          <span className="mt-0.5 block text-[0.6875rem] leading-4 text-ink-soft sm:truncate">
            {ACCOUNT_TYPE_LABEL[type]} · Opening {formatMoney(account.opening_balance_minor, currency)} ·{' '}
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
        <IconButton label={`Edit ${account.name}`} size="sm" disabled={busy} onClick={onEdit}>
          <Pencil className="size-4" aria-hidden="true" />
        </IconButton>
        <IconButton
          label={archived ? `Unarchive ${account.name}` : `Archive ${account.name}`}
          size="sm"
          disabled={busy}
          onClick={onArchive}
        >
          {archived ? (
            <ArchiveRestore className="size-4" aria-hidden="true" />
          ) : (
            <Archive className="size-4" aria-hidden="true" />
          )}
        </IconButton>
        {activityCount === 0 && (
          <IconButton label={`Delete ${account.name}`} tone="danger" size="sm" disabled={busy} onClick={onDelete}>
            <Trash2 className="size-4" aria-hidden="true" />
          </IconButton>
        )}
      </div>
    </li>
  )
}
