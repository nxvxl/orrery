import { Info, Trash2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  createAsset,
  deleteAsset,
  updateAsset,
  type Asset,
  type AssetClass,
  type Space,
} from '@/lib/api'
import { todayInTimeZone } from '@orrery/api-client'
import { ASSET_CLASSES, ASSET_CLASS_MAP } from '@/lib/catalog'
import { currencySymbol, formatAmountInput, formatMoney, parseAmount } from '@/lib/format'
import { AssetGlyph } from '@/components/ui/glyphs'
import { Button, ConfirmDialog, FieldError, Modal, Select } from '@/components/ui/controls'
import { cn } from '@/lib/cn'
import { useLiveWorkspace } from '@/features/workspace/workspace-context'
import {
  accountNameOf,
  apiErrorToFields,
  currencyOf,
  useLiveAccounts,
} from '@/features/workspace/data'
import { errorBanner } from '@/components/ui/error-banner'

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
  const today = todayInTimeZone(space.timezone)
  const [date, setDate] = useState(asset?.purchase_date ?? today)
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
                max={today}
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
