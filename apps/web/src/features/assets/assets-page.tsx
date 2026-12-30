import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Gem, Pencil, Plus, Scale, ShieldCheck, Trash2, WalletCards } from 'lucide-react'
import { ASSET_CLASSES, ASSET_CLASS_MAP } from '@/lib/catalog'
import { formatDate, formatMoney, formatPercent, pluralize } from '@/lib/format'
import { AssetGlyph } from '@/components/ui/glyphs'
import { PageHeader } from '@/components/layout/page-header'
import { Button, ConfirmDialog, IconButton } from '@/components/ui/controls'
import { ApiError, deleteAsset, type Asset } from '@/lib/api'
import { useLiveWorkspace } from '@/features/workspace/workspace-context'
import { LiveAssetModal } from './asset-modal'
import {
  accountNameOf,
  assetsSortedNewest,
  currencyOf,
  groupAssetsByClass,
  useLiveAccounts,
  useLiveAssets,
} from '@/features/workspace/data'

type ModalState = { mode: 'new' } | { mode: 'edit'; assetId: string } | null

function quantityLabel(asset: Asset): string | null {
  const quantity = asset.quantity?.trim()
  const unit = asset.unit?.trim()
  if (quantity && unit) return `${quantity} ${unit}`
  if (quantity) return quantity
  if (unit) return `1 ${unit}`
  return null
}

export function LiveAssetsPage() {
  const { activeSpace } = useLiveWorkspace()
  const queryClient = useQueryClient()
  const spaceId = activeSpace?.id
  const assetsQuery = useLiveAssets(spaceId)
  const accountsQuery = useLiveAccounts(spaceId)

  const [modal, setModal] = useState<ModalState>(null)
  const [deleting, setDeleting] = useState<Asset | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Assets — Orrery'
    return () => {
      document.title = 'Orrery — Personal finance in motion'
    }
  }, [])

  const currency = currencyOf(activeSpace)
  const assets = useMemo(
    () => assetsSortedNewest(assetsQuery.data?.assets ?? []),
    [assetsQuery.data],
  )
  const accounts = useMemo(() => accountsQuery.data?.accounts ?? [], [accountsQuery.data])
  const allocations = useMemo(() => groupAssetsByClass(assets), [assets])
  const total = assets.reduce((sum, asset) => sum + asset.purchase_price_minor, 0)
  const editingAsset =
    modal?.mode === 'edit' ? assets.find((asset) => asset.id === modal.assetId) : undefined
  const onboardingComplete = Boolean(activeSpace?.onboarding_complete)

  async function handleDelete() {
    if (!spaceId || !deleting) return
    setError(null)
    setBusyId(deleting.id)
    try {
      await deleteAsset(spaceId, deleting.id)
      setDeleting(null)
      await queryClient.invalidateQueries({ queryKey: ['live'] })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete this purchase.')
      setDeleting(null)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div>
      <PageHeader
        title="Assets"
        description="Track owned assets and their purchase values as part of your net worth."
        actions={
          onboardingComplete ? (
            <Button variant="primary" onClick={() => setModal({ mode: 'new' })}>
              <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
              Add asset
            </Button>
          ) : undefined
        }
      />

      {activeSpace && !activeSpace.onboarding_complete && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-panel border border-neutral-950 bg-neutral-900 p-4 text-white shadow-panel">
          <p className="text-sm">Finish onboarding for {activeSpace.name} before recording assets.</p>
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

      {assetsQuery.isPending ? (
        <section className="rounded-panel border border-line bg-surface p-6 text-sm text-ink-soft shadow-panel">
          Loading assets…
        </section>
      ) : assetsQuery.error ? (
        <section role="alert" className="rounded-panel border border-neutral-950/20 bg-danger-50 p-6 text-sm font-semibold text-danger-700 shadow-panel">
          {assetsQuery.error instanceof ApiError ? assetsQuery.error.message : 'Could not load assets.'}
        </section>
      ) : assets.length === 0 ? (
        <section className="rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center">
            <div>
              <span className="flex size-11 items-center justify-center rounded-control border border-white/25 bg-neutral-900 text-white">
                <Gem className="size-5" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-balance font-display text-[1.6rem] font-bold leading-tight tracking-[-0.035em] sm:text-[1.9rem]">
                Keep sight of what you own.
              </h2>
              <p className="mt-2 max-w-xl text-[0.8125rem] leading-5 text-ink-soft">
                Record a purchase at its total price. Orrery adds it to assets and net worth.
                Pay from a tracked account and that balance drops too; it is not an expense.
              </p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {ASSET_CLASSES.map((item) => (
                  <span
                    key={item.value}
                    className="inline-flex items-center gap-1.5 rounded-[0.3rem] border border-line bg-surface-soft py-1 pl-1 pr-2.5 text-[0.6875rem] font-semibold text-ink-soft"
                  >
                    <AssetGlyph assetClass={item.value} size="sm" className="size-6" />
                    {item.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-panel border border-line bg-surface-soft p-4 sm:p-5">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-control border border-neutral-700/15 bg-neutral-200 text-neutral-900">
                  <Scale className="size-4" aria-hidden="true" />
                </span>
                <h3 className="font-display text-[1.05rem] font-bold leading-tight tracking-[-0.025em]">
                  Cost basis, kept honest
                </h3>
              </div>
              <ul className="mt-3 space-y-2.5 border-t border-line pt-3 text-[0.8125rem] leading-5 text-ink-soft">
                <li className="flex gap-2.5">
                  <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-[1px] bg-neutral-700" />
                  Totals and allocation are based on purchase price.
                </li>
                <li className="flex gap-2.5">
                  <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-[1px] bg-neutral-700" />
                  No live prices, gain and loss, or invented valuations.
                </li>
                <li className="flex gap-2.5">
                  <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-[1px] bg-neutral-700" />
                  Paying from an account swaps cash for an asset, so net worth holds.
                </li>
              </ul>
            </div>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <section
            aria-labelledby="assets-total-heading"
            className="rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-6 xl:col-span-8"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 id="assets-total-heading" className="text-[0.6875rem] font-bold uppercase tracking-[0.16em] text-ink-faint">
                  Total assets
                </h2>
                <p className="figure mt-2 break-words text-[2.3rem] leading-[0.95] text-ink sm:text-[2.7rem]">
                  {formatMoney(total, currency)}
                </p>
              </div>
            </div>
            <p className="mt-2.5 max-w-2xl text-[0.8125rem] leading-5 text-ink-soft">
              Prices paid, not estimates of what these assets could sell for today.
              {assets.length > 0
                ? ` ${assets.length} ${pluralize(assets.length, 'purchase')} across ${allocations.length} ${pluralize(allocations.length, 'class', 'classes')}.`
                : ''}
            </p>

            <div
              className="mt-4 flex h-2.5 gap-px overflow-hidden rounded-[2px] bg-surface-muted"
              role="img"
              aria-label={`Asset allocation: ${allocations
                .map((group) => `${ASSET_CLASS_MAP[group.key].label} ${formatPercent(group.share)}`)
                .join(', ')}`}
            >
              {allocations.map((group) => (
                <span
                  key={group.key}
                  className="block h-full"
                  style={{
                    width: `${group.share}%`,
                    backgroundColor: ASSET_CLASS_MAP[group.key].fill,
                  }}
                />
              ))}
            </div>

            <ul className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              {allocations.map((group) => {
                const meta = ASSET_CLASS_MAP[group.key]
                return (
                  <li key={group.key} className="flex items-start gap-2.5">
                    <AssetGlyph assetClass={group.key} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="text-[0.8125rem] font-bold" style={{ color: meta.ink }}>
                          {meta.label}{' '}
                          <span className="font-medium tabular-nums text-ink-faint">
                            {formatPercent(group.share)}
                          </span>
                        </p>
                        <p className="shrink-0 text-[0.8125rem] font-bold tabular-nums text-ink">
                          {formatMoney(group.total, currency)}
                        </p>
                      </div>
                      <p className="mt-0.5 text-[0.6875rem] leading-4 text-ink-soft">
                        {group.items.length} {pluralize(group.items.length, 'purchase')} ·{' '}
                        {group.items.map((item) => formatDate(item.purchase_date, 'short')).join(', ')}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>

          <section className="on-dark relative isolate flex flex-col overflow-hidden rounded-panel border border-neutral-950/50 bg-neutral-900 p-5 text-white shadow-panel xl:col-span-4">
            <div aria-hidden="true" className="panel-rules" />
            <div className="relative z-10">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="size-4 shrink-0 text-white" aria-hidden="true" />
                <h2 className="font-display text-[1.1rem] font-bold leading-tight tracking-[-0.025em]">
                  Cost basis, kept honest
                </h2>
              </div>
              <p className="mt-2 text-[0.8125rem] leading-5 text-white/65">
                What you paid, with speculation left out.
              </p>
              <ul className="mt-4 space-y-3 border-t border-white/10 pt-4 text-xs leading-5 text-white/75">
                <li className="flex gap-2.5">
                  <WalletCards className="mt-0.5 size-3.5 shrink-0 text-white" aria-hidden="true" />
                  Paid from an account? It drops by the purchase price; net worth stays the same.
                </li>
                <li className="flex gap-2.5">
                  <Pencil className="mt-0.5 size-3.5 shrink-0 text-white" aria-hidden="true" />
                  Editing or deleting updates totals and any linked balance together.
                </li>
                <li className="flex gap-2.5">
                  <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-white" aria-hidden="true" />
                  No market value, live prices, or gain and loss.
                </li>
              </ul>
            </div>
          </section>

          <section
            aria-labelledby="purchase-log-heading"
            className="overflow-hidden rounded-panel border border-line bg-surface shadow-panel xl:col-span-12"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
              <h2
                id="purchase-log-heading"
                className="font-display text-[1.05rem] font-bold leading-tight tracking-[-0.025em]"
              >
                Purchase log
              </h2>
              <p className="text-[0.6875rem] text-ink-soft">
                {assets.length} {pluralize(assets.length, 'purchase')} · newest first
              </p>
            </div>

            <div className="hidden grid-cols-[minmax(0,1.5fr)_minmax(0,0.75fr)_minmax(0,0.85fr)_minmax(0,0.8fr)_5rem] gap-4 border-b border-line bg-surface-soft px-5 py-2 text-[0.625rem] font-bold uppercase tracking-[0.12em] text-ink-faint lg:grid">
              <span>Purchase</span>
              <span>Bought</span>
              <span>Paid from</span>
              <span className="text-right">Purchase price</span>
              <span className="sr-only">Actions</span>
            </div>

            <ul className="divide-y divide-line/80">
              {assets.map((asset) => {
                const meta = ASSET_CLASS_MAP[asset.class]
                const qty = quantityLabel(asset)
                const paidFrom = asset.source_account_id
                  ? accountNameOf(accounts, asset.source_account_id)
                  : null
                return (
                  <li
                    key={asset.id}
                    className="grid grid-cols-1 gap-2.5 px-4 py-3 sm:grid-cols-2 sm:gap-x-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,0.75fr)_minmax(0,0.85fr)_minmax(0,0.8fr)_5rem] lg:items-center lg:px-5"
                  >
                    <div className="flex min-w-0 items-start gap-3 sm:col-span-2 lg:col-span-1 lg:items-center">
                      <AssetGlyph assetClass={asset.class} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-[0.8125rem] font-bold text-ink">
                          {asset.name}
                        </p>
                        <p className="mt-0.5 truncate text-[0.6875rem] leading-4 text-ink-soft">
                          <span style={{ color: meta.ink }} className="font-semibold">
                            {meta.label}
                          </span>
                          {qty ? ` · ${qty}` : ''}
                          {asset.note ? ` · ${asset.note}` : ''}
                        </p>
                      </div>
                    </div>

                    <div>
                      <p className="text-[0.625rem] font-bold uppercase tracking-[0.1em] text-ink-faint lg:hidden">
                        Bought
                      </p>
                      <p className="mt-0.5 text-[0.8125rem] text-ink lg:mt-0">{formatDate(asset.purchase_date, 'long')}</p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[0.625rem] font-bold uppercase tracking-[0.1em] text-ink-faint lg:hidden">
                        Paid from
                      </p>
                      <p
                        className={`mt-0.5 truncate text-[0.8125rem] lg:mt-0 ${paidFrom ? 'text-ink' : 'text-ink-faint'}`}
                        title={paidFrom ?? undefined}
                      >
                        {paidFrom ?? 'No linked account'}
                      </p>
                    </div>

                    <div className="sm:text-right">
                      <p className="text-[0.625rem] font-bold uppercase tracking-[0.1em] text-ink-faint lg:hidden">
                        Purchase price
                      </p>
                      <p className="mt-0.5 text-[0.8125rem] font-bold tabular-nums text-ink lg:mt-0">
                        {formatMoney(asset.purchase_price_minor, currency)}
                      </p>
                    </div>

                    <div className="flex items-center justify-end gap-1 border-t border-line/70 pt-2 sm:col-span-2 lg:col-span-1 lg:border-t-0 lg:pt-0">
                      <IconButton
                        label={`Edit ${asset.name}`}
                        size="sm"
                        disabled={busyId === asset.id}
                        onClick={() => setModal({ mode: 'edit', assetId: asset.id })}
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                      </IconButton>
                      <IconButton
                        label={`Delete ${asset.name}`}
                        size="sm"
                        disabled={busyId === asset.id}
                        className="hover:border-danger-100 hover:bg-danger-50 hover:text-danger-700"
                        onClick={() => setDeleting(asset)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </IconButton>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>
      )}

      {modal && (
        <LiveAssetModal
          key={modal.mode === 'edit' ? modal.assetId : 'new'}
          asset={editingAsset}
          onClose={() => setModal(null)}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.name}?`}
          description={
            deleting.source_account_id
              ? `“${deleting.name}” (purchase price ${formatMoney(deleting.purchase_price_minor, currency)}) will be removed. ${accountNameOf(accounts, deleting.source_account_id)} will be credited ${formatMoney(deleting.purchase_price_minor, currency)}, so net worth stays the same.`
              : `“${deleting.name}” (purchase price ${formatMoney(deleting.purchase_price_minor, currency)}) will be removed from assets in ${activeSpace?.name ?? 'this space'}. No account balance changes.`
          }
          confirmLabel="Delete purchase"
          onClose={() => setDeleting(null)}
          onConfirm={() => void handleDelete()}
        >
          <div className="rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.8125rem] leading-5 text-ink-soft">
            This cannot be undone. Asset totals, allocation, net worth, and any linked account
            update immediately.
          </div>
        </ConfirmDialog>
      )}
    </div>
  )
}
