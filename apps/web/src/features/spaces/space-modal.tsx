import { Check, Plus } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { createSpace } from '@/lib/api'
import { Button, FieldError, Modal, Select } from '@/components/ui/controls'
import { useLiveWorkspace } from '@/features/workspace/workspace-context'
import {
  CURRENCY_FALLBACK,
  TIMEZONE_FALLBACK,
  apiErrorToFields,
  currencyLabel,
  defaultTimezone,
  supportedValues,
  timezoneLabel,
} from '@/features/workspace/data'
import { errorBanner } from '@/components/ui/error-banner'

// ---------------------------------------------------------------------------
// Space creation modal
// ---------------------------------------------------------------------------

type SpaceErrors = { name?: string; form?: string }

export function LiveSpaceModal({ onClose }: { onClose: () => void }) {
  const { selectSpace } = useLiveWorkspace()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const currencies = useMemo(() => supportedValues('currency', CURRENCY_FALLBACK), [])
  const timezones = useMemo(() => {
    const list = supportedValues('timeZone', TIMEZONE_FALLBACK)
    return list.includes('UTC') ? list : ['UTC', ...list]
  }, [])

  const [name, setName] = useState('')
  const [currency, setCurrency] = useState('USD')
  const [timezone, setTimezone] = useState(defaultTimezone)
  const [errors, setErrors] = useState<SpaceErrors>({})
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrors({})
    const cleanName = name.trim()
    if (!cleanName) {
      setErrors({ name: 'Give the new space a name.' })
      return
    }
    setBusy(true)
    try {
      const created = await createSpace({
        name: cleanName,
        base_currency: currency,
        timezone,
      })
      await queryClient.invalidateQueries({ queryKey: ['live'] })
      selectSpace(created.id)
      onClose()
      navigate('/')
    } catch (err) {
      const { fields, message } = apiErrorToFields(err)
      const next: SpaceErrors = {}
      if (fields.name) next.name = fields.name
      if (fields.base_currency) next.form = fields.base_currency
      if (fields.timezone) next.form = fields.timezone
      if (!next.name && !next.form) next.form = message ?? 'Could not create the space.'
      setErrors(next)
      setBusy(false)
    }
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
          <Button type="submit" form="space-create-form" variant="primary" disabled={busy}>
            <Plus className="size-4" aria-hidden="true" />
            {busy ? 'Creating…' : 'Create space'}
          </Button>
        </>
      }
    >
      <form id="space-create-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {errors.form && errorBanner(errors.form)}

        <div>
          <label htmlFor="new-space-name" className="field-label">
            Space name
          </label>
          <input
            id="new-space-name"
            name="spaceName"
            type="text"
            maxLength={80}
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

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="new-space-currency" className="field-label">
              Base currency
            </label>
            <Select
              id="new-space-currency"
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
              aria-describedby="new-space-currency-hint"
            >
              {currencies.map((code) => (
                <option key={code} value={code}>
                  {currencyLabel(code)}
                </option>
              ))}
            </Select>
            <p id="new-space-currency-hint" className="field-hint">
              One currency per space, no conversion. Changeable until the first account or asset.
            </p>
          </div>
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
              {timezones.map((zone) => (
                <option key={zone} value={zone}>
                  {timezoneLabel(zone)}
                </option>
              ))}
            </Select>
            <p id="new-space-timezone-hint" className="field-hint">
              Dates are read in this timezone for “today” and monthly reports.
            </p>
          </div>
        </div>

        <div className="rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.75rem] leading-5 text-ink-soft">
          <span className="font-bold text-ink">Included:</span> 15 default categories, you as owner,
          and no accounts or entries. Nothing is copied from other spaces.
        </div>
        <p className="flex items-center gap-1.5 text-[0.6875rem] leading-4 text-ink-faint">
          <Check className="size-3.5 shrink-0" aria-hidden="true" />
          No exchange rates between spaces. Each keeps its own currency and timezone.
        </p>
      </form>
    </Modal>
  )
}
