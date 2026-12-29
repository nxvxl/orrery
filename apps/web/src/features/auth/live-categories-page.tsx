import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Archive, ArchiveRestore, ChevronDown, Info, Pencil, Plus, Trash2 } from 'lucide-react'
import { pluralize } from '@/mockup/format'
import { CategoryGlyph } from '@/mockup/components/glyphs'
import { PageHeader } from '@/mockup/components/page-header'
import { Button, IconButton, Pill } from '@/mockup/components/ui'
import {
  ApiError,
  setCategoryArchived,
  type Category,
  type CategoryKind,
} from '@/lib/api'
import { cn } from '@/lib/cn'
import { useLiveWorkspace } from './live-workspace-context'
import { LiveCategoryModal, LiveDeleteCategoryDialog } from './live-modals'
import {
  categoryIcon,
  sortCategoriesForKind,
  useLiveAllTransactions,
  useLiveCategories,
} from './live-data'

type ModalState =
  | { mode: 'new'; kind: CategoryKind }
  | { mode: 'edit'; categoryId: string }
  | null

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

export function LiveCategoriesPage() {
  const { activeSpace } = useLiveWorkspace()
  const queryClient = useQueryClient()
  const spaceId = activeSpace?.id
  const categoriesQuery = useLiveCategories(spaceId)
  const transactionsQuery = useLiveAllTransactions(spaceId)

  const [modal, setModal] = useState<ModalState>(null)
  const [deleting, setDeleting] = useState<Category | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Categories — Orrery'
    return () => {
      document.title = 'Orrery — Personal finance in motion'
    }
  }, [])

  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data])
  const transactions = useMemo(() => transactionsQuery.data ?? [], [transactionsQuery.data])
  const usageByCategory = useMemo(() => {
    const counts = new Map<string, number>()
    for (const transaction of transactions) {
      if (!transaction.category_id) continue
      counts.set(transaction.category_id, (counts.get(transaction.category_id) ?? 0) + 1)
    }
    return counts
  }, [transactions])

  const editingCategory =
    modal?.mode === 'edit' ? categories.find((category) => category.id === modal.categoryId) : undefined
  const customCount = categories.filter((category) => !category.is_default).length

  async function handleArchive(category: Category) {
    if (!spaceId) return
    setError(null)
    setBusyId(category.id)
    try {
      await setCategoryArchived(spaceId, category.id, !category.archived_at)
      await queryClient.invalidateQueries({ queryKey: ['live'] })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update this category.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div>
      <PageHeader
        title="Categories"
        description="Organize income and expenses with custom labels for clearer reporting."
        actions={
          <Button variant="primary" onClick={() => setModal({ mode: 'new', kind: 'expense' })}>
            <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
            New category
          </Button>
        }
      />

      {error && (
        <div role="alert" className="mb-4 rounded-control border border-neutral-950/20 bg-danger-50 px-4 py-3 text-sm font-semibold text-danger-700">
          {error}
        </div>
      )}

      {categoriesQuery.isPending ? (
        <section className="rounded-panel border border-line bg-surface p-6 text-sm text-ink-soft shadow-panel">
          Loading categories…
        </section>
      ) : categoriesQuery.error ? (
        <section role="alert" className="rounded-panel border border-neutral-950/20 bg-danger-50 p-6 text-sm font-semibold text-danger-700 shadow-panel">
          {categoriesQuery.error instanceof ApiError ? categoriesQuery.error.message : 'Could not load categories.'}
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {(['income', 'expense'] as const).map((kind) => (
            <CategoryColumn
              key={kind}
              kind={kind}
              categories={categories}
              usageByCategory={usageByCategory}
              busyId={busyId}
              onAdd={() => setModal({ mode: 'new', kind })}
              onEdit={(category) => setModal({ mode: 'edit', categoryId: category.id })}
              onArchive={(category) => void handleArchive(category)}
              onDelete={(category) => setDeleting(category)}
            />
          ))}
        </div>
      )}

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
        <LiveCategoryModal
          key={modal.mode === 'edit' ? modal.categoryId : `new-${modal.kind}`}
          category={editingCategory}
          initialKind={modal.mode === 'new' ? modal.kind : undefined}
          onClose={() => setModal(null)}
        />
      )}

      {deleting && (
        <LiveDeleteCategoryDialog
          key={deleting.id}
          category={deleting}
          usage={usageByCategory.get(deleting.id) ?? 0}
          categories={categories}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  )
}

function CategoryColumn({
  kind,
  categories,
  usageByCategory,
  busyId,
  onAdd,
  onEdit,
  onArchive,
  onDelete,
}: {
  kind: CategoryKind
  categories: Category[]
  usageByCategory: Map<string, number>
  busyId: string | null
  onAdd: () => void
  onEdit: (category: Category) => void
  onArchive: (category: Category) => void
  onDelete: (category: Category) => void
}) {
  const ordered = useMemo(() => sortCategoriesForKind(categories, kind), [categories, kind])
  const active = ordered.filter((category) => !category.archived_at)
  const archived = ordered.filter((category) => category.archived_at)
  const copy = KIND_COPY[kind]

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
              usage={usageByCategory.get(category.id) ?? 0}
              busy={busyId === category.id}
              onEdit={() => onEdit(category)}
              onArchive={() => onArchive(category)}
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
                usage={usageByCategory.get(category.id) ?? 0}
                busy={busyId === category.id}
                onEdit={() => onEdit(category)}
                onArchive={() => onArchive(category)}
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
  busy,
  onEdit,
  onArchive,
  onDelete,
}: {
  category: Category
  usage: number
  busy: boolean
  onEdit: () => void
  onArchive: () => void
  onDelete: () => void
}) {
  const archived = Boolean(category.archived_at)
  return (
    <li className={cn('flex items-center gap-2 px-3 py-2 sm:gap-2.5 sm:px-4', archived && 'opacity-80')}>
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <CategoryGlyph
          icon={categoryIcon(category)}
          kind={category.kind}
          size="sm"
          className={archived ? 'grayscale' : undefined}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <p className="truncate text-[0.8125rem] font-bold text-ink">{category.name}</p>
            {category.is_default ? (
              <Pill tone="neutral">Default</Pill>
            ) : (
              <Pill tone="outline">Custom</Pill>
            )}
            {archived && <Pill tone="info">Archived</Pill>}
          </div>
          <p className="mt-0.5 text-[0.6875rem] leading-4 text-ink-soft">
            {usage === 0
              ? 'Not used yet'
              : `${usage} ${pluralize(usage, 'entry', 'entries')}`}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-end gap-0.5">
        <IconButton label={`Edit ${category.name}`} size="sm" disabled={busy} onClick={onEdit}>
          <Pencil className="size-4" aria-hidden="true" />
        </IconButton>
        <IconButton
          label={archived ? `Unarchive ${category.name}` : `Archive ${category.name}`}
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
        {!category.is_default && (
          <IconButton
            label={`Delete ${category.name}`}
            size="sm"
            disabled={busy}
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
