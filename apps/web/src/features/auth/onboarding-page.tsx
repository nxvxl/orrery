import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { ArrowRight, Globe2, WalletCards } from 'lucide-react'
import { BrandMarkArt } from '@/mockup/components/glyphs'
import { ApiError, listSpaces, updateSpace, type Space } from '@/lib/api'
import { useAuth } from './use-auth'

const fallbackCurrencies = [
  'USD', 'EUR', 'GBP', 'IDR', 'SGD', 'MYR', 'JPY', 'AUD', 'CAD', 'CHF', 'CNY', 'INR',
  'KRW', 'NZD', 'THB', 'PHP', 'VND', 'AED', 'SAR', 'BRL', 'MXN', 'ZAR', 'TRY', 'PLN',
  'SEK', 'NOK', 'DKK', 'HKD', 'TWD',
]

const fallbackTimezones = [
  'UTC', 'Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'Asia/Singapore', 'Asia/Kuala_Lumpur',
  'Asia/Tokyo', 'Asia/Seoul', 'Asia/Shanghai', 'Asia/Kolkata', 'Asia/Dubai', 'Europe/London',
  'Europe/Berlin', 'Europe/Paris', 'America/New_York', 'America/Chicago', 'America/Los_Angeles',
  'Australia/Sydney',
]

type IntlWithSupportedValues = { supportedValuesOf?: (key: string) => string[] }

function supportedValues(key: 'currency' | 'timeZone', fallback: string[]): string[] {
  const intl = Intl as unknown as IntlWithSupportedValues
  try {
    const values = intl.supportedValuesOf?.(key)
    if (values && values.length > 0) return values
  } catch {
    // Fall through to the curated list.
  }
  return fallback
}

export function OnboardingPage() {
  const { status, user, signOut } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [space, setSpace] = useState<Space | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [currency, setCurrency] = useState('USD')
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({})

  const currencies = useMemo(() => supportedValues('currency', fallbackCurrencies), [])
  const timezones = useMemo(() => {
    const values = supportedValues('timeZone', fallbackTimezones)
    return values.includes('UTC') ? values : ['UTC', ...values]
  }, [])

  useEffect(() => {
    document.title = 'Set up your space — Orrery'
    return () => {
      document.title = 'Orrery — Personal finance in motion'
    }
  }, [])

  useEffect(() => {
    if (status !== 'authenticated') return
    let active = true
    void listSpaces()
      .then((spaces) => {
        if (!active) return
        const requested = searchParams.get('space')
        const target = spaces.find((item) => item.id === requested && !item.onboarding_complete)
          ?? spaces.find((item) => !item.onboarding_complete)
        if (!target) {
          navigate('/', { replace: true })
          return
        }
        setSpace(target)
        setCurrency(target.base_currency ?? 'USD')
        setTimezone(target.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC')
      })
      .catch((error: unknown) => {
        if (!active) return
        setLoadError(error instanceof ApiError ? error.message : 'Could not load your spaces.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [status, searchParams, navigate])

  if (status === 'unauthenticated') {
    return <Navigate to="/login" replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!space) return
    setSubmitting(true)
    setFormError(null)
    setFieldErrors({})
    try {
      await updateSpace(space.id, { base_currency: currency, timezone })
      navigate('/', { replace: true })
    } catch (error) {
      if (error instanceof ApiError) {
        const next: Record<string, string | undefined> = {}
        for (const detail of error.details) next[detail.field] = detail.message
        setFieldErrors(next)
        setFormError(error.details.length > 0 ? null : error.message)
      } else {
        setFormError('Could not save your workspace setup. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas px-5 py-6 text-ink sm:px-8">
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between">
        <div className="flex items-center gap-2.5">
          <BrandMarkArt className="size-9" />
          <span className="font-display text-2xl font-bold tracking-[-0.05em]">Orrery</span>
        </div>
        <button
          type="button"
          onClick={() => void signOut().then(() => navigate('/login', { replace: true }))}
          className="text-xs font-bold text-ink-soft underline underline-offset-4 hover:text-ink"
        >
          Sign out
        </button>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center py-10">
        <p className="text-[0.6875rem] font-bold uppercase tracking-[0.16em] text-ink-faint">Live workspace setup</p>
        <h1 className="mt-2 text-balance font-display text-[2.5rem] font-bold leading-[0.98] tracking-[-0.05em] sm:text-[3rem]">
          Give {user?.display_name ?? 'your'} space its orbit.
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-ink-soft">
          Choose the base currency and timezone for <strong className="font-bold text-ink">{space?.name ?? 'Personal'}</strong>.
          Every account, transaction, and asset in this space uses them. Currency can only be changed until the first
          account or asset exists.
        </p>

        {loadError && (
          <div role="alert" className="mt-6 rounded-control border border-neutral-950/20 bg-danger-50 px-4 py-3 text-sm font-semibold text-danger-700">
            {loadError}
          </div>
        )}

        {loading ? (
          <p className="mt-8 text-sm text-ink-soft">Loading your spaces…</p>
        ) : space ? (
          <form onSubmit={handleSubmit} noValidate className="mt-8 rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-6">
            {formError && (
              <div role="alert" className="mb-4 rounded-control border border-neutral-950/20 bg-danger-50 px-3.5 py-2.5 text-xs font-semibold leading-5 text-danger-700">
                {formError}
              </div>
            )}
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="onboarding-currency" className="field-label">
                  <WalletCards className="mr-1 inline size-3.5" aria-hidden="true" /> Base currency
                </label>
                <select
                  id="onboarding-currency"
                  value={currency}
                  onChange={(event) => {
                    setCurrency(event.target.value)
                    if (fieldErrors.base_currency) setFieldErrors((current) => ({ ...current, base_currency: undefined }))
                  }}
                  aria-invalid={fieldErrors.base_currency ? 'true' : undefined}
                  className="field-input"
                >
                  {currencies.map((code) => <option key={code} value={code}>{code}</option>)}
                </select>
                {fieldErrors.base_currency && <p className="mt-1.5 text-[0.6875rem] font-semibold text-danger-700">{fieldErrors.base_currency}</p>}
                <p className="field-hint">ISO 4217 code, e.g. USD, EUR, IDR, JPY.</p>
              </div>
              <div>
                <label htmlFor="onboarding-timezone" className="field-label">
                  <Globe2 className="mr-1 inline size-3.5" aria-hidden="true" /> Timezone
                </label>
                <select
                  id="onboarding-timezone"
                  value={timezone}
                  onChange={(event) => {
                    setTimezone(event.target.value)
                    if (fieldErrors.timezone) setFieldErrors((current) => ({ ...current, timezone: undefined }))
                  }}
                  aria-invalid={fieldErrors.timezone ? 'true' : undefined}
                  className="field-input"
                >
                  {timezones.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
                </select>
                {fieldErrors.timezone && <p className="mt-1.5 text-[0.6875rem] font-semibold text-danger-700">{fieldErrors.timezone}</p>}
                <p className="field-hint">IANA timezone used for “today” and monthly reports.</p>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-5 text-ink-faint">You can rename the space and change timezone later.</p>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-control bg-neutral-900 px-4 text-sm font-bold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.16),0_2px_0_#000000] transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-55"
              >
                {submitting ? 'Saving…' : 'Open my workspace'}
                {!submitting && <ArrowRight className="size-4" aria-hidden="true" />}
              </button>
            </div>
          </form>
        ) : null}
      </main>
    </div>
  )
}
