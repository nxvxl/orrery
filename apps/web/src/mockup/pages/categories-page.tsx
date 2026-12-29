import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  Info,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'
import { pluralize } from '../format'
import { activeCategories, categoryUsage, sortedCategories } from '../selectors'
import { useMockup } from '../use-mockup'
import type { Category, CategoryKind } from '../types'
import { CategoryModal } from '../components/category-modal'
import { CategoryGlyph } from '../components/glyphs'
import { PageHeader } from '../components/page-header'
import { Button, ConfirmDialog, FieldError, IconButton, Modal, Pill, Select } from '../components/ui'
import { cn } from '@/lib/cn'

type ModalState = { mode: 'new'; kind: CategoryKind } | { mode: 'edit'; categoryId: string } | null

const KIND_COPY: Record<CategoryKind, { title: string; description: string }> = {
  income: {
    title: 'Income categories',
    description: 'Salary, freelance work, gifts, and more.',
  },
  expense: {
    title: 'Expense categories',
    description: 'Groceries, housing, transport, and more.',
  },
}

export function CategoriesPage() {
  const { activeSpace } = useMockup()
  const [modal, setModal] = useState<ModalState>(null)
  const [deleting, setDeleting] = useState<Category | null>(null)

  const editingCategory =
    modal?.mode === 'edit'
      ? activeSpace.categories.find((category) => category.id === modal.categoryId)
      : undefined

  const customCount = activeSpace.categories.filter((category) => !category.isDefault).length

  return (
    <div>
      <PageHeader
        title="Categories"
        description={
          <>
            <span className="font-semibold text-ink">{activeSpace.name}</span> · income and expense labels
          </>
        }
        actions={
          <Button variant="primary" onClick={() => setModal({ mode: 'new', kind: 'expense' })}>
            <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
            New category
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {(['income', 'expense'] as const).map((kind) => (
          <CategoryColumn
            key={kind}
            kind={kind}
            onAdd={() => setModal({ mode: 'new', kind })}
            onEdit={(category) => setModal({ mode: 'edit', categoryId: category.id })}
            onDelete={(category) => setDeleting(category)}
          />
        ))}
      </div>

      <div className="mt-4 flex items-start gap-2.5 rounded-panel border border-line bg-surface px-4 py-3 text-[0.6875rem] leading-4 text-ink-soft shadow-panel">
        <Info className="mt-px size-3.5 shrink-0 text-neutral-700" aria-hidden="true" />
        <div className="grid flex-1 grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-3">
          <p>
            <span className="font-bold text-ink">Rename</span> keeps linked entries.
          </p>
          <p>
            <span className="font-bold text-ink">Archive</span> keeps history and hides the label from new entries.
          </p>
          <p>
            <span className="font-bold text-ink">Delete</span> is for unused custom labels; used ones need a
            replacement. {customCount} custom here.
          </p>
        </div>
      </div>

      {modal && (
        <CategoryModal
          key={modal.mode === 'edit' ? modal.categoryId : `new-${modal.kind}`}
          category={editingCategory}
          initialKind={modal.mode === 'new' ? modal.kind : undefined}
          onClose={() => setModal(null)}
        />
      )}

      {deleting && (
        <DeleteCategoryDialog
          key={deleting.id}
          category={deleting}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  )
}

function CategoryColumn({
  kind,
  onAdd,
  onEdit,
  onDelete,
}: {
  kind: CategoryKind
  onAdd: () => void
  onEdit: (category: Category) => void
  onDelete: (category: Category) => void
}) {
  const { activeSpace, setCategoryArchived, pushToast } = useMockup()
  const ordered = sortedCategories(activeSpace, kind)
  const active = ordered.filter((category) => !category.archived)
  const archived = ordered.filter((category) => category.archived)
  const copy = KIND_COPY[kind]

  const toggleArchive = (category: Category) => {
    const nextArchived = !category.archived
    setCategoryArchived(activeSpace.id, category.id, nextArchived)
    pushToast(
      nextArchived
        ? `“${category.name}” archived. It stays on old entries and leaves new-entry pickers.`
        : `“${category.name}” restored to active categories.`,
      'info',
    )
  }

  return (
    <section
      aria-labelledby={`${kind}-categories-heading`}
      className="flex flex-col self-start overflow-hidden rounded-panel border border-line bg-surface shadow-panel"
    >
      <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
        <div className="min-w-0">
          <h2
            id={`${kind}-categories-heading`}
            className="flex items-center gap-2 font-display text-[1.05rem] font-bold leading-tight tracking-[-0.025em]"
          >
            <span
              aria-hidden="true"
              className={cn(
                'size-2 shrink-0 rounded-[2px]',
                kind === 'income' ? 'bg-income' : 'bg-expense',
              )}
            />
            {copy.title}
          </h2>
          <p className="mt-0.5 text-[0.6875rem] leading-4 text-ink-soft">{copy.description}</p>
        </div>
        <Button variant="secondary" size="sm" onClick={onAdd} className="shrink-0">
          <Plus className="size-4" aria-hidden="true" />
          Add
        </Button>
      </header>

      {active.length === 0 ? (
        <div className="px-4 py-5">
          <p className="text-[0.8125rem] leading-5 text-ink-soft">
            Every {kind} category is archived. Restore one below or add a new one.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line/75">
          {active.map((category) => (
            <CategoryRow
              key={category.id}
              category={category}
              usage={categoryUsage(activeSpace, category.id)}
              onEdit={() => onEdit(category)}
              onArchive={() => toggleArchive(category)}
              onDelete={() => onDelete(category)}
            />
          ))}
        </ul>
      )}

      {archived.length > 0 && (
        <details className="group mt-auto border-t border-line">
          <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-[0.625rem] font-bold uppercase tracking-[0.09em] text-ink-soft transition-colors hover:bg-surface-soft [&::-webkit-details-marker]:hidden">
            <span className="inline-flex items-center gap-2">
              <Archive className="size-3.5" aria-hidden="true" />
              Archived ({archived.length}) · hidden from new entries
            </span>
            <ChevronDown
              className="size-4 shrink-0 transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <ul className="divide-y divide-line/70 border-t border-line/70 bg-surface-soft/45">
            {archived.map((category) => (
              <CategoryRow
                key={category.id}
                category={category}
                usage={categoryUsage(activeSpace, category.id)}
                onEdit={() => onEdit(category)}
                onArchive={() => toggleArchive(category)}
                onDelete={() => onDelete(category)}
              />
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

function CategoryRow({
  category,
  usage,
  onEdit,
  onArchive,
  onDelete,
}: {
  category: Category
  usage: number
  onEdit: () => void
  onArchive: () => void
  onDelete: () => void
}) {
  return (
    <li className={cn('flex items-center gap-2 px-3 py-2 sm:gap-2.5 sm:px-4', category.archived && 'opacity-80')}>
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <CategoryGlyph
          icon={category.icon}
          kind={category.kind}
          size="sm"
          className={category.archived ? 'grayscale' : undefined}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <p className="truncate text-[0.8125rem] font-bold text-ink">{category.name}</p>
            {category.isDefault ? (
              <Pill tone="neutral">Default</Pill>
            ) : (
              <Pill tone="outline">Custom</Pill>
            )}
            {category.archived && <Pill tone="info">Archived</Pill>}
          </div>
          <p className="mt-0.5 text-[0.6875rem] leading-4 text-ink-soft">
            {usage === 0
              ? 'Not used yet'
              : `${usage} ${pluralize(usage, 'entry', 'entries')}`}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-end gap-0.5">
        <IconButton label={`Edit ${category.name}`} size="sm" onClick={onEdit}>
          <Pencil className="size-4" aria-hidden="true" />
        </IconButton>
        <IconButton
          label={category.archived ? `Unarchive ${category.name}` : `Archive ${category.name}`}
          size="sm"
          onClick={onArchive}
        >
          {category.archived ? (
            <ArchiveRestore className="size-4" aria-hidden="true" />
          ) : (
            <Archive className="size-4" aria-hidden="true" />
          )}
        </IconButton>
        {!category.isDefault && (
          <IconButton
            label={`Delete ${category.name}`}
            size="sm"
            className="hover:border-danger-100 hover:bg-danger-50 hover:text-danger-700"
            onClick={onDelete}
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </IconButton>
        )}
      </div>
    </li>
  )
}

function DeleteCategoryDialog({
  category,
  onClose,
}: {
  category: Category
  onClose: () => void
}) {
  const { activeSpace, deleteCategory, deleteCategoryWithReassign, setCategoryArchived, pushToast } =
    useMockup()
  const usage = categoryUsage(activeSpace, category.id)
  const replacements = activeCategories(activeSpace, category.kind).filter(
    (item) => item.id !== category.id,
  )
  const [replacementId, setReplacementId] = useState(replacements[0]?.id ?? '')
  const [error, setError] = useState<string | null>(null)

  const kindLabel = category.kind === 'income' ? 'income' : 'expense'
  const replacement = replacements.find((item) => item.id === replacementId)

  if (usage === 0) {
    return (
      <ConfirmDialog
        title={`Delete ${category.name}?`}
        description={`“${category.name}” is a custom ${kindLabel} category that isn’t used by any entries. It will be removed from ${activeSpace.name}.`}
        confirmLabel="Delete category"
        onClose={onClose}
        onConfirm={() => {
          const result = deleteCategory(activeSpace.id, category.id)
          if (!result.ok) {
            setError(result.error)
            return
          }
          pushToast(`“${category.name}” deleted.`)
          onClose()
        }}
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

  const handleReassignAndDelete = () => {
    setError(null)
    if (!replacement) {
      setError('Choose an active category to move these entries into.')
      return
    }
    const result = deleteCategoryWithReassign(activeSpace.id, category.id, replacement.id)
    if (!result.ok) {
      setError(result.error)
      return
    }
    pushToast(
      `“${category.name}” deleted. ${usage} ${pluralize(usage, 'entry', 'entries')} moved to “${replacement.name}”.`,
    )
    onClose()
  }

  return (
    <Modal
      title={`Delete ${category.name}?`}
      description={`“${category.name}” is used by ${usage} ${pluralize(usage, 'entry', 'entries')}. Choose another active ${kindLabel} category to move them to before deleting it.`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleReassignAndDelete} disabled={!replacement}>
            Delete and move {usage} {pluralize(usage, 'entry', 'entries')}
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
              Move {usage} {pluralize(usage, 'entry', 'entries')} to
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
                  {item.isDefault ? ' (default)' : ''}
                </option>
              ))}
            </Select>
            <p id="category-replacement-hint" className="field-hint">
              {replacement
                ? `${usage} ${pluralize(usage, 'entry', 'entries')} will move from “${category.name}” to “${replacement.name}”. Amounts, dates, and balances stay exactly the same.`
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
            onClick={() => {
              setCategoryArchived(activeSpace.id, category.id, true)
              pushToast(`“${category.name}” archived instead. Old entries are unchanged.`, 'info')
              onClose()
            }}
          >
            <Archive className="size-4" aria-hidden="true" />
            Archive instead
          </Button>
        </div>
      </div>
    </Modal>
  )
}
