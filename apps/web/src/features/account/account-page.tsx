import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Check, KeyRound, LockKeyhole, LogOut, ShieldCheck, UserRound } from 'lucide-react'
import { MemberAvatar } from '@/components/ui/glyphs'
import { PageHeader } from '@/components/layout/page-header'
import { Button, FieldError } from '@/components/ui/controls'
import { ApiError, changePassword } from '@/lib/api'
import { useAuth } from '@/features/auth/use-auth'
import { useLiveWorkspace } from '@/features/workspace/workspace-context'
import {
  useLiveAccounts,
  useLiveAssets,
  useLiveTransactionSummary,
} from '@/features/workspace/data'

function collectFieldErrors(error: ApiError): Record<string, string | undefined> {
  const next: Record<string, string | undefined> = {}
  for (const detail of error.details) next[detail.field] = detail.message
  return next
}

export function LiveAccountPage() {
  const { status, user, signOut, updateDisplayName } = useAuth()
  const { spaces, activeSpace } = useLiveWorkspace()
  const navigate = useNavigate()

  const [displayName, setDisplayName] = useState(user?.display_name ?? '')
  const [savingName, setSavingName] = useState(false)
  const [nameError, setNameError] = useState<string | null>(null)
  const [nameFieldError, setNameFieldError] = useState<string | undefined>(undefined)
  const [nameSaved, setNameSaved] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [changingPassword, setChangingPassword] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [passwordFieldErrors, setPasswordFieldErrors] = useState<Record<string, string | undefined>>({})
  const [passwordSaved, setPasswordSaved] = useState(false)

  const spaceId = activeSpace?.id
  const accountsQuery = useLiveAccounts(spaceId)
  const summaryQuery = useLiveTransactionSummary(spaceId)
  const assetsQuery = useLiveAssets(spaceId)

  useEffect(() => {
    document.title = 'Account settings — Orrery'
    return () => {
      document.title = 'Orrery — Personal finance in motion'
    }
  }, [])

  if (status === 'loading' || !user) {
    return <p className="text-sm text-ink-soft">Checking your session…</p>
  }

  const nameChanged = displayName.trim() !== user.display_name

  async function handleSaveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNameError(null)
    setNameFieldError(undefined)
    setNameSaved(false)
    setSavingName(true)
    try {
      await updateDisplayName(displayName)
      setNameSaved(true)
    } catch (err) {
      if (err instanceof ApiError) {
        const next = collectFieldErrors(err)
        setNameFieldError(next.display_name)
        setNameError(next.display_name ? null : err.message)
      } else {
        setNameError('Could not update your display name.')
      }
    } finally {
      setSavingName(false)
    }
  }

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPasswordError(null)
    setPasswordFieldErrors({})
    setPasswordSaved(false)
    if (newPassword !== confirmPassword) {
      setPasswordFieldErrors({ confirm_password: 'The passwords do not match.' })
      return
    }
    setChangingPassword(true)
    try {
      await changePassword({ current_password: currentPassword, new_password: newPassword })
      setPasswordSaved(true)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      await signOut().catch(() => undefined)
      navigate('/login', { replace: true })
    } catch (err) {
      if (err instanceof ApiError) {
        const next = collectFieldErrors(err)
        setPasswordFieldErrors(next)
        setPasswordError(
          Object.keys(next).length > 0
            ? null
            : err.code === 'invalid_credentials'
              ? 'Current password is incorrect.'
              : err.message,
        )
      } else {
        setPasswordError('Could not change your password.')
      }
    } finally {
      setChangingPassword(false)
    }
  }

  async function handleSignOut() {
    await signOut().catch(() => undefined)
    navigate('/login', { replace: true })
  }

  const accountCount = accountsQuery.data
    ? accountsQuery.data.accounts.filter((account) => !account.archived_at).length
    : null
  const entryCount = summaryQuery.data?.count ?? null
  const assetCount = assetsQuery.data ? assetsQuery.data.assets.length : null

  return (
    <div>
      <PageHeader
        title="Account settings"
        description="Manage your profile, password, and active session."
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="flex flex-col gap-4 xl:col-span-8">
          <section
            aria-labelledby="profile-heading"
            className="rounded-panel border border-line bg-surface p-4 shadow-panel sm:p-5"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-control border border-neutral-700/15 bg-neutral-100 text-neutral-800">
                <UserRound className="size-[1.05rem]" aria-hidden="true" />
              </span>
              <div>
                <h2
                  id="profile-heading"
                  className="font-display text-[1.1rem] font-bold leading-tight tracking-[-0.025em]"
                >
                  Profile
                </h2>
                <p className="mt-0.5 text-[0.6875rem] leading-4 text-ink-soft">
                  How you appear inside shared spaces.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveName} noValidate className="mt-4 space-y-3.5">
              {nameError && (
                <div
                  role="alert"
                  className="rounded-[0.375rem] border border-danger-600/25 bg-danger-50 px-3.5 py-2.5 text-xs font-semibold leading-5 text-danger-700"
                >
                  {nameError}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-display-name" className="field-label">
                    Display name
                  </label>
                  <input
                    id="profile-display-name"
                    name="displayName"
                    type="text"
                    autoComplete="name"
                    maxLength={80}
                    value={displayName}
                    onChange={(event) => {
                      setDisplayName(event.target.value)
                      setNameSaved(false)
                      if (nameFieldError || nameError) {
                        setNameFieldError(undefined)
                        setNameError(null)
                      }
                    }}
                    aria-invalid={nameFieldError ? 'true' : undefined}
                    aria-describedby={nameFieldError ? 'profile-name-error' : 'profile-name-hint'}
                    className="field-input"
                  />
                  {nameFieldError ? (
                    <FieldError id="profile-name-error">{nameFieldError}</FieldError>
                  ) : (
                    <p id="profile-name-hint" className="field-hint">
                      Shown on entries and member lists. Change it any time.
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="profile-username" className="field-label">
                    Username
                  </label>
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[0.9375rem] font-medium text-ink-faint"
                    >
                      @
                    </span>
                    <input
                      id="profile-username"
                      name="username"
                      type="text"
                      value={user.username}
                      readOnly
                      aria-describedby="profile-username-hint"
                      className="field-input cursor-default pl-8 pr-10 font-medium"
                    />
                    <LockKeyhole
                      className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
                      aria-hidden="true"
                    />
                  </div>
                  <p id="profile-username-hint" className="field-hint">
                    Read-only. Used for space invitations.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3.5">
                {nameSaved && !nameChanged && (
                  <p role="status" className="mr-auto inline-flex items-center gap-1.5 text-[0.6875rem] font-semibold text-ink-soft">
                    <Check className="size-3.5" aria-hidden="true" />
                    Display name updated.
                  </p>
                )}
                {nameChanged && (
                  <button
                    type="button"
                    onClick={() => {
                      setDisplayName(user.display_name)
                      setNameError(null)
                      setNameFieldError(undefined)
                      setNameSaved(false)
                    }}
                    className="inline-flex min-h-9 items-center rounded-[0.25rem] px-2.5 text-xs font-bold text-ink-soft transition-colors hover:bg-surface-muted hover:text-ink"
                  >
                    Undo change
                  </button>
                )}
                <Button type="submit" variant="primary" disabled={!nameChanged || savingName}>
                  <Check className="size-4" aria-hidden="true" />
                  {savingName ? 'Saving…' : 'Save display name'}
                </Button>
              </div>
            </form>
          </section>

          <section
            aria-labelledby="security-heading"
            className="rounded-panel border border-line bg-surface p-4 shadow-panel sm:p-5"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-control border border-neutral-600/20 bg-neutral-100 text-neutral-700">
                <KeyRound className="size-[1.05rem]" aria-hidden="true" />
              </span>
              <div>
                <h2
                  id="security-heading"
                  className="font-display text-[1.1rem] font-bold leading-tight tracking-[-0.025em]"
                >
                  Password
                </h2>
                <p className="mt-0.5 text-[0.6875rem] leading-4 text-ink-soft">
                  Changing it revokes every other session.
                </p>
              </div>
            </div>

            <form onSubmit={handleChangePassword} noValidate className="mt-4 space-y-3.5">
              {passwordError && (
                <div
                  role="alert"
                  className="rounded-[0.375rem] border border-danger-600/25 bg-danger-50 px-3.5 py-2.5 text-xs font-semibold leading-5 text-danger-700"
                >
                  {passwordError}
                </div>
              )}
              {passwordSaved && (
                <p
                  role="status"
                  className="flex items-center gap-2 rounded-[0.375rem] border border-neutral-600/25 bg-neutral-50 px-3.5 py-2.5 text-[0.8125rem] font-semibold text-neutral-800"
                >
                  <Check className="size-4 shrink-0" aria-hidden="true" />
                  Password updated. Redirecting to sign in…
                </p>
              )}

              <div>
                <label htmlFor="password-current" className="field-label">
                  Current password
                </label>
                <input
                  id="password-current"
                  name="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => {
                    setCurrentPassword(event.target.value)
                    if (passwordFieldErrors.current_password || passwordError) {
                      setPasswordFieldErrors((current) => ({ ...current, current_password: undefined }))
                      setPasswordError(null)
                    }
                  }}
                  aria-invalid={passwordFieldErrors.current_password ? 'true' : undefined}
                  aria-describedby={passwordFieldErrors.current_password ? 'password-current-error' : undefined}
                  className="field-input"
                />
                {passwordFieldErrors.current_password && (
                  <FieldError id="password-current-error">{passwordFieldErrors.current_password}</FieldError>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="password-new" className="field-label">
                    New password
                  </label>
                  <input
                    id="password-new"
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => {
                      setNewPassword(event.target.value)
                      if (passwordFieldErrors.new_password || passwordError) {
                        setPasswordFieldErrors((current) => ({ ...current, new_password: undefined }))
                        setPasswordError(null)
                      }
                    }}
                    aria-invalid={passwordFieldErrors.new_password ? 'true' : undefined}
                    aria-describedby={passwordFieldErrors.new_password ? 'password-new-error' : 'password-new-hint'}
                    className="field-input"
                  />
                  {passwordFieldErrors.new_password ? (
                    <FieldError id="password-new-error">{passwordFieldErrors.new_password}</FieldError>
                  ) : (
                    <p id="password-new-hint" className="field-hint">
                      12–128 characters.
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="password-confirm" className="field-label">
                    Repeat new password
                  </label>
                  <input
                    id="password-confirm"
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => {
                      setConfirmPassword(event.target.value)
                      if (passwordFieldErrors.confirm_password) {
                        setPasswordFieldErrors((current) => ({ ...current, confirm_password: undefined }))
                      }
                    }}
                    aria-invalid={passwordFieldErrors.confirm_password ? 'true' : undefined}
                    aria-describedby={passwordFieldErrors.confirm_password ? 'password-confirm-error' : undefined}
                    className="field-input"
                  />
                  {passwordFieldErrors.confirm_password && (
                    <FieldError id="password-confirm-error">{passwordFieldErrors.confirm_password}</FieldError>
                  )}
                </div>
              </div>

              <div className="flex justify-end border-t border-line pt-3.5">
                <Button type="submit" variant="primary" disabled={changingPassword}>
                  {changingPassword ? 'Updating…' : 'Update password'}
                </Button>
              </div>
              <p className="text-[0.6875rem] leading-4 text-ink-faint">
                Recovery isn’t available yet. Changing your password signs out every session, including this one.
              </p>
            </form>
          </section>
        </div>

        <div className="flex flex-col gap-4 xl:col-span-4">
          <section
            aria-labelledby="session-heading"
            className="on-dark relative isolate overflow-hidden rounded-panel border border-neutral-950/50 bg-neutral-900 p-5 text-white shadow-panel"
          >
            <div aria-hidden="true" className="panel-rules" />
            <div className="relative z-10">
              <span className="inline-flex items-center gap-1.5 rounded-[0.25rem] border border-white/15 bg-white/[0.06] px-2 py-1 text-[0.625rem] font-bold uppercase tracking-[0.11em] text-neutral-200">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Live session
              </span>
              <div className="mt-4 flex items-center gap-3">
                <MemberAvatar member={{ name: user.display_name, tone: 'signal' }} size="lg" />
                <div className="min-w-0">
                  <h2
                    id="session-heading"
                    className="truncate font-display text-[1.25rem] font-bold leading-tight tracking-[-0.03em]"
                  >
                    {user.display_name}
                  </h2>
                  <p className="mt-0.5 truncate text-[0.6875rem] text-white/60">@{user.username}</p>
                </div>
              </div>

              <p className="mt-4 border-t border-white/10 pt-3.5 text-xs leading-5 text-white/65">
                Signed in with the Orrery API. Your session lives in an HttpOnly cookie on this
                device and syncs every space you belong to.
              </p>

              <p className="mt-4 border-t border-white/10 pt-3.5 text-[0.6875rem] text-white/60">
                In {activeSpace?.name ?? 'your active space'}
              </p>
              <dl className="mt-2 grid grid-cols-3 gap-3">
                <div>
                  <dt className="text-[0.6875rem] text-white/60">Accounts</dt>
                  <dd className="figure mt-1 text-xl leading-none">
                    {accountCount === null ? '—' : accountCount}
                  </dd>
                </div>
                <div>
                  <dt className="text-[0.6875rem] text-white/60">Entries</dt>
                  <dd className="figure mt-1 text-xl leading-none">
                    {entryCount === null ? '—' : entryCount}
                  </dd>
                </div>
                <div>
                  <dt className="text-[0.6875rem] text-white/60">Assets</dt>
                  <dd className="figure mt-1 text-xl leading-none">
                    {assetCount === null ? '—' : assetCount}
                  </dd>
                </div>
              </dl>
              <p className="mt-2 text-[0.6875rem] leading-4 text-white/55">
                {assetCount === null ? 'Assets at purchase cost' : `${assetCount} ${assetCount === 1 ? 'asset' : 'assets'} at purchase cost`}
                {' · '}
                {spaces.length} {spaces.length === 1 ? 'space' : 'spaces'} on this account
              </p>

              <Button
                variant="on-dark"
                fullWidth
                className="mt-4"
                onClick={() => void handleSignOut()}
              >
                <LogOut className="size-4" aria-hidden="true" />
                Sign out
              </Button>
            </div>
          </section>

          <section
            aria-labelledby="privacy-heading"
            className="rounded-panel border border-line bg-surface p-4 shadow-panel sm:p-5"
          >
            <h2
              id="privacy-heading"
              className="font-display text-[1.05rem] font-bold leading-tight tracking-[-0.025em]"
            >
              Privacy, plainly
            </h2>
            <ul className="mt-3 space-y-2.5 border-t border-line pt-3 text-[0.8125rem] leading-5 text-ink-soft">
              <li className="flex gap-2.5">
                <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-[1px] bg-neutral-700" />
                Records are never used for advertising or analytics.
              </li>
              <li className="flex gap-2.5">
                <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-[1px] bg-neutral-700" />
                Only space members can see its records. Sharing never means sharing a login.
              </li>
              <li className="flex gap-2.5">
                <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-[1px] bg-neutral-700" />
                No bank connections, card numbers, or brokerage credentials are requested.
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}
