import {
  Check,
  Download,
  KeyRound,
  LockKeyhole,
  LogOut,
  RotateCcw,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { pluralize } from '../format'
import { useMockup } from '../use-mockup'
import { MemberAvatar } from '../components/glyphs'
import { PageHeader } from '../components/page-header'
import { Button, ConfirmDialog, FieldError } from '../components/ui'

type PasswordErrors = {
  current?: string
  next?: string
  confirm?: string
}

export function AccountSettingsPage() {
  const { user, spaces, updateDisplayName, signOut, resetDemo, pushToast } = useMockup()
  const navigate = useNavigate()

  // Keep the draft together with the name it was typed against, so a reset or
  // profile update elsewhere shows the fresh value without an effect.
  const [nameDraft, setNameDraft] = useState({
    source: user.displayName,
    value: user.displayName,
  })
  const displayName = nameDraft.source === user.displayName ? nameDraft.value : user.displayName
  const setDisplayName = (value: string) => setNameDraft({ source: user.displayName, value })
  const [nameError, setNameError] = useState<string | null>(null)

  const [currentPassword, setCurrentPassword] = useState('')
  const [nextPassword, setNextPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordErrors, setPasswordErrors] = useState<PasswordErrors>({})
  const [passwordSaved, setPasswordSaved] = useState(false)

  const [resetOpen, setResetOpen] = useState(false)

  const handleProfile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setNameError(null)
    const result = updateDisplayName(displayName)
    if (!result.ok) {
      setNameError(result.error)
      return
    }
    pushToast('Display name updated across your spaces.')
  }

  const handlePassword = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPasswordSaved(false)
    const nextErrors: PasswordErrors = {}
    if (!currentPassword) nextErrors.current = 'Enter your current password.'
    if (!nextPassword) nextErrors.next = 'Choose a new password.'
    else if (nextPassword.length < 8) nextErrors.next = 'Use at least 8 characters.'
    else if (nextPassword === currentPassword) {
      nextErrors.next = 'Choose a password that is different from the current one.'
    }
    if (!confirmPassword) nextErrors.confirm = 'Repeat the new password.'
    else if (confirmPassword !== nextPassword) nextErrors.confirm = 'The passwords do not match.'

    if (Object.keys(nextErrors).length > 0) {
      setPasswordErrors(nextErrors)
      return
    }

    setPasswordErrors({})
    setCurrentPassword('')
    setNextPassword('')
    setConfirmPassword('')
    setPasswordSaved(true)
    pushToast('Password updated in this preview. All other sessions would be revoked.')
  }

  const handleExport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      note: 'Synthetic Orrery preview data. Nothing here is real financial information.',
      user,
      spaces,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'orrery-preview-data.json'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    pushToast('Preview data exported as orrery-preview-data.json.')
  }

  const totals = spaces.reduce(
    (acc, space) => ({
      accounts: acc.accounts + space.accounts.length,
      transactions: acc.transactions + space.transactions.length,
      assets: acc.assets + space.assets.length,
    }),
    { accounts: 0, transactions: 0, assets: 0 },
  )

  const nameChanged = displayName.trim() !== user.displayName

  return (
    <div>
      <PageHeader
        title="Account settings"
        description="Profile, password, and data kept in this preview."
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

            <form onSubmit={handleProfile} noValidate className="mt-4 space-y-3.5">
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
                    maxLength={40}
                    value={displayName}
                    onChange={(event) => {
                      setDisplayName(event.target.value)
                      if (nameError) setNameError(null)
                    }}
                    aria-invalid={nameError ? 'true' : undefined}
                    aria-describedby={nameError ? 'profile-name-error' : 'profile-name-hint'}
                    className="field-input"
                  />
                  {nameError ? (
                    <FieldError id="profile-name-error">{nameError}</FieldError>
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
                {nameChanged && (
                  <button
                    type="button"
                    onClick={() => {
                      setDisplayName(user.displayName)
                      setNameError(null)
                    }}
                    className="inline-flex min-h-9 items-center rounded-[0.25rem] px-2.5 text-xs font-bold text-ink-soft transition-colors hover:bg-surface-muted hover:text-ink"
                  >
                    Undo change
                  </button>
                )}
                <Button type="submit" variant="primary" disabled={!nameChanged}>
                  <Check className="size-4" aria-hidden="true" />
                  Save display name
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

            <form onSubmit={handlePassword} noValidate className="mt-4 space-y-3.5">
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
                    setPasswordSaved(false)
                    if (passwordErrors.current) {
                      setPasswordErrors((current) => ({ ...current, current: undefined }))
                    }
                  }}
                  aria-invalid={passwordErrors.current ? 'true' : undefined}
                  aria-describedby={passwordErrors.current ? 'password-current-error' : undefined}
                  className="field-input"
                />
                {passwordErrors.current && (
                  <FieldError id="password-current-error">{passwordErrors.current}</FieldError>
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
                    value={nextPassword}
                    onChange={(event) => {
                      setNextPassword(event.target.value)
                      setPasswordSaved(false)
                      if (passwordErrors.next) {
                        setPasswordErrors((current) => ({ ...current, next: undefined }))
                      }
                    }}
                    aria-invalid={passwordErrors.next ? 'true' : undefined}
                    aria-describedby={passwordErrors.next ? 'password-new-error' : 'password-new-hint'}
                    className="field-input"
                  />
                  {passwordErrors.next ? (
                    <FieldError id="password-new-error">{passwordErrors.next}</FieldError>
                  ) : (
                    <p id="password-new-hint" className="field-hint">
                      At least 8 characters.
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
                      setPasswordSaved(false)
                      if (passwordErrors.confirm) {
                        setPasswordErrors((current) => ({ ...current, confirm: undefined }))
                      }
                    }}
                    aria-invalid={passwordErrors.confirm ? 'true' : undefined}
                    aria-describedby={passwordErrors.confirm ? 'password-confirm-error' : undefined}
                    className="field-input"
                  />
                  {passwordErrors.confirm && (
                    <FieldError id="password-confirm-error">{passwordErrors.confirm}</FieldError>
                  )}
                </div>
              </div>

              {passwordSaved && (
                <p className="flex items-center gap-2 rounded-[0.375rem] border border-neutral-600/25 bg-neutral-50 px-3.5 py-2.5 text-[0.8125rem] font-semibold text-neutral-800" role="status">
                  <Check className="size-4 shrink-0" aria-hidden="true" />
                  Password updated in this preview.
                </p>
              )}

              <div className="flex justify-end border-t border-line pt-3.5">
                <Button type="submit" variant="primary">
                  Update password
                </Button>
              </div>
              <p className="text-[0.6875rem] leading-4 text-ink-faint">
                Recovery isn’t available in this preview. Planned for after the MVP.
              </p>
            </form>
          </section>

          <section
            aria-labelledby="data-heading"
            className="rounded-panel border border-line bg-surface p-4 shadow-panel sm:p-5"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-control border border-neutral-600/20 bg-neutral-100 text-neutral-600">
                <Download className="size-[1.05rem]" aria-hidden="true" />
              </span>
              <div>
                <h2
                  id="data-heading"
                  className="font-display text-[1.1rem] font-bold leading-tight tracking-[-0.025em]"
                >
                  Preview data
                </h2>
                <p className="mt-0.5 text-[0.6875rem] leading-4 text-ink-soft">
                  Export it, or restore the original sample records.
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-3.5 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[0.8125rem] font-bold text-ink">Export as JSON</p>
                <p className="mt-0.5 max-w-md text-xs leading-5 text-ink-soft">
                  Your profile and every space with accounts, categories, entries, and assets at cost.
                </p>
              </div>
              <Button variant="secondary" className="shrink-0 self-start sm:self-center" onClick={handleExport}>
                <Download className="size-4" aria-hidden="true" />
                Export data
              </Button>
            </div>

            <div className="mt-4 flex flex-col gap-3.5 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[0.8125rem] font-bold text-ink">Reset demo data</p>
                <p className="mt-0.5 max-w-md text-xs leading-5 text-ink-soft">
                  Replaces this preview with the original sample data: 3 spaces and their records.
                </p>
              </div>
              <Button
                variant="danger-soft"
                className="shrink-0 self-start sm:self-center"
                onClick={() => setResetOpen(true)}
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Reset demo
              </Button>
            </div>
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
                Preview spaces
              </span>
              <div className="mt-4 flex items-center gap-3">
                <MemberAvatar member={{ name: user.displayName, tone: 'signal' }} size="lg" />
                <div className="min-w-0">
                  <h2
                    id="session-heading"
                    className="truncate font-display text-[1.25rem] font-bold leading-tight tracking-[-0.03em]"
                  >
                    {user.displayName}
                  </h2>
                  <p className="mt-0.5 truncate text-[0.6875rem] text-white/60">@{user.username}</p>
                </div>
              </div>

              <p className="mt-4 border-t border-white/10 pt-3.5 text-xs leading-5 text-white/65">
                Nothing is sent to a server. Synthetic records stay in this browser tab until reload
                or reset.
              </p>

              <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-white/10 pt-3.5">
                <div>
                  <dt className="text-[0.6875rem] text-white/60">Spaces</dt>
                  <dd className="figure mt-1 text-xl leading-none">{spaces.length}</dd>
                </div>
                <div>
                  <dt className="text-[0.6875rem] text-white/60">Accounts</dt>
                  <dd className="figure mt-1 text-xl leading-none">{totals.accounts}</dd>
                </div>
                <div>
                  <dt className="text-[0.6875rem] text-white/60">Entries</dt>
                  <dd className="figure mt-1 text-xl leading-none">{totals.transactions}</dd>
                </div>
              </dl>
              <p className="mt-2 text-[0.6875rem] leading-4 text-white/55">
                {totals.assets} {pluralize(totals.assets, 'asset')} at purchase cost
              </p>

              <Button
                variant="on-dark"
                fullWidth
                className="mt-4"
                onClick={() => {
                  signOut()
                  navigate('/login')
                }}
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

      {resetOpen && (
        <ConfirmDialog
          title="Reset demo data?"
          description="Every change you made to spaces, accounts, categories, transactions, assets, and members in this preview will be replaced with the original synthetic set. Your session stays signed in."
          confirmLabel="Reset demo data"
          onClose={() => setResetOpen(false)}
          onConfirm={() => {
            resetDemo()
            setResetOpen(false)
          }}
        >
          <div className="rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.8125rem] leading-5 text-ink-soft">
            This cannot be undone. Export your data first if you want to keep a copy.
          </div>
        </ConfirmDialog>
      )}
    </div>
  )
}
