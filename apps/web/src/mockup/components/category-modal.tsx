import { Check } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { CATEGORY_ICON_OPTIONS, categoryTone } from '../catalog'
import { pluralize } from '../format'
import { categoryUsage } from '../selectors'
import { useMockup } from '../use-mockup'
import type { Category, CategoryKind } from '../types'
import { CategoryGlyph, CategoryIconGraphic } from './glyphs'
import { Button, FieldError, Modal, SegmentedControl } from './ui'
import { cn } from '@/lib/cn'

export function CategoryModal({
  category,
  initialKind = 'expense',
  onClose,
}: {
  category?: Category
  initialKind?: CategoryKind
  onClose: () => void
}) {
  const { activeSpace, addCategory, updateCategory, pushToast } = useMockup()
  const isEditing = Boolean(category)

  const [kind, setKind] = useState<CategoryKind>(category?.kind ?? initialKind)
  const [name, setName] = useState(category?.name ?? '')
  const [icon, setIcon] = useState(category?.icon ?? 'tag')
  const [error, setError] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string | null>(null)

  const usage = category ? categoryUsage(activeSpace, category.id) : 0

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setNameError(null)
    const cleanName = name.trim()
    if (!cleanName) {
      setNameError('Give the category a name.')
      return
    }

    const result = category
      ? updateCategory(activeSpace.id, category.id, { name: cleanName, kind: category.kind, icon })
      : addCategory(activeSpace.id, { name: cleanName, kind, icon })

    if (!result.ok) {
      if (result.error.toLowerCase().includes('name')) setNameError(result.error)
      else setError(result.error)
      return
    }

    pushToast(
      category
        ? `Category updated. ${usage > 0 ? `${usage} ${pluralize(usage, 'entry', 'entries')} now show “${cleanName}”.` : 'It is ready for new entries.'}`
        : `${kind === 'income' ? 'Income' : 'Expense'} category “${cleanName}” added to ${activeSpace.name}.`,
    )
    onClose()
  }

  return (
    <Modal
      title={isEditing ? 'Edit category' : 'New category'}
      description={
        isEditing
          ? 'Rename it or change its icon. The income or expense kind stays fixed.'
          : `A new label for ${activeSpace.name}, available in pickers right away.`
      }
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="category-form" variant="primary">
            {isEditing ? 'Save changes' : 'Add category'}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-[0.375rem] border border-danger-600/25 bg-danger-50 px-3.5 py-2.5 text-xs font-semibold leading-5 text-danger-700"
          >
            {error}
          </div>
        )}

        {isEditing && category ? (
          <div className="flex items-center gap-3 rounded-[0.375rem] border border-line bg-surface-soft p-3.5">
            <CategoryGlyph icon={category.icon} kind={category.kind} size="lg" />
            <div className="min-w-0">
              <p className="text-[0.8125rem] font-bold text-ink">{category.name}</p>
              <p className="mt-0.5 text-[0.6875rem] leading-4 text-ink-soft">
                {category.kind === 'income' ? 'Income' : 'Expense'} category ·{' '}
                {category.isDefault ? 'Default' : 'Custom'} ·{' '}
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

        <fieldset>
          <legend className="field-label">Icon</legend>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_ICON_OPTIONS.map((option) => {
              const selected = option.value === icon
              const tone = categoryTone(option.value)
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-label={option.label}
                  aria-pressed={selected}
                  title={option.label}
                  onClick={() => setIcon(option.value)}
                  style={{ backgroundColor: tone.tint, color: tone.ink }}
                  className={cn(
                    'inline-flex size-10 items-center justify-center rounded-control border transition-[border-color,box-shadow,transform]',
                    selected
                      ? 'border-neutral-900 shadow-[0_2px_0_#000000,0_0_0_2px_rgba(255,255,255,0.9),0_0_0_4px_rgba(16,16,16,0.8)]'
                      : 'border-current/20 hover:border-current/50',
                  )}
                >
                  <CategoryIconGraphic icon={option.value} className="size-[1.05rem]" />
                </button>
              )
            })}
          </div>
          <p className="field-hint flex items-center gap-1.5">
            <Check className="size-3.5 text-neutral-700" aria-hidden="true" />
            Selected: {CATEGORY_ICON_OPTIONS.find((option) => option.value === icon)?.label ?? 'Tag'}
            <span
              aria-hidden="true"
              className="ml-1 size-2 rounded-[2px]"
              style={{ backgroundColor: categoryTone(icon).ink }}
            />
          </p>
        </fieldset>
      </form>
    </Modal>
  )
}
