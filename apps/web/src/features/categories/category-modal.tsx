import { Archive } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  ApiError,
  createCategory,
  deleteCategory,
  setCategoryArchived,
  updateCategory,
  type Category,
  type CategoryKind,
  type Space,
} from '@/lib/api'
import { pluralize } from '@/lib/format'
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
import { apiErrorToFields, categoryIcon } from '@/features/workspace/data'
import { errorBanner } from '@/components/ui/error-banner'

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
  const isEditing = Boolean(category)

  const [kind, setKind] = useState<CategoryKind>(category?.kind ?? initialKind)
  const [name, setName] = useState(category?.name ?? '')
  const [nameError, setNameError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const usage = category?.transaction_count ?? 0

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
