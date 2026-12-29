import { Check, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { CURRENCIES, TIMEZONES, currencySymbol } from '../format'
import { useMockup } from '../use-mockup'
import type { CurrencyCode } from '../types'
import { Button, FieldError, Modal, Select } from './ui'
import { cn } from '@/lib/cn'

type Errors = { name?: string; form?: string }

export function SpaceModal({ onClose }: { onClose: () => void }) {
  const { createSpace, pushToast } = useMockup()
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [currency, setCurrency] = useState<CurrencyCode>('USD')
  const [timezone, setTimezone] = useState<string>('Asia/Jakarta')
  const [errors, setErrors] = useState<Errors>({})

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrors({})
    const cleanName = name.trim()
    if (!cleanName) {
      setErrors({ name: 'Give the new space a name.' })
      return
    }

    const result = createSpace({ name: cleanName, currency, timezone })
    if (!result.ok) {
      if (result.error.toLowerCase().includes('name')) setErrors({ name: result.error })
      else setErrors({ form: result.error })
      return
    }

    pushToast(
      `${result.space.name} created in ${currency} with default categories. Add your first account to begin.`,
    )
    onClose()
    navigate('/')
  }

  return (
    <Modal
      title="Create a new space"
      description="A separate set of books with its own currency, accounts, categories, and people."
      onClose={onClose}
      variant="wide"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="space-create-form" variant="primary">
            <Plus className="size-4" aria-hidden="true" />
            Create space
          </Button>
        </>
      }
    >
      <form id="space-create-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {errors.form && (
          <div
            role="alert"
            className="rounded-[0.375rem] border border-danger-600/25 bg-danger-50 px-3.5 py-2.5 text-xs font-semibold leading-5 text-danger-700"
          >
            {errors.form}
          </div>
        )}

        <div>
          <label htmlFor="new-space-name" className="field-label">
            Space name
          </label>
          <input
            id="new-space-name"
            name="spaceName"
            type="text"
            maxLength={40}
            autoFocus
            placeholder="e.g. Side project, Household, Bali trip"
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              if (errors.name) setErrors((current) => ({ ...current, name: undefined }))
            }}
            aria-invalid={errors.name ? 'true' : undefined}
            aria-describedby={errors.name ? 'new-space-name-error' : 'new-space-name-hint'}
            className="field-input"
          />
          {errors.name ? (
            <FieldError id="new-space-name-error">{errors.name}</FieldError>
          ) : (
            <p id="new-space-name-hint" className="field-hint">
              Rename it any time. Names are visible only to members.
            </p>
          )}
        </div>

        <fieldset>
          <legend className="field-label">Base currency</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {CURRENCIES.map((item) => {
              const selected = item.code === currency
              return (
                <button
                  key={item.code}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setCurrency(item.code)}
                  className={cn(
                    'flex min-h-[3.25rem] items-center gap-2 rounded-control border px-2.5 py-2 text-left transition-colors',
                    selected
                      ? 'border-neutral-800 bg-neutral-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),inset_0_0_0_1px_rgba(0,0,0,0.18)]'
                      : 'border-line-strong bg-surface hover:border-neutral-700/35 hover:bg-surface-soft',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-[0.3rem] text-xs font-bold',
                      selected ? 'bg-neutral-900 text-white' : 'bg-surface-muted text-ink-soft',
                    )}
                  >
                    {currencySymbol(item.code)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-tight text-ink">{item.code}</span>
                    <span className="mt-0.5 block truncate text-[0.6875rem] leading-4 text-ink-soft">
                      {item.name}
                    </span>
                  </span>
                  {selected && <Check className="size-4 shrink-0 text-neutral-700" aria-hidden="true" />}
                </button>
              )
            })}
          </div>
          <p className="field-hint">
            One currency per space, no conversion between spaces. Changeable until the first account
            or asset is added.
          </p>
        </fieldset>

        <div>
          <label htmlFor="new-space-timezone" className="field-label">
            Reporting timezone
          </label>
          <Select
            id="new-space-timezone"
            value={timezone}
            onChange={(event) => setTimezone(event.target.value)}
            aria-describedby="new-space-timezone-hint"
          >
            {TIMEZONES.map((zone) => (
              <option key={zone.value} value={zone.value}>
                {zone.label}
              </option>
            ))}
          </Select>
          <p id="new-space-timezone-hint" className="field-hint">
            Dates are read in this timezone. Jakarta is the preview default.
          </p>
        </div>

        <div className="rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.75rem] leading-5 text-ink-soft">
          <span className="font-bold text-ink">Included:</span> 15 default categories, you as owner,
          and no accounts or entries. Nothing is copied from other spaces.
        </div>
      </form>
    </Modal>
  )
}
