import {
  Check,
  Clock3,
  Coins,
  Mail,
  Plus,
  ShieldCheck,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { ROLES, ROLE_LABEL } from '../catalog'
import { CURRENCIES, TIMEZONES, pluralize } from '../format'
import { useMockup } from '../use-mockup'
import type { CurrencyCode, Member, Role, Space } from '../types'
import { MemberAvatar, SpaceMark } from '../components/glyphs'
import { PageHeader } from '../components/page-header'
import { SpaceModal } from '../components/space-modal'
import { Button, ConfirmDialog, FieldError, IconButton, Modal, Pill, Select } from '../components/ui'
import { cn } from '@/lib/cn'

export function SpaceSettingsPage() {
  const { spaces, activeSpace, switchSpace } = useMockup()
  const [searchParams, setSearchParams] = useSearchParams()
  const newParamOpen = searchParams.get('new') === '1'
  const [manualCreateOpen, setManualCreateOpen] = useState(false)
  const createOpen = newParamOpen || manualCreateOpen

  const closeCreate = () => {
    setManualCreateOpen(false)
    if (newParamOpen) setSearchParams({}, { replace: true })
  }

  const openCreate = () => {
    if (newParamOpen) return
    setManualCreateOpen(true)
  }

  return (
    <div>
      <PageHeader
        title="Spaces"
        description="Separate books for separate parts of life."
        actions={
          <Button variant="primary" onClick={openCreate}>
            <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
            New space
          </Button>
        }
      />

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
              {spaces.map((space) => (
                <li key={space.id}>
                  <SpaceListItem
                    space={space}
                    selected={space.id === activeSpace.id}
                    onSelect={() => {
                      if (space.id !== activeSpace.id) switchSpace(space.id)
                    }}
                  />
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={openCreate}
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

        <SpaceWorkspace key={activeSpace.id} space={activeSpace} onCreate={openCreate} />
      </div>

      {createOpen && <SpaceModal onClose={closeCreate} />}
    </div>
  )
}

function SpaceWorkspace({ space, onCreate }: { space: Space; onCreate: () => void }) {
  const {
    spaces,
    user,
    updateSpace,
    deleteSpace,
    inviteMember,
    revokeInvitation,
    setMemberRole,
    removeMember,
    pushToast,
  } = useMockup()

  const [name, setName] = useState(space.name)
  const [currency, setCurrency] = useState<CurrencyCode>(space.currency)
  const [timezone, setTimezone] = useState(space.timezone)
  const [detailsError, setDetailsError] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string | null>(null)

  const [inviteUsername, setInviteUsername] = useState('')
  const [inviteRole, setInviteRole] = useState<Exclude<Role, 'owner'>>('editor')
  const [inviteError, setInviteError] = useState<string | null>(null)

  const [removingMember, setRemovingMember] = useState<Member | null>(null)
  const [revokingInviteId, setRevokingInviteId] = useState<string | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteTyped, setDeleteTyped] = useState('')

  const myRole: Role = space.members.find((member) => member.isYou)?.role ?? 'owner'
  const isOwner = myRole === 'owner'
  const currencyLocked = space.accounts.length > 0 || space.assets.length > 0

  const orderedMembers = useMemo(
    () =>
      [...space.members].sort((a, b) => {
        if (a.role === 'owner') return -1
        if (b.role === 'owner') return 1
        return Number(Boolean(b.isYou)) - Number(Boolean(a.isYou))
      }),
    [space.members],
  )

  const handleSaveDetails = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setDetailsError(null)
    setNameError(null)
    const cleanName = name.trim()
    if (!cleanName) {
      setNameError('Give the space a name.')
      return
    }
    const result = updateSpace(space.id, { name: cleanName, currency, timezone })
    if (!result.ok) {
      if (result.error.toLowerCase().includes('name')) setNameError(result.error)
      else setDetailsError(result.error)
      return
    }
    pushToast(`${cleanName} details saved.`)
  }

  const handleInvite = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setInviteError(null)
    const result = inviteMember(space.id, { username: inviteUsername, role: inviteRole })
    if (!result.ok) {
      setInviteError(result.error)
      return
    }
    const cleanUsername = inviteUsername.trim().replace(/^@/, '').toLowerCase()
    pushToast(`Invitation sent to @${cleanUsername} as ${inviteRole}. It expires in 7 days.`)
    setInviteUsername('')
  }

  const deleteSummary = useMemo(() => {
    const accounts = space.accounts.length
    const transactions = space.transactions.length
    const assets = space.assets.length
    const categories = space.categories.length
    const invitations = space.invitations.length
    return `${accounts} ${pluralize(accounts, 'account')}, ${transactions} ${pluralize(transactions, 'transaction')}, ${assets} ${pluralize(assets, 'asset')} at cost, ${categories} ${pluralize(categories, 'category', 'categories')}, and ${invitations} pending ${pluralize(invitations, 'invitation')}`
  }, [space])

  const pendingRevoke = space.invitations.find((invite) => invite.id === revokingInviteId) ?? null

  return (
    <div className="flex flex-col gap-4 xl:col-span-8">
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
            tone={myRole === 'owner' ? 'positive' : myRole === 'editor' ? 'info' : 'neutral'}
            className="w-fit shrink-0"
          >
            {ROLE_LABEL[myRole]}
          </Pill>
        </div>

        <form onSubmit={handleSaveDetails} noValidate className="mt-4">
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
                maxLength={40}
                value={name}
                disabled={!isOwner}
                onChange={(event) => {
                  setName(event.target.value)
                  if (nameError) setNameError(null)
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
                onChange={(event) => setCurrency(event.target.value as CurrencyCode)}
                aria-describedby="space-currency-hint"
              >
                {CURRENCIES.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.code} — {item.name}
                  </option>
                ))}
              </Select>
              <p id="space-currency-hint" className="field-hint">
                {!isOwner
                  ? 'Only the space owner can change this.'
                  : currencyLocked
                    ? `Locked because this space already has ${space.accounts.length > 0 ? 'accounts' : 'assets'}. Every amount here stays in ${space.currency}.`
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
                onChange={(event) => setTimezone(event.target.value)}
                aria-describedby="space-timezone-hint"
              >
                {TIMEZONES.map((zone) => (
                  <option key={zone.value} value={zone.value}>
                    {zone.label}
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
            <div className="mt-4 flex justify-end border-t border-line pt-3.5">
              <Button type="submit" variant="primary">
                <Check className="size-4" aria-hidden="true" />
                Save details
              </Button>
            </div>
          ) : (
            <p className="mt-4 rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.8125rem] leading-5 text-ink-soft">
              You are a {myRole} here, so details are read-only. The owner manages settings and
              members.
            </p>
          )}
        </form>
      </section>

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
            {space.members.length} {pluralize(space.members.length, 'member')}
            {space.invitations.length > 0 ? ` · ${space.invitations.length} pending` : ''}
          </Pill>
        </div>

        <ul className="divide-y divide-line/80">
          {orderedMembers.map((member) => {
            const displayMember =
              member.isYou && user.displayName ? { ...member, name: user.displayName } : member
            const canManage = isOwner && !member.isYou && member.role !== 'owner'
            return (
              <li
                key={member.id}
                className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:px-5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <MemberAvatar member={displayMember} size="md" />
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.8125rem] font-bold text-ink">
                      <span className="truncate">{displayMember.name}</span>
                      {member.isYou && <Pill tone="ink">You</Pill>}
                    </p>
                    <p className="mt-0.5 truncate text-[0.6875rem] text-ink-soft">@{member.username}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-line/70 pt-2.5 sm:justify-end sm:border-t-0 sm:pt-0">
                  {canManage ? (
                    <Select
                      aria-label={`Role for ${displayMember.name}`}
                      value={member.role}
                      onChange={(event) => {
                        const nextRole = event.target.value as Exclude<Role, 'owner'>
                        setMemberRole(space.id, member.id, nextRole)
                        pushToast(
                          `${displayMember.name} is now ${nextRole === 'editor' ? 'an editor' : 'a viewer'}.`,
                          'info',
                        )
                      }}
                      className="!min-h-10 !w-[8.5rem] !py-1.5 !text-[0.8125rem]"
                    >
                      {ROLES.map((role) => (
                        <option key={role.value} value={role.value}>
                          {role.label}
                        </option>
                      ))}
                    </Select>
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
                  {canManage && (
                    <IconButton
                      label={`Remove ${displayMember.name} from ${space.name}`}
                      tone="danger"
                      size="sm"
                      onClick={() => setRemovingMember(displayMember)}
                    >
                      <UserMinus className="size-4" aria-hidden="true" />
                    </IconButton>
                  )}
                </div>
              </li>
            )
          })}
        </ul>

        {space.invitations.length > 0 && (
          <div className="border-t border-line">
            <div className="flex items-center gap-2 bg-surface-soft px-4 py-2 sm:px-5">
              <Mail className="size-3.5 text-ink-faint" aria-hidden="true" />
              <h3 className="text-[0.625rem] font-bold uppercase tracking-[0.12em] text-ink-soft">
                Pending invitations
              </h3>
            </div>
            <ul className="divide-y divide-line/80">
              {space.invitations.map((invite) => (
                <li
                  key={invite.id}
                  className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:px-5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-control border border-dashed border-line-strong bg-surface-soft text-ink-soft">
                      <Mail className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[0.8125rem] font-bold text-ink">@{invite.username}</p>
                      <p className="mt-0.5 text-[0.6875rem] leading-4 text-ink-soft">
                        Invited as {ROLE_LABEL[invite.role]} · {invite.invitedLabel} ·{' '}
                        {invite.expiresLabel}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    <Pill tone="outline">Pending · {ROLE_LABEL[invite.role]}</Pill>
                    {isOwner && (
                      <IconButton
                        label={`Revoke invitation for @${invite.username}`}
                        tone="danger"
                        size="sm"
                        onClick={() => setRevokingInviteId(invite.id)}
                      >
                        <X className="size-4" aria-hidden="true" />
                      </IconButton>
                    )}
                  </div>
                </li>
              ))}
            </ul>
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
                    }}
                    aria-invalid={inviteError ? 'true' : undefined}
                    aria-describedby={inviteError ? 'invite-error' : undefined}
                    className="field-input pl-8"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="invite-role" className="field-label">
                  Role
                </label>
                <Select
                  id="invite-role"
                  value={inviteRole}
                  onChange={(event) =>
                    setInviteRole(event.target.value as Exclude<Role, 'owner'>)
                  }
                >
                  {ROLES.map((role) => (
                    <option key={role.value} value={role.value}>
                      {role.label}
                    </option>
                  ))}
                </Select>
              </div>
              <Button type="submit" variant="primary" className="w-full sm:w-auto">
                Send invite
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
            {myRole === 'editor' ? 'an editor' : 'a viewer'} here.
          </p>
        )}
      </section>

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
                {!isOwner ? (
                  `Only the owner of ${space.name} can delete it.`
                ) : spaces.length <= 1 ? (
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
          {isOwner && (
            <Button
              variant="danger-soft"
              className="shrink-0 self-start sm:self-center"
              disabled={spaces.length <= 1}
              onClick={() => {
                setDeleteTyped('')
                setDeleteOpen(true)
              }}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Delete space
            </Button>
          )}
        </div>
      </section>

      {removingMember && (
        <ConfirmDialog
          title={`Remove ${removingMember.name}?`}
          description={`@${removingMember.username} (${ROLE_LABEL[removingMember.role]}) will lose access to ${space.name} immediately. Their login and personal spaces are not affected.`}
          confirmLabel="Remove member"
          onClose={() => setRemovingMember(null)}
          onConfirm={() => {
            removeMember(space.id, removingMember.id)
            pushToast(`${removingMember.name} removed from ${space.name}.`, 'info')
            setRemovingMember(null)
          }}
        >
          <div className="rounded-[0.375rem] border border-line bg-surface-soft px-3.5 py-2.5 text-[0.8125rem] leading-5 text-ink-soft">
            Records they added stay in the space. You can invite them again later.
          </div>
        </ConfirmDialog>
      )}

      {pendingRevoke && (
        <ConfirmDialog
          title={`Revoke invitation for @${pendingRevoke.username}?`}
          description={`The pending invitation to join ${space.name} as ${ROLE_LABEL[pendingRevoke.role]} will be withdrawn. They have no access to the space right now.`}
          confirmLabel="Revoke invitation"
          onClose={() => setRevokingInviteId(null)}
          onConfirm={() => {
            revokeInvitation(space.id, pendingRevoke.id)
            pushToast(`Invitation for @${pendingRevoke.username} revoked.`, 'info')
            setRevokingInviteId(null)
          }}
        />
      )}

      {deleteOpen && (
        <Modal
          title={`Delete ${space.name}?`}
          description={`Deleting “${space.name}” permanently removes all of its records and access for its ${space.members.length} ${pluralize(space.members.length, 'member')}: ${deleteSummary}. This cannot be undone.`}
          onClose={() => setDeleteOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
                Keep space
              </Button>
              <Button
                variant="danger"
                disabled={deleteTyped.trim() !== space.name}
                onClick={() => {
                  const removedName = space.name
                  deleteSpace(space.id)
                  setDeleteOpen(false)
                  pushToast(`${removedName} and all of its records were deleted.`, 'info')
                }}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                Delete {space.name}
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
    </div>
  )
}

function SpaceListItem({
  space,
  selected,
  onSelect,
}: {
  space: Space
  selected: boolean
  onSelect: () => void
}) {
  const role = space.members.find((member) => member.isYou)?.role ?? 'owner'
  return (
    <button
      type="button"
      aria-current={selected ? 'true' : undefined}
      onClick={onSelect}
      className={cn(
        'flex min-h-14 w-full items-center gap-2.5 rounded-control border px-2 py-2 text-left transition-colors',
        selected
          ? 'border-neutral-800/25 bg-neutral-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),inset_0_0_0_1px_rgba(0,0,0,0.12)]'
          : 'border-transparent hover:bg-surface-soft',
      )}
    >
      <SpaceMark name={space.name} size="md" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.8125rem] font-bold text-ink">{space.name}</span>
        <span className="mt-0.5 block truncate text-[0.6875rem] leading-4 text-ink-soft">
          {space.currency} · {ROLE_LABEL[role]} · {space.members.length}{' '}
          {pluralize(space.members.length, 'member')}
        </span>
      </span>
      {selected && (
        <span className="flex size-5 shrink-0 items-center justify-center rounded-[0.2rem] bg-neutral-900 text-white">
          <Check className="size-3" strokeWidth={2.6} aria-hidden="true" />
        </span>
      )}
    </button>
  )
}
