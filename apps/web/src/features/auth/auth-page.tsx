import { Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { BrandMarkArt } from '@/mockup/components/glyphs'
import { Button, FieldError } from '@/mockup/components/ui'
import { ApiError, listSpaces } from '@/lib/api'
import { cn } from '@/lib/cn'
import { useAuth } from './use-auth'

type AuthMode = 'signin' | 'register'

type AuthErrors = {
  username?: string
  displayName?: string
  password?: string
  form?: string
}

export function AuthPage({ mode }: { mode: AuthMode }) {
  const isSignIn = mode === 'signin'
  const { status, signIn, register } = useAuth()
  const navigate = useNavigate()
  const routed = useRef(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<AuthErrors>({})

  useEffect(() => {
    document.title = isSignIn ? 'Sign in — Orrery' : 'Create account — Orrery'
    return () => {
      document.title = 'Orrery — Personal finance in motion'
    }
  }, [isSignIn])

  async function routeAfterAuth() {
    if (routed.current) return
    routed.current = true
    try {
      const spaces = await listSpaces()
      const incomplete = spaces.find((space) => !space.onboarding_complete)
      if (incomplete) {
        navigate(`/onboarding?space=${incomplete.id}`, { replace: true })
      } else {
        navigate('/', { replace: true })
      }
    } catch {
      navigate('/', { replace: true })
    }
  }

  useEffect(() => {
    if (status === 'authenticated') {
      void routeAfterAuth()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrors({})
    setSubmitting(true)
    try {
      if (isSignIn) {
        await signIn({ username, password })
      } else {
        await register({
          username,
          password,
          displayName: displayName.trim() || undefined,
        })
      }
      await routeAfterAuth()
    } catch (error) {
      if (error instanceof ApiError) {
        const next: AuthErrors = { form: error.message }
        for (const detail of error.details) {
          if (detail.field === 'username') next.username = detail.message
          else if (detail.field === 'password') next.password = detail.message
          else if (detail.field === 'display_name') next.displayName = detail.message
          else next.form = detail.message
        }
        if (error.details.length > 0) next.form = undefined
        if (error.code === 'invalid_credentials') next.form = 'Invalid username or password.'
        if (error.code === 'username_unavailable') {
          next.username = 'That username is already taken.'
          next.form = undefined
        }
        setErrors(next)
      } else {
        setErrors({ form: 'Something went wrong. Please try again.' })
      }
      routed.current = false
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(24rem,0.9fr)_minmax(0,1.1fr)]">
      <AuthStory />

      <main className="flex min-h-dvh flex-col px-5 pb-5 pt-5 sm:px-8 sm:pt-7 lg:px-10 lg:pb-6 lg:pt-7 xl:px-16">
        <Link to="/login" className="mb-6 flex w-fit items-center gap-2 rounded-control lg:hidden">
          <BrandMarkArt className="size-9" />
          <span className="font-display text-[1.4rem] font-bold leading-none tracking-[-0.05em] text-ink">
            Orrery
          </span>
        </Link>

        <div className="mx-auto flex w-full max-w-[25rem] flex-1 flex-col justify-center py-2 lg:py-6">
          <div
            role="group"
            aria-label="Choose sign in or registration"
            className="mb-6 inline-flex w-fit items-center gap-0.5 rounded-control border border-line-strong bg-surface p-0.5 shadow-[0_1px_0_rgb(10_10_10/0.08)]"
          >
            <Link
              to="/login"
              aria-current={isSignIn ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-9 items-center rounded-[0.25rem] px-3.5 text-xs font-bold transition-colors',
                isSignIn
                  ? 'bg-neutral-900 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.15)]'
                  : 'text-ink-soft hover:bg-surface-soft hover:text-ink',
              )}
            >
              Sign in
            </Link>
            <Link
              to="/register"
              aria-current={!isSignIn ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-9 items-center rounded-[0.25rem] px-3.5 text-xs font-bold transition-colors',
                !isSignIn
                  ? 'bg-neutral-900 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.15)]'
                  : 'text-ink-soft hover:bg-surface-soft hover:text-ink',
              )}
            >
              Create account
            </Link>
          </div>

          <h1 className="text-balance font-display text-[2.2rem] font-bold leading-[0.98] tracking-[-0.05em] text-ink sm:text-[2.5rem]">
            {isSignIn ? 'Welcome back.' : 'Start your own orbit.'}
          </h1>

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            {errors.form && (
              <div
                role="alert"
                className="rounded-control border border-danger-600/25 bg-danger-50 px-3.5 py-2.5 text-xs font-semibold leading-5 text-danger-700"
              >
                {errors.form}
              </div>
            )}

            <div>
              <label htmlFor="auth-username" className="field-label">
                Username
              </label>
              <input
                id="auth-username"
                name="username"
                type="text"
                inputMode="text"
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="username"
                spellCheck={false}
                placeholder={isSignIn ? 'alex' : 'e.g. alex'}
                value={username}
                onChange={(event) => {
                  setUsername(event.target.value)
                  if (errors.username || errors.form) {
                    setErrors((current) => ({ ...current, username: undefined, form: undefined }))
                  }
                }}
                aria-invalid={errors.username ? 'true' : undefined}
                aria-describedby={errors.username ? 'auth-username-error' : undefined}
                className="field-input"
              />
              {errors.username && (
                <FieldError id="auth-username-error">{errors.username}</FieldError>
              )}
            </div>

            {!isSignIn && (
              <div>
                <label htmlFor="auth-display-name" className="field-label">
                  Display name{' '}
                  <span className="font-medium normal-case tracking-normal text-ink-faint">(optional)</span>
                </label>
                <input
                  id="auth-display-name"
                  name="displayName"
                  type="text"
                  autoComplete="name"
                  maxLength={80}
                  placeholder="e.g. Alex"
                  value={displayName}
                  onChange={(event) => {
                    setDisplayName(event.target.value)
                    if (errors.displayName) setErrors((current) => ({ ...current, displayName: undefined }))
                  }}
                  aria-invalid={errors.displayName ? 'true' : undefined}
                  aria-describedby={errors.displayName ? 'auth-display-name-error' : undefined}
                  className="field-input"
                />
                {errors.displayName && (
                  <FieldError id="auth-display-name-error">{errors.displayName}</FieldError>
                )}
              </div>
            )}

            <div>
              <label htmlFor="auth-password" className="field-label">
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isSignIn ? 'current-password' : 'new-password'}
                  placeholder={isSignIn ? 'Your password' : 'At least 12 characters'}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value)
                    if (errors.password || errors.form) {
                      setErrors((current) => ({ ...current, password: undefined, form: undefined }))
                    }
                  }}
                  aria-invalid={errors.password ? 'true' : undefined}
                  aria-describedby={errors.password ? 'auth-password-error' : undefined}
                  className="field-input pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute right-1 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-[0.25rem] text-ink-soft transition-colors hover:bg-surface-muted hover:text-ink"
                >
                  {showPassword ? (
                    <EyeOff className="size-[1.05rem]" aria-hidden="true" />
                  ) : (
                    <Eye className="size-[1.05rem]" aria-hidden="true" />
                  )}
                </button>
              </div>
              {errors.password && (
                <FieldError id="auth-password-error">{errors.password}</FieldError>
              )}
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              disabled={submitting || status === 'loading'}
              className="mt-1"
            >
              {submitting
                ? isSignIn
                  ? 'Signing in…'
                  : 'Creating your space…'
                : isSignIn
                  ? 'Sign in'
                  : 'Create account'}
            </Button>
          </form>
        </div>

        <footer className="mx-auto flex w-full max-w-[25rem] flex-col gap-1.5 border-t border-line pt-3 text-[0.6875rem] leading-4 text-ink-faint sm:flex-row sm:items-center sm:justify-between">
          <span className="inline-flex items-center gap-1.5">
            <LockKeyhole className="size-3.5 shrink-0" aria-hidden="true" />
            No bank links. No ad tracking.
          </span>
          <span className="shrink-0">Live API session</span>
        </footer>
      </main>
    </div>
  )
}

const orbitCallouts: Array<{
  label: string
  note: string
  tone: string
  position: string
}> = [
  { label: 'Income', note: 'when it arrives', tone: 'bg-income-bright', position: 'left-0 top-[7%]' },
  { label: 'Expenses', note: 'never judged', tone: 'bg-expense-bright', position: 'right-0 top-[18%]' },
  { label: 'Accounts', note: 'always reconciled', tone: 'bg-accounts-bright', position: 'bottom-[8%] left-[2%]' },
  { label: 'Assets', note: 'at purchase cost', tone: 'bg-assets-bright', position: 'bottom-[3%] right-[2%]' },
]

function AuthStory() {
  return (
    <aside className="on-dark relative isolate hidden overflow-hidden border-r border-neutral-950 bg-neutral-950 text-white lg:flex lg:min-h-dvh lg:flex-col lg:px-10 lg:pb-6 lg:pt-7 xl:px-14 xl:pt-8">
      <div aria-hidden="true" className="panel-rules" />

      <div className="relative z-10 flex items-center gap-2.5">
        <BrandMarkArt className="size-10" />
        <span className="min-w-0">
          <span className="block font-display text-[1.65rem] font-bold leading-none tracking-[-0.05em]">
            Orrery
          </span>
          <span className="mt-1 block text-[0.625rem] font-bold uppercase tracking-[0.18em] text-white/85">
            Private ledger
          </span>
        </span>
      </div>

      <div className="relative z-10 mt-8 max-w-xl xl:mt-11">
        <h2 className="text-balance font-display text-[2.85rem] font-bold leading-[0.93] tracking-[-0.055em] sm:text-[3.2rem] xl:text-[3.75rem]">
          Money, held in
          <br />
          its own <span className="text-white">orbit.</span>
        </h2>
        <p className="mt-4 max-w-sm text-[0.8125rem] leading-5 text-white/70 xl:text-sm xl:leading-6">
          Income, expenses, accounts, and assets — each in its place, private to you and the people
          you invite.
        </p>
      </div>

      <div className="relative z-10 flex flex-1 items-center justify-center py-4">
        <div className="relative aspect-[5/4] w-full max-w-[29rem]">
          <svg viewBox="0 0 520 400" aria-hidden="true" className="absolute inset-0 size-full" fill="none">
            <circle cx="260" cy="200" r="184" stroke="#FFFFFF" strokeOpacity="0.07" />
            <circle cx="260" cy="200" r="140" stroke="#FFFFFF" strokeOpacity="0.16" strokeDasharray="2 7" />
            <circle cx="260" cy="200" r="92" stroke="#FFFFFF" strokeOpacity="0.12" />
            <path d="M260 8V392M68 200H452" stroke="#FFFFFF" strokeOpacity="0.08" />
            <ellipse cx="260" cy="200" rx="224" ry="84" transform="rotate(-24 260 200)" stroke="#FFFFFF" strokeOpacity="0.3" strokeWidth="1.2" />
            <ellipse cx="260" cy="200" rx="188" ry="68" transform="rotate(28 260 200)" stroke="#FFFFFF" strokeOpacity="0.18" strokeWidth="1.2" />
            <path d="M260 160A40 40 0 0 1 300 200" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.5" />
            <circle cx="469" cy="113" r="6" fill="#FFFFFF" />
            <circle cx="469" cy="113" r="12" stroke="#FFFFFF" strokeOpacity="0.3" />
            <circle cx="91" cy="309" r="4" fill="#9AC7F4" />
            <circle cx="426" cy="303" r="3" fill="#F4C95D" />
            <circle cx="126" cy="112" r="2.5" fill="#74D9AE" />
          </svg>

          <div className="absolute left-1/2 top-1/2 flex size-[6.4rem] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-neutral-200/60 bg-white text-neutral-950 xl:size-[7.2rem]">
            <span className="text-[0.5625rem] font-bold uppercase tracking-[0.16em] text-neutral-900/65">
              Net
            </span>
            <span className="font-display text-[1.1rem] font-bold leading-none tracking-[-0.04em] xl:text-[1.25rem]">
              worth
            </span>
          </div>

          {orbitCallouts.map((item) => (
            <div key={item.label} className={cn('absolute flex max-w-[9.5rem] items-start gap-2', item.position)}>
              <span className={cn('mt-1 size-2 shrink-0 rounded-[1px]', item.tone)} />
              <span className="min-w-0">
                <span className="block text-[0.6875rem] font-bold uppercase leading-4 tracking-[0.12em] text-white">
                  {item.label}
                </span>
                <span className="mt-0.5 block text-[0.6875rem] leading-4 text-white/60">{item.note}</span>
              </span>
            </div>
          ))}
        </div>
      </div>

      <p className="relative z-10 mt-3 flex items-center gap-2 border-t border-white/10 pt-4 text-[0.6875rem] leading-4 text-white/60">
        <ShieldCheck className="size-3.5 shrink-0 text-white" aria-hidden="true" />
        Manual-first by choice. Records stay visible only to you and the spaces you join.
      </p>
    </aside>
  )
}
