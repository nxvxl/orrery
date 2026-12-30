import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Check,
  Clock3,
  Coins,
  Crown,
  LogOut,
  Mail,
  Plus,
  ShieldCheck,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react'
import { ROLES, ROLE_LABEL } from '@/lib/catalog'
import { formatDate, pluralize } from '@/lib/format'
import { MemberAvatar, SpaceMark } from '@/components/ui/glyphs'
import { PageHeader } from '@/components/layout/page-header'
import {
  Button,
  ConfirmDialog,
  FieldError,
  IconButton,
  Modal,
  Pill,
  Select,
} from '@/components/ui/controls'
import {
  acceptInvitation,
  ApiError,
  declineInvitation,
  deleteSpace,
  getOverview,
  inviteMember,
  leaveSpace,
  listInbox,
  listMembers,
  listSpaceInvitations,
  removeMember,
  revokeInvitation,
  transferOwnership,
  updateMemberRole,
  updateSpace,
  type Invitation,
  type Member,
  type Space,
  type SpaceRole,
  type User,
} from '@/lib/api'
import { cn } from '@/lib/cn'
import { useAuth } from '@/features/auth/use-auth'
import { useLiveWorkspace } from '@/features/workspace/workspace-context'
import { LiveSpaceModal } from './space-modal'
import {
  CURRENCY_FALLBACK,
  TIMEZONE_FALLBACK,
  currencyLabel,
  defaultTimezone,
  supportedValues,
  timezoneLabel,
} from '@/features/workspace/data'

function friendlyError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'base_currency_locked':
        return 'Base currency is locked because accounts or assets already exist in this space.'
      case 'owner_must_transfer':
        return 'Transfer ownership before leaving this space.'
      case 'target_must_be_editor':
        return 'Ownership can only be transferred to an editor.'
      case 'user_not_found':
        return 'No user with that username exists.'
      case 'invitation_not_pending':
        return 'That invitation is no longer pending.'
      case 'invitation_expired':
        return 'That invitation has expired.'
      default:
        return error.message
    }
  }
  return fallback
}

function fieldErrorsFrom(error: ApiError): Record<string, string | undefined> {
  const next: Record<string, string | undefined> = {}
  for (const detail of error.details) next[detail.field] = detail.message
  return next
}

export function LiveSpacesPage() {
  const { user } = useAuth()
  const { spaces, activeSpace, isPending: spacesPending, selectSpace, clearSpace } = useLiveWorkspace()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const [createOpen, setCreateOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Spaces — Orrery'
    return () => {
      document.title = 'Orrery — Personal finance in motion'
    }
  }, [])

  const spaceId = activeSpace?.id
  const isOwner = activeSpace?.role === 'owner'

  const membersQuery = useQuery({
    queryKey: ['live', 'members', spaceId],
    queryFn: () => listMembers(spaceId!),
    enabled: Boolean(spaceId),
  })
  const invitationsQuery = useQuery({
    queryKey: ['live', 'space-invitations', spaceId],
    queryFn: () => listSpaceInvitations(spaceId!),
    enabled: Boolean(spaceId) && isOwner,
  })
  const inboxQuery = useQuery({
    queryKey: ['live', 'inbox'],
    queryFn: listInbox,
  })
  const overviewQuery = useQuery({
    queryKey: ['live', 'overview', spaceId],
    queryFn: () => getOverview(spaceId!),
    enabled: Boolean(spaceId),
  })

  const members = useMemo(() => membersQuery.data ?? [], [membersQuery.data])
  const invitations = useMemo(() => invitationsQuery.data ?? [], [invitationsQuery.data])
  const inbox = useMemo(() => inboxQuery.data ?? [], [inboxQuery.data])
  const transferCandidates = members.filter((member) => member.role === 'editor')

  async function refreshAll() {
    await queryClient.invalidateQueries({ queryKey: ['live'] })
  }

  async function runInboxAction(key: string, action: () => Promise<void>) {
    setError(null)
    setNotice(null)
    setBusyKey(key)
    try {
      await action()
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusyKey(null)
    }
  }

  async function handleAccept(invitation: Invitation) {
    await runInboxAction(`inbox-${invitation.id}`, async () => {
      await acceptInvitation(invitation.id)
      selectSpace(invitation.space_id)
      await refreshAll()
      setNotice(`You joined ${invitation.space_name}.`)
    })
  }

  async function handleDecline(invitation: Invitation) {
    await runInboxAction(`inbox-${invitation.id}`, async () => {
      await declineInvitation(invitation.id)
      await refreshAll()
      setNotice(`Declined invitation to ${invitation.space_name}.`)
    })
  }

  async function handleSpaceDeleted(deletedName: string) {
    clearSpace()
    await queryClient.invalidateQueries({ queryKey: ['live'] })
    setError(null)
    setNotice(`${deletedName} and all of its records were deleted.`)
  }

  const hasAccounts = overviewQuery.data?.has_accounts ?? false
  const hasAssets = overviewQuery.data?.has_assets ?? false
  const currencyLocked = hasAccounts || hasAssets
  const lockedBy = hasAccounts && hasAssets
    ? 'accounts and assets'
    : hasAccounts
      ? 'accounts'
      : hasAssets
        ? 'assets'
        : null

  return (
    <div>
      <PageHeader
        title="Spaces"
        description="Create and manage separate workspaces for different areas of your finances."
        actions={
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
            New space
          </Button>
        }
      />

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start justify-between gap-3 rounded-control border border-neutral-950/20 bg-danger-50 px-4 py-3 text-sm font-semibold text-danger-700"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="mb-4 flex items-start justify-between gap-3 rounded-control border border-line bg-surface px-4 py-3 text-sm font-semibold text-ink shadow-panel"
        >
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {inbox.length > 0 && (
        <section className="on-dark relative isolate mb-4 overflow-hidden rounded-panel border border-neutral-950/50 bg-neutral-900 p-5 text-white shadow-panel">
          <div aria-hidden="true" className="panel-rules" />
          <div className="relative z-10">
            <p className="flex items-center gap-2 text-[0.625rem] font-bold uppercase tracking-[0.18em] text-white/60">
              <Mail className="size-3.5" aria-hidden="true" />
              Invitation inbox · {inbox.length}
            </p>
            <ul className="mt-2 divide-y divide-white/10">
              {inbox.map((invitation) => (
                <li
                  key={invitation.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="text-[0.8125rem] font-bold">{invitation.space_name}</p>
                    <p className="mt-0.5 text-xs text-white/65">
                      @{invitation.inviter_username} invited you as {ROLE_LABEL[invitation.role]} ·
                      expires {formatDate(invitation.expires_at.slice(0, 10), 'medium')}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="accent"
                      size="sm"
                      disabled={busyKey === `inbox-${invitation.id}`}
                      onClick={() => void handleAccept(invitation)}
                    >
                      <Check className="size-3.5" aria-hidden="true" />
                      Accept
                    </Button>
                    <Button
                      variant="on-dark"
                      size="sm"
                      disabled={busyKey === `inbox-${invitation.id}`}
                      onClick={() => void handleDecline(invitation)}
                    >
                      Decline
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {spacesPending ? (
        <p className="text-sm text-ink-soft">Loading spaces…</p>
      ) : !activeSpace ? (
        <section className="rounded-panel border border-line bg-surface p-6 shadow-panel">
          <h2 className="font-display text-2xl font-bold tracking-tight">No spaces yet</h2>
          <p className="mt-2 text-sm leading-6 text-ink-soft">
            Create a space to start a separate set of books.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <aside className="flex flex-col gap-4 xl:col-span-4">
            <section
              aria-labelledby="your-spaces-heading"
              className="rounded-panel border border-line bg-surface p-2.5 shadow-panel"
            >
              <div className="flex items-center justify-between gap-3 px-1.5 pb-2 pt-1">
                <h2
                  id="your-spaces-heading"
                  className="font-display text-[1.05rem] font-bold leading-tight tracking-[-0.025em]"
                >
                  Your spaces
                </h2>
                <Pill tone="neutral">{spaces.length}</Pill>
              </div>
              <ul className="space-y-0.5">
                {spaces.map((space) => {
                  const selected = space.id === activeSpace.id
                  const showMembers = selected && membersQuery.data
                  return (
                    <li key={space.id}>
                      <button
                        type="button"
                        aria-current={selected ? 'true' : undefined}
                        onClick={() => {
                          if (!selected) selectSpace(space.id)
                        }}
                        className={cn(
                          'flex min-h-14 w-full items-center gap-2.5 rounded-control border px-2 py-2 text-left transition-colors',
                          selected
                            ? 'border-neutral-800/25 bg-neutral-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),inset_0_0_0_1px_rgba(0,0,0,0.12)]'
                            : 'border-transparent hover:bg-surface-soft',
                        )}
                      >
                        <SpaceMark name={space.name} size="md" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[0.8125rem] font-bold text-ink">
                            {space.name}
                          </span>
                          <span className="mt-0.5 block truncate text-[0.6875rem] leading-4 text-ink-soft">
                            {space.base_currency ?? 'No currency'} · {ROLE_LABEL[space.role]}
                            {showMembers && members.length > 0
                              ? ` · ${members.length} ${pluralize(members.length, 'member')}`
                              : ''}
                          </span>
                        </span>
                        {selected && (
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-[0.2rem] bg-neutral-900 text-white">
                            <Check className="size-3" strokeWidth={2.6} aria-hidden="true" />
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="mt-1.5 flex min-h-11 w-full items-center gap-2.5 rounded-control border border-dashed border-line-strong px-2.5 py-2 text-left text-[0.8125rem] font-bold text-neutral-700 transition-colors hover:border-neutral-700/50 hover:bg-neutral-50"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-[0.3rem] border border-neutral-700/15 bg-neutral-200 text-neutral-900">
                  <Plus className="size-4" strokeWidth={2.4} aria-hidden="true" />
                </span>
                Create another space
              </button>
            </section>

            <section
              aria-labelledby="spaces-principle-heading"
              className="rounded-panel border border-line bg-surface p-4 shadow-panel sm:p-5"
            >
              <h2
                id="spaces-principle-heading"
                className="font-display text-[1.05rem] font-bold leading-tight tracking-[-0.025em]"
              >
                Separate, never mixed
              </h2>
              <ul className="mt-3 space-y-2.5 border-t border-line pt-3 text-[0.8125rem] leading-5 text-ink-soft">
                <li className="flex gap-2.5">
                  <Coins className="mt-0.5 size-3.5 shrink-0 text-neutral-700" aria-hidden="true" />
                  One base currency per space. No exchange rates or conversion.
                </li>
                <li className="flex gap-2.5">
                  <Clock3 className="mt-0.5 size-3.5 shrink-0 text-neutral-700" aria-hidden="true" />
                  One reporting timezone. Dates read in the space’s own zone.
                </li>
                <li className="flex gap-2.5">
                  <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-neutral-700" aria-hidden="true" />
                  Only members see a space. Invitations grant nothing until accepted.
                </li>
              </ul>
            </section>
          </aside>

          <div className="flex flex-col gap-4 xl:col-span-8">
            {!activeSpace.onboarding_complete && (
              <section className="flex flex-col gap-3 rounded-panel border border-neutral-950 bg-neutral-900 p-5 text-white shadow-panel sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-display text-xl font-bold tracking-tight">
                    Finish setting up {activeSpace.name}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-white/65">
                    Choose a base currency and timezone before adding accounts, transactions, or assets.
                  </p>
                </div>
                <Button
                  variant="accent"
                  className="shrink-0 self-start sm:self-auto"
                  onClick={() => navigate(`/onboarding?space=${activeSpace.id}`)}
                >
                  Continue setup
                </Button>
              </section>
            )}

            <SpaceDetailsCard
              key={`details-${activeSpace.id}`}
              space={activeSpace}
              currencyLocked={currencyLocked}
              lockedBy={lockedBy}
              onSaved={() => void refreshAll()}
            />

            <MembersCard
              key={`members-${activeSpace.id}-${user?.id ?? 'anon'}`}
              space={activeSpace}
              user={user}
              members={members}
              membersPending={membersQuery.isPending}
              membersError={membersQuery.error}
              invitations={invitations}
              invitationsPending={isOwner && invitationsQuery.isPending}
              isOwner={isOwner}
              onNotice={setNotice}
              onError={setError}
            />

            {isOwner && transferCandidates.length > 0 && (
              <TransferOwnershipCard
                key={`transfer-${activeSpace.id}`}
                space={activeSpace}
                candidates={transferCandidates}
                onNotice={setNotice}
                onError={setError}
              />
            )}

            {isOwner ? (
              <DeleteSpaceCard
                key={`delete-${activeSpace.id}`}
                space={activeSpace}
                memberCount={members.length}
                spacesCount={spaces.length}
                onCreate={() => setCreateOpen(true)}
                onDeleted={() => void handleSpaceDeleted(activeSpace.name)}
                onError={setError}
              />
            ) : (
              <LeaveSpaceCard
                key={`leave-${activeSpace.id}`}
                space={activeSpace}
                onLeft={async () => {
                  clearSpace()
                  await refreshAll()
                  setNotice(`You left ${activeSpace.name}.`)
                }}
                onError={setError}
              />
            )}
          </div>
        </div>
      )}

      {createOpen && <LiveSpaceModal onClose={() => setCreateOpen(false)} />}
    </div>
  )
}

function SpaceDetailsCard({
  space,
  currencyLocked,
  lockedBy,
  onSaved,
}: {
  space: Space
  currencyLocked: boolean
  lockedBy: string | null
  onSaved: () => void
}) {
  const currencies = useMemo(() => {
    const list = supportedValues('currency', CURRENCY_FALLBACK)
    return space.base_currency && !list.includes(space.base_currency)
      ? [space.base_currency, ...list]
      : list
  }, [space.base_currency])
  const timezones = useMemo(() => {
    const list = supportedValues('timeZone', TIMEZONE_FALLBACK)
    const withUtc = list.includes('UTC') ? list : ['UTC', ...list]
    return space.timezone && !withUtc.includes(space.timezone)
      ? [space.timezone, ...withUtc]
      : withUtc
  }, [space.timezone])

  const isOwner = space.role === 'owner'
  const [name, setName] = useState(space.name)
  const [currency, setCurrency] = useState(space.base_currency ?? 'USD')
  const [timezone, setTimezone] = useState(space.timezone ?? defaultTimezone())
  const [saving, setSaving] = useState(false)
  const [detailsError, setDetailsError] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({})
  const [saved, setSaved] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setDetailsError(null)
    setNameError(null)
    setFieldErrors({})
    setSaved(false)
    const cleanName = name.trim()
    if (!cleanName) {
      setNameError('Give the space a name.')
      return
    }
    setSaving(true)
    try {
      await updateSpace(space.id, {
        name: cleanName,
        base_currency: currency,
        timezone,
      })
      setSaved(true)
      onSaved()
    } catch (err) {
      if (err instanceof ApiError) {
        const fields = fieldErrorsFrom(err)
        setFieldErrors(fields)
        setNameError(fields.name ?? null)
        const summary =
          fields.base_currency ??
          fields.timezone ??
          (fields.name ? null : friendlyError(err, 'Could not save space settings.'))
        setDetailsError(summary)
      } else {
        setDetailsError('Could not save space settings.')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      aria-labelledby="space-details-heading"
      className="rounded-panel border border-line bg-surface p-4 shadow-panel sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <SpaceMark name={name.trim() || space.name} size="lg" />
          <div className="min-w-0">
            <h2
              id="space-details-heading"
              className="font-display text-[1.1rem] font-bold leading-tight tracking-[-0.025em]"
            >
              Space details
            </h2>
            <p className="mt-0.5 text-[0.6875rem] leading-4 text-ink-soft">
              Name, base currency, and reporting timezone.
            </p>
          </div>
        </div>
        <Pill
          tone={space.role === 'owner' ? 'positive' : space.role === 'editor' ? 'info' : 'neutral'}
          className="w-fit shrink-0"
        >
          {ROLE_LABEL[space.role]}
        </Pill>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-4">
        {detailsError && (
          <div
            role="alert"
            className="mb-3.5 rounded-[0.375rem] border border-danger-600/25 bg-danger-50 px-3.5 py-2.5 text-[0.8125rem] font-medium leading-5 text-danger-700"
          >
            {detailsError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="space-name" className="field-label">
              Space name
            </label>
            <input
              id="space-name"
              name="spaceName"
              type="text"
              maxLength={80}
              value={name}
              disabled={!isOwner}
              onChange={(event) => {
                setName(event.target.value)
                setSaved(false)
                if (nameError) setNameError(null)
                if (fieldErrors.name) setFieldErrors((current) => ({ ...current, name: undefined }))
              }}
              aria-invalid={nameError ? 'true' : undefined}
              aria-describedby={nameError ? 'space-name-error' : undefined}
              className="field-input"
            />
            {nameError && <FieldError id="space-name-error">{nameError}</FieldError>}
          </div>

          <div>
            <label htmlFor="space-currency" className="field-label">
              Base currency
            </label>
            <Select
              id="space-currency"
              value={currency}
              disabled={!isOwner || currencyLocked}
              onChange={(event) => {
                setCurrency(event.target.value)
                setSaved(false)
                if (fieldErrors.base_currency) {
                  setFieldErrors((current) => ({ ...current, base_currency: undefined }))
                }
              }}
              aria-describedby="space-currency-hint"
            >
              {currencies.map((code) => (
                <option key={code} value={code}>
                  {currencyLabel(code)}
                </option>
              ))}
            </Select>
            <p id="space-currency-hint" className="field-hint">
              {!isOwner
                ? 'Only the space owner can change this.'
                : currencyLocked && lockedBy
                  ? `Locked because this space already has ${lockedBy}. Every amount here stays in ${space.base_currency ?? currency}.`
                  : 'Can be changed until this space has an account or asset.'}
            </p>
          </div>

          <div>
            <label htmlFor="space-timezone" className="field-label">
              Reporting timezone
            </label>
            <Select
              id="space-timezone"
              value={timezone}
              disabled={!isOwner}
              onChange={(event) => {
                setTimezone(event.target.value)
                setSaved(false)
                if (fieldErrors.timezone) {
                  setFieldErrors((current) => ({ ...current, timezone: undefined }))
                }
              }}
              aria-describedby="space-timezone-hint"
            >
              {timezones.map((zone) => (
                <option key={zone} value={zone}>
                  {timezoneLabel(zone)}
                </option>
              ))}
            </Select>
            <p id="space-timezone-hint" className="field-hint">
              {isOwner
                ? 'Existing dates keep their calendar day; reports read them in this zone.'
                : 'Only the space owner can change this.'}
            </p>
          </div>
        </div>

        {isOwner ? (
          <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-line pt-3.5">
            {saved && !detailsError && !nameError && (
              <p role="status" className="mr-auto inline-flex items-center gap-1.5 text-[0.6875rem] font-semibold text-ink-soft">
                <Check className="size-3.5" aria-hidden="true" />
                Details saved.
              </p>
            )}
            <Button type="submit" variant="primary" disabled={saving}>
              <Check className="size-4" aria-hidden="true" />
              {saving ? 'Saving…' : 'Save details'}
            </Button>
          </div>
        ) : (
          <p className="mt-4 rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.8125rem] leading-5 text-ink-soft">
            You are {space.role === 'editor' ? 'an editor' : 'a viewer'} here, so details are
            read-only. The owner manages settings and members.
          </p>
        )}
      </form>
    </section>
  )
}

function MembersCard({
  space,
  user,
  members,
  membersPending,
  membersError,
  invitations,
  invitationsPending,
  isOwner,
  onNotice,
  onError,
}: {
  space: Space
  user: User | null
  members: Member[]
  membersPending: boolean
  membersError: unknown
  invitations: Invitation[]
  invitationsPending: boolean
  isOwner: boolean
  onNotice: (message: string) => void
  onError: (message: string) => void
}) {
  const queryClient = useQueryClient()
  const [inviteUsername, setInviteUsername] = useState('')
  const [inviteRole, setInviteRole] = useState<Exclude<SpaceRole, 'owner'>>('editor')
  const [inviteError, setInviteError] = useState<string | null>(null)
  const [inviteFieldErrors, setInviteFieldErrors] = useState<Record<string, string | undefined>>({})
  const [inviting, setInviting] = useState(false)
  const [roleBusyId, setRoleBusyId] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Member | null>(null)
  const [revoking, setRevoking] = useState<Invitation | null>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)

  const orderedMembers = useMemo(
    () =>
      [...members].sort((a, b) => {
        const rank = (member: Member) =>
          member.role === 'owner' ? 0 : member.user_id === user?.id ? 1 : 2
        return rank(a) - rank(b) || a.joined_at.localeCompare(b.joined_at)
      }),
    [members, user?.id],
  )

  async function refreshAll() {
    await queryClient.invalidateQueries({ queryKey: ['live'] })
  }

  const displayNameOf = (member: Member) => member.display_name || member.username

  async function handleInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setInviteError(null)
    setInviteFieldErrors({})
    const cleanUsername = inviteUsername.trim().replace(/^@/, '')
    if (!cleanUsername) {
      setInviteFieldErrors({ username: 'Enter a username to invite.' })
      return
    }
    setInviting(true)
    try {
      await inviteMember(space.id, { username: cleanUsername, role: inviteRole })
      setInviteUsername('')
      await refreshAll()
      onNotice(`Invitation sent to @${cleanUsername} as ${ROLE_LABEL[inviteRole]}.`)
    } catch (err) {
      if (err instanceof ApiError) {
        const fields = fieldErrorsFrom(err)
        setInviteFieldErrors(fields)
        setInviteError(fields.username || fields.role ? null : friendlyError(err, 'Could not send invitation.'))
      } else {
        setInviteError('Could not send invitation.')
      }
    } finally {
      setInviting(false)
    }
  }

  async function handleRoleChange(member: Member, role: Exclude<SpaceRole, 'owner'>) {
    setRoleBusyId(member.user_id)
    try {
      await updateMemberRole(space.id, member.user_id, role)
      await refreshAll()
      onNotice(`${displayNameOf(member)} is now ${role === 'editor' ? 'an editor' : 'a viewer'}.`)
    } catch (err) {
      onError(friendlyError(err))
    } finally {
      setRoleBusyId(null)
    }
  }

  async function handleRemove() {
    if (!removing) return
    setConfirmBusy(true)
    try {
      await removeMember(space.id, removing.user_id)
      const name = displayNameOf(removing)
      setRemoving(null)
      await refreshAll()
      onNotice(`${name} removed from ${space.name}.`)
    } catch (err) {
      setRemoving(null)
      onError(friendlyError(err))
    } finally {
      setConfirmBusy(false)
    }
  }

  async function handleRevoke() {
    if (!revoking) return
    setConfirmBusy(true)
    try {
      await revokeInvitation(space.id, revoking.id)
      const username = revoking.invitee_username
      setRevoking(null)
      await refreshAll()
      onNotice(`Invitation for @${username} revoked.`)
    } catch (err) {
      setRevoking(null)
      onError(friendlyError(err))
    } finally {
      setConfirmBusy(false)
    }
  }

  return (
    <>
      <section
        aria-labelledby="members-heading"
        className="overflow-hidden rounded-panel border border-line bg-surface shadow-panel"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <div>
            <h2
              id="members-heading"
              className="font-display text-[1.1rem] font-bold leading-tight tracking-[-0.025em]"
            >
              People in {space.name}
            </h2>
            <p className="mt-0.5 text-[0.6875rem] leading-4 text-ink-soft">
              Everyone uses their own login. Roles decide who can change records.
            </p>
          </div>
          <Pill tone="neutral">
            {members.length} {pluralize(members.length, 'member')}
            {invitations.length > 0 ? ` · ${invitations.length} pending` : ''}
          </Pill>
        </div>

        {membersPending ? (
          <p className="px-4 py-5 text-sm text-ink-soft sm:px-5">Loading members…</p>
        ) : membersError ? (
          <p role="alert" className="px-4 py-5 text-sm font-semibold text-danger-700 sm:px-5">
            {friendlyError(membersError, 'Could not load members.')}
          </p>
        ) : (
          <ul className="divide-y divide-line/80">
            {orderedMembers.map((member) => {
              const isSelf = member.user_id === user?.id
              const canManage = isOwner && !isSelf && member.role !== 'owner'
              const name = displayNameOf(member)
              const tone = isSelf ? 'ink' : member.role === 'owner' ? 'graphite' : 'mist'
              return (
                <li
                  key={member.user_id}
                  className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:px-5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <MemberAvatar member={{ name, tone }} size="md" />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.8125rem] font-bold text-ink">
                        <span className="truncate">{name}</span>
                        {isSelf && <Pill tone="ink">You</Pill>}
                      </p>
                      <p className="mt-0.5 truncate text-[0.6875rem] text-ink-soft">@{member.username}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-line/70 pt-2.5 sm:justify-end sm:border-t-0 sm:pt-0">
                    {canManage ? (
                      <>
                        <Select
                          aria-label={`Role for ${name}`}
                          value={member.role}
                          disabled={roleBusyId === member.user_id}
                          onChange={(event) =>
                            void handleRoleChange(
                              member,
                              event.target.value as Exclude<SpaceRole, 'owner'>,
                            )
                          }
                          className="!min-h-10 !w-[8.5rem] !py-1.5 !text-[0.8125rem]"
                        >
                          {ROLES.map((role) => (
                            <option key={role.value} value={role.value}>
                              {role.label}
                            </option>
                          ))}
                        </Select>
                        <IconButton
                          label={`Remove ${name} from ${space.name}`}
                          tone="danger"
                          size="sm"
                          disabled={roleBusyId === member.user_id}
                          onClick={() => setRemoving(member)}
                        >
                          <UserMinus className="size-4" aria-hidden="true" />
                        </IconButton>
                      </>
                    ) : (
                      <Pill
                        tone={
                          member.role === 'owner'
                            ? 'positive'
                            : member.role === 'editor'
                              ? 'info'
                              : 'neutral'
                        }
                      >
                        {ROLE_LABEL[member.role]}
                      </Pill>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        {(invitations.length > 0 || invitationsPending) && (
          <div className="border-t border-line">
            <div className="flex items-center gap-2 bg-surface-soft px-4 py-2 sm:px-5">
              <Mail className="size-3.5 text-ink-faint" aria-hidden="true" />
              <h3 className="text-[0.625rem] font-bold uppercase tracking-[0.12em] text-ink-soft">
                Pending invitations
              </h3>
            </div>
            {invitationsPending ? (
              <p className="px-4 py-3 text-sm text-ink-soft sm:px-5">Loading pending invitations…</p>
            ) : (
              <ul className="divide-y divide-line/80">
                {invitations.map((invite) => (
                  <li
                    key={invite.id}
                    className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:px-5"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-control border border-dashed border-line-strong bg-surface-soft text-ink-soft">
                        <Mail className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[0.8125rem] font-bold text-ink">
                          @{invite.invitee_username}
                        </p>
                        <p className="mt-0.5 text-[0.6875rem] leading-4 text-ink-soft">
                          Invited as {ROLE_LABEL[invite.role]} · expires{' '}
                          {formatDate(invite.expires_at.slice(0, 10), 'medium')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 sm:justify-end">
                      <Pill tone="outline">Pending · {ROLE_LABEL[invite.role]}</Pill>
                      {isOwner && (
                        <IconButton
                          label={`Revoke invitation for @${invite.invitee_username}`}
                          tone="danger"
                          size="sm"
                          onClick={() => setRevoking(invite)}
                        >
                          <X className="size-4" aria-hidden="true" />
                        </IconButton>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {isOwner ? (
          <form
            onSubmit={handleInvite}
            noValidate
            className="border-t border-line bg-surface-soft px-4 py-4 sm:px-5"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-control border border-white/25 bg-neutral-900 text-white">
                <UserPlus className="size-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-display text-[1rem] font-bold leading-tight tracking-[-0.02em]">
                  Invite someone
                </h3>
                <p className="mt-0.5 text-[0.6875rem] leading-4 text-ink-soft">
                  They need an existing Orrery username. No email is sent.
                </p>
              </div>
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_8.5rem_auto] sm:items-end">
              <div>
                <label htmlFor="invite-username" className="field-label">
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
                    id="invite-username"
                    name="inviteUsername"
                    type="text"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="e.g. mira"
                    value={inviteUsername}
                    onChange={(event) => {
                      setInviteUsername(event.target.value)
                      if (inviteError) setInviteError(null)
                      if (inviteFieldErrors.username) {
                        setInviteFieldErrors((current) => ({ ...current, username: undefined }))
                      }
                    }}
                    aria-invalid={inviteError || inviteFieldErrors.username ? 'true' : undefined}
                    aria-describedby={inviteError ? 'invite-error' : undefined}
                    className="field-input pl-8"
                  />
                </div>
                {inviteFieldErrors.username && <FieldError>{inviteFieldErrors.username}</FieldError>}
              </div>
              <div>
                <label htmlFor="invite-role" className="field-label">
                  Role
                </label>
                <Select
                  id="invite-role"
                  value={inviteRole}
                  onChange={(event) =>
                    setInviteRole(event.target.value as Exclude<SpaceRole, 'owner'>)
                  }
                >
                  {ROLES.map((role) => (
                    <option key={role.value} value={role.value}>
                      {role.label}
                    </option>
                  ))}
                </Select>
              </div>
              <Button
                type="submit"
                variant="primary"
                className="w-full sm:w-auto"
                disabled={inviting || !inviteUsername.trim()}
              >
                {inviting ? 'Sending…' : 'Send invite'}
              </Button>
            </div>
            {inviteError && (
              <div id="invite-error" className="mt-2">
                <FieldError>{inviteError}</FieldError>
              </div>
            )}
            <p className="mt-2.5 text-[0.6875rem] leading-4 text-ink-soft">
              Editors add and change records. Viewers are read-only. Invites expire after 7 days and
              grant no access until accepted.
            </p>
          </form>
        ) : (
          <p className="border-t border-line bg-surface-soft px-4 py-3.5 text-[0.8125rem] leading-5 text-ink-soft sm:px-5">
            Only the space owner can invite people, change roles, or remove members. You are{' '}
            {space.role === 'editor' ? 'an editor' : 'a viewer'} here.
          </p>
        )}
      </section>

      {removing && (
        <ConfirmDialog
          title={`Remove ${displayNameOf(removing)}?`}
          description={`@${removing.username} (${ROLE_LABEL[removing.role]}) will lose access to ${space.name} immediately. Their login and personal spaces are not affected.`}
          confirmLabel={confirmBusy ? 'Removing…' : 'Remove member'}
          confirmDisabled={confirmBusy}
          onClose={() => setRemoving(null)}
          onConfirm={() => void handleRemove()}
        >
          <div className="rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.8125rem] leading-5 text-ink-soft">
            Records they added stay in the space. You can invite them again later.
          </div>
        </ConfirmDialog>
      )}

      {revoking && (
        <ConfirmDialog
          title={`Revoke invitation for @${revoking.invitee_username}?`}
          description={`The pending invitation to join ${space.name} as ${ROLE_LABEL[revoking.role]} will be withdrawn. They have no access to the space right now.`}
          confirmLabel={confirmBusy ? 'Revoking…' : 'Revoke invitation'}
          confirmDisabled={confirmBusy}
          onClose={() => setRevoking(null)}
          onConfirm={() => void handleRevoke()}
        />
      )}
    </>
  )
}

function TransferOwnershipCard({
  space,
  candidates,
  onNotice,
  onError,
}: {
  space: Space
  candidates: Member[]
  onNotice: (message: string) => void
  onError: (message: string) => void
}) {
  const queryClient = useQueryClient()
  const [transferTo, setTransferTo] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const target = candidates.find((member) => member.user_id === transferTo)
  const targetName = target ? target.display_name || target.username : 'this editor'

  async function handleTransfer() {
    if (!transferTo) return
    setBusy(true)
    try {
      await transferOwnership(space.id, transferTo)
      await queryClient.invalidateQueries({ queryKey: ['live'] })
      setTransferTo('')
      setConfirmOpen(false)
      onNotice('Ownership transferred. You are now an editor in this space.')
    } catch (err) {
      setConfirmOpen(false)
      onError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <section className="rounded-panel border border-line bg-surface p-4 shadow-panel sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-control border border-neutral-700/20 bg-neutral-100 text-neutral-800">
              <Crown className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-[1.05rem] font-bold leading-tight tracking-[-0.025em]">
                Transfer ownership
              </h2>
              <p className="mt-1 max-w-xl text-[0.75rem] leading-5 text-ink-soft">
                Make an editor the owner of {space.name}. You become an editor and lose access to
                owner-only settings.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2 sm:justify-end">
            <Select
              aria-label="New owner"
              value={transferTo}
              onChange={(event) => setTransferTo(event.target.value)}
              className="!min-h-10 !w-[13rem] !py-1.5 !text-[0.8125rem]"
            >
              <option value="">Choose an editor…</option>
              {candidates.map((member) => (
                <option key={member.user_id} value={member.user_id}>
                  {member.display_name || member.username} (@{member.username})
                </option>
              ))}
            </Select>
            <Button
              variant="secondary"
              disabled={!transferTo}
              onClick={() => setConfirmOpen(true)}
              className="shrink-0"
            >
              Transfer
            </Button>
          </div>
        </div>
      </section>

      {confirmOpen && target && (
        <ConfirmDialog
          title={`Make ${targetName} the owner?`}
          description={`${targetName} will own ${space.name} from now on. You will become an editor and lose access to owner-only settings.`}
          confirmLabel={busy ? 'Transferring…' : 'Transfer ownership'}
          confirmDisabled={busy}
          onClose={() => setConfirmOpen(false)}
          onConfirm={() => void handleTransfer()}
        >
          <div className="rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.8125rem] leading-5 text-ink-soft">
            Only an editor can receive ownership. You can be made owner again later.
          </div>
        </ConfirmDialog>
      )}
    </>
  )
}

function DeleteSpaceCard({
  space,
  memberCount,
  spacesCount,
  onCreate,
  onDeleted,
  onError,
}: {
  space: Space
  memberCount: number
  spacesCount: number
  onCreate: () => void
  onDeleted: () => void
  onError: (message: string) => void
}) {
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteTyped, setDeleteTyped] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleDelete() {
    setBusy(true)
    try {
      await deleteSpace(space.id)
      setDeleteOpen(false)
      onDeleted()
    } catch (err) {
      setDeleteOpen(false)
      onError(friendlyError(err, 'Could not delete this space.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <section
        aria-labelledby="delete-space-heading"
        className="rounded-panel border border-danger-600/20 bg-danger-50/55 p-4 shadow-panel sm:p-5"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-control border border-danger-600/20 bg-danger-100 text-danger-700">
              <Trash2 className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="delete-space-heading"
                className="font-display text-[1.05rem] font-bold leading-tight tracking-[-0.025em] text-ink"
              >
                Delete this space
              </h2>
              <p className="mt-1 max-w-xl text-[0.75rem] leading-5 text-ink-soft">
                {spacesCount <= 1 ? (
                  <>
                    You need at least one space.{' '}
                    <button
                      type="button"
                      onClick={onCreate}
                      className="rounded font-semibold text-neutral-700 underline decoration-neutral-700/30 underline-offset-2 hover:decoration-neutral-700"
                    >
                      Create another one first
                    </button>
                    , then you can delete this one.
                  </>
                ) : (
                  `Removes ${space.name} and all its records for every member. This cannot be undone.`
                )}
              </p>
            </div>
          </div>
          <Button
            variant="danger-soft"
            className="shrink-0 self-start sm:self-center"
            disabled={spacesCount <= 1}
            onClick={() => {
              setDeleteTyped('')
              setDeleteOpen(true)
            }}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Delete space
          </Button>
        </div>
      </section>

      {deleteOpen && (
        <Modal
          title={`Delete ${space.name}?`}
          description={`Deleting “${space.name}” permanently removes all of its records and access for its ${memberCount} ${pluralize(memberCount, 'member')}. This cannot be undone.`}
          onClose={() => setDeleteOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
                Keep space
              </Button>
              <Button
                variant="danger"
                disabled={deleteTyped.trim() !== space.name || busy}
                onClick={() => void handleDelete()}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                {busy ? 'Deleting…' : `Delete ${space.name}`}
              </Button>
            </>
          }
        >
          <div>
            <label htmlFor="delete-space-confirm" className="field-label">
              Type <span className="font-semibold text-ink">{space.name}</span> to confirm
            </label>
            <input
              id="delete-space-confirm"
              type="text"
              autoComplete="off"
              placeholder={space.name}
              value={deleteTyped}
              onChange={(event) => setDeleteTyped(event.target.value)}
              className="field-input"
            />
            <p className="field-hint">
              Every account, transaction, category, asset purchase, invitation, and membership in
              this space will be removed, including archived records.
            </p>
          </div>
        </Modal>
      )}
    </>
  )
}

function LeaveSpaceCard({
  space,
  onLeft,
  onError,
}: {
  space: Space
  onLeft: () => Promise<void>
  onError: (message: string) => void
}) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  async function handleLeave() {
    setBusy(true)
    try {
      await leaveSpace(space.id)
      setConfirmOpen(false)
      await onLeft()
    } catch (err) {
      setConfirmOpen(false)
      onError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <section className="rounded-panel border border-danger-600/20 bg-danger-50/55 p-4 shadow-panel sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-control border border-danger-600/20 bg-danger-100 text-danger-700">
              <LogOut className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-[1.05rem] font-bold leading-tight tracking-[-0.025em] text-ink">
                Leave this space
              </h2>
              <p className="mt-1 max-w-xl text-[0.75rem] leading-5 text-ink-soft">
                Leaving removes your access to {space.name} and its ledger until you are invited
                again. Records stay with the space.
              </p>
            </div>
          </div>
          <Button
            variant="danger-soft"
            className="shrink-0 self-start sm:self-center"
            onClick={() => setConfirmOpen(true)}
          >
            <LogOut className="size-4" aria-hidden="true" />
            Leave space
          </Button>
        </div>
      </section>

      {confirmOpen && (
        <ConfirmDialog
          title={`Leave ${space.name}?`}
          description={`You will lose access to ${space.name} and its ledger immediately. Your login and personal spaces are not affected.`}
          confirmLabel={busy ? 'Leaving…' : 'Leave space'}
          confirmDisabled={busy}
          onClose={() => setConfirmOpen(false)}
          onConfirm={() => void handleLeave()}
        >
          <div className="rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.8125rem] leading-5 text-ink-soft">
            You can only return if the owner invites you again.
          </div>
        </ConfirmDialog>
      )}
    </>
  )
}
