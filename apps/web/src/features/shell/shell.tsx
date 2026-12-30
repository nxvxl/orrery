import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  Plus,
  Settings2,
  Tags,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { BrandMarkArt, MemberAvatar, SpaceMark } from '@/components/ui/glyphs'
import { Modal } from '@/components/ui/controls'
import { isMorePath, manageNav, mobilePrimaryNav, trackNav, type ShellNavItem } from '@/app/shell-nav'
import { cn } from '@/lib/cn'
import { useAuth } from '@/features/auth/use-auth'
import { useLiveWorkspace } from '@/features/workspace/workspace-context'
import { LiveWorkspaceProvider } from '@/features/workspace/workspace-provider'
import {
  LiveShellContext,
  useLiveShell,
  type TransactionModalRequest,
} from './shell-context'
import { LiveTransactionModal } from '@/features/transactions/transaction-modal'

const ROLE_LABEL: Record<string, string> = {
  owner: 'Owner',
  editor: 'Editor',
  viewer: 'Viewer',
}

function SidebarLink({ item }: { item: ShellNavItem }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          'group flex min-h-9 items-center gap-2.5 rounded-control px-2.5 py-1.5 text-[0.8125rem] font-semibold transition-colors',
          isActive
            ? 'bg-white text-neutral-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_2px_0_#8a8a8a]'
            : 'text-white/70 hover:bg-white/[0.06] hover:text-white',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon
            className={cn('size-[1.05rem] shrink-0', isActive ? 'text-current' : 'text-white/50')}
            strokeWidth={2}
            aria-hidden="true"
          />
          <span className="truncate">{item.label}</span>
        </>
      )}
    </NavLink>
  )
}

function LiveSpaceSwitcher({
  variant = 'sidebar',
  align = 'left',
}: {
  variant?: 'sidebar' | 'mobile'
  align?: 'left' | 'right'
}) {
  const { spaces, activeSpace, selectSpace } = useLiveWorkspace()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const isSidebar = variant === 'sidebar'

  useEffect(() => {
    if (!open) return
    const handlePointer = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  if (!activeSpace) {
    return (
      <Link
        to="/spaces"
        className={cn(
          'flex w-full items-center gap-2.5 rounded-control text-left transition-colors',
          isSidebar
            ? 'border border-white/10 bg-white/[0.045] p-2 text-white hover:border-white/30 hover:bg-white/[0.075]'
            : 'min-h-10 max-w-[10.5rem] border border-line-strong bg-surface px-2 py-1 text-ink shadow-[0_1px_0_rgb(10_10_10/0.1)]',
        )}
      >
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-control border',
            isSidebar ? 'border-white/20 bg-white/10 text-white' : 'border-neutral-700/20 bg-neutral-100 text-neutral-800',
          )}
        >
          <Plus className="size-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold leading-tight">No spaces yet</span>
          <span className={cn('mt-0.5 block truncate text-[0.625rem] leading-3', isSidebar ? 'text-white/60' : 'text-ink-faint')}>
            Create one to begin
          </span>
        </span>
      </Link>
    )
  }

  return (
    <div ref={rootRef} className={cn('relative', isSidebar ? 'w-full' : 'min-w-0')}>
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'group flex w-full items-center gap-2.5 text-left transition-colors',
          isSidebar
            ? 'rounded-control border border-white/10 bg-white/[0.045] p-2 hover:border-white/30 hover:bg-white/[0.075]'
            : 'min-h-10 max-w-[10.5rem] rounded-control border border-line-strong bg-surface px-1.5 py-1 pr-1.5 shadow-[0_1px_0_rgb(10_10_10/0.1)] hover:bg-surface-soft',
        )}
      >
        <SpaceMark name={activeSpace.name} size={isSidebar ? 'md' : 'sm'} inverse={isSidebar} />
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'block truncate font-semibold leading-tight',
              isSidebar ? 'text-sm text-white' : 'text-[0.8125rem] text-ink',
            )}
          >
            {activeSpace.name}
          </span>
          {isSidebar ? (
            <span className="mt-0.5 block truncate text-[0.6875rem] leading-4 text-white/60">
              {activeSpace.base_currency ?? 'No currency'} · {ROLE_LABEL[activeSpace.role] ?? activeSpace.role}
            </span>
          ) : (
            <span className="block truncate text-[0.625rem] uppercase leading-3 tracking-[0.1em] text-ink-faint">
              {activeSpace.base_currency ?? 'No currency'}
            </span>
          )}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'size-4 shrink-0 transition-transform duration-200',
            isSidebar ? 'text-white/60' : 'text-ink-faint',
            open && 'rotate-180',
          )}
        />
      </button>

      {open && (
        <div
          role="group"
          aria-label="Switch space"
          className={cn(
            'z-50 overflow-hidden rounded-[0.5rem] border border-line-strong bg-surface p-1.5 text-ink shadow-float',
            isSidebar
              ? cn(
                  'absolute top-[calc(100%+0.4rem)] w-[13.75rem] max-w-[calc(100vw-1.5rem)]',
                  align === 'right' ? 'right-0' : 'left-0',
                )
              : 'fixed right-3 top-[3.4rem] w-[min(17.5rem,calc(100vw-1.5rem))]',
          )}
        >
          <p className="px-2 pb-1.5 pt-1.5 text-[0.625rem] font-bold uppercase tracking-[0.16em] text-ink-faint">
            Your spaces
          </p>
          <ul role="list" className="space-y-0.5">
            {spaces.map((space) => {
              const active = space.id === activeSpace.id
              return (
                <li key={space.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false)
                      if (space.id === activeSpace.id) return
                      selectSpace(space.id)
                      navigate('/')
                    }}
                    className={cn(
                      'flex min-h-11 w-full items-center gap-2.5 rounded-[0.3rem] px-2 py-1.5 text-left transition-colors',
                      active
                        ? 'bg-neutral-100 text-neutral-950 shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)]'
                        : 'hover:bg-surface-soft',
                    )}
                  >
                    <SpaceMark name={space.name} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold leading-tight">{space.name}</span>
                      <span className="mt-0.5 block text-[0.6875rem] leading-4 text-ink-soft">
                        {space.base_currency ?? 'No currency'} · {ROLE_LABEL[space.role] ?? space.role}
                      </span>
                    </span>
                    {active && <Check className="size-4 shrink-0 text-neutral-700" aria-hidden="true" />}
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="mt-1.5 border-t border-line/80 p-1 pt-1.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                navigate('/spaces')
                window.setTimeout(() => document.getElementById('new-space-name')?.focus(), 50)
              }}
              className="flex min-h-10 w-full items-center gap-2.5 rounded-[0.3rem] px-2 text-[0.8125rem] font-bold text-neutral-700 transition-colors hover:bg-neutral-50"
            >
              <span className="flex size-7 items-center justify-center rounded-[0.25rem] border border-dashed border-neutral-700/40 text-neutral-700">
                <Plus className="size-4" aria-hidden="true" />
              </span>
              Create a new space
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function LiveSidebar() {
  const { user } = useAuth()
  const { openTransaction } = useLiveShell()
  const displayName = user?.display_name || user?.username || 'Account'

  return (
    <aside className="on-dark sticky top-0 hidden h-dvh flex-col overflow-x-hidden overflow-y-auto border-r border-neutral-950 bg-neutral-950 px-3.5 py-4 text-white lg:flex">
      <div aria-hidden="true" className="panel-rules" />

      <div className="relative z-10 flex min-h-full flex-col">
        <Link to="/" className="flex items-center gap-2.5 rounded-control px-1 py-1">
          <BrandMarkArt className="size-9" />
          <span className="min-w-0">
            <span className="block font-display text-[1.45rem] font-bold leading-none tracking-[-0.05em] text-white">
              Orrery
            </span>
            <span className="mt-1 block text-[0.625rem] font-bold uppercase tracking-[0.18em] text-white/80">
              Private ledger
            </span>
          </span>
        </Link>

        <div className="mt-5">
          <LiveSpaceSwitcher variant="sidebar" />
        </div>

        <button
          type="button"
          onClick={() => openTransaction()}
          className="mt-2.5 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-control bg-white px-4 text-[0.8125rem] font-bold whitespace-nowrap text-neutral-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_2px_0_#8a8a8a,0_10px_16px_-10px_rgba(0,0,0,0.55)] transition-colors hover:bg-neutral-200 active:translate-y-[2px]"
        >
          <Plus className="size-4" strokeWidth={2.6} aria-hidden="true" />
          Add transaction
        </button>

        <nav aria-label="Primary" className="mt-6 flex flex-1 flex-col gap-5">
          <div>
            <p className="px-2.5 pb-1.5 text-[0.625rem] font-bold uppercase tracking-[0.18em] text-white/55">
              Track
            </p>
            <div className="space-y-0.5">
              {trackNav.map((item) => (
                <SidebarLink key={item.to} item={item} />
              ))}
            </div>
          </div>
          <div>
            <p className="px-2.5 pb-1.5 text-[0.625rem] font-bold uppercase tracking-[0.18em] text-white/55">
              Manage
            </p>
            <div className="space-y-0.5">
              {manageNav.map((item) => (
                <SidebarLink key={item.to} item={item} />
              ))}
            </div>
          </div>
        </nav>

        <div className="mt-5 rounded-control border border-white/10 bg-white/[0.04] p-2">
          <NavLink
            to="/account"
            className={({ isActive }) =>
              cn(
                'flex min-h-10 items-center gap-2.5 rounded-[0.25rem] px-1 py-1 transition-colors',
                isActive ? 'bg-white/[0.12]' : 'hover:bg-white/[0.07]',
              )
            }
          >
            <MemberAvatar member={{ name: displayName, tone: 'signal' }} size="md" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.8125rem] font-bold leading-tight text-white">
                {displayName}
              </span>
              <span className="mt-0.5 block truncate text-[0.6875rem] leading-4 text-white/60">
                @{user?.username}
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-white/55" aria-hidden="true" />
          </NavLink>
        </div>
      </div>
    </aside>
  )
}

function LiveMobileHeader() {
  const { user } = useAuth()
  const displayName = user?.display_name || user?.username || 'Account'
  return (
    <header className="sticky top-0 z-40 flex items-center justify-between gap-2 border-b border-white/10 bg-neutral-950 px-3 py-2 text-white lg:hidden">
      <Link to="/" aria-label="Orrery overview" className="flex shrink-0 items-center gap-2 rounded-control">
        <BrandMarkArt className="size-8" />
        <span className="hidden font-display text-[1.25rem] font-bold leading-none tracking-[-0.05em] text-white min-[420px]:inline">
          Orrery
        </span>
      </Link>
      <div className="flex min-w-0 items-center gap-2">
        <LiveSpaceSwitcher variant="mobile" align="right" />
        <Link
          to="/account"
          aria-label={`Account settings for ${displayName}`}
          className="shrink-0 rounded-[0.3rem]"
        >
          <MemberAvatar
            member={{ name: displayName, tone: 'signal' }}
            size="sm"
            className="border-white/20 ring-1 ring-white/15"
          />
        </Link>
      </div>
    </header>
  )
}

const moreLinks: Array<{ to: string; label: string; description: string; icon: LucideIcon }> = [
  {
    to: '/categories',
    label: 'Categories',
    description: 'Income and expense labels',
    icon: Tags,
  },
  {
    to: '/spaces',
    label: 'Space settings',
    description: 'Rename, share, or create a space',
    icon: Settings2,
  },
  {
    to: '/account',
    label: 'Account settings',
    description: 'Profile, password, and session',
    icon: UserRound,
  },
]

function LiveMobileNav() {
  const location = useLocation()
  const navigate = useNavigate()
  const { openTransaction } = useLiveShell()
  const { user, signOut } = useAuth()
  const [moreOpen, setMoreOpen] = useState(false)
  const moreActive = isMorePath(location.pathname)
  const displayName = user?.display_name || user?.username || 'Account'

  async function handleSignOut() {
    setMoreOpen(false)
    await signOut().catch(() => undefined)
    navigate('/login', { replace: true })
  }

  return (
    <>
      <nav
        aria-label="Primary"
        className="on-dark fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-neutral-950 px-2 pb-[max(0.45rem,env(safe-area-inset-bottom))] pt-1 text-white shadow-[0_-12px_28px_-20px_rgba(0,0,0,0.8)] lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 gap-0.5">
          {mobilePrimaryNav.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[3.25rem] flex-col items-center justify-center gap-0.5 rounded-[0.3rem] px-1 py-1 text-[0.6875rem] font-semibold leading-4 transition-colors',
                    isActive ? 'text-white' : 'text-white/60 hover:text-white',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={cn(
                        'flex h-7 w-10 items-center justify-center rounded-[0.25rem] transition-colors',
                        isActive
                          ? 'bg-white text-neutral-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_2px_0_#8a8a8a]'
                          : 'text-white/60',
                      )}
                    >
                      <Icon className="size-[1.05rem]" strokeWidth={2} aria-hidden="true" />
                    </span>
                    <span className="max-w-full truncate">
                      <span className="min-[360px]:hidden">
                        {item.to === '/transactions' ? 'Activity' : item.label}
                      </span>
                      <span className="hidden min-[360px]:inline">{item.label}</span>
                    </span>
                  </>
                )}
              </NavLink>
            )
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            className={cn(
              'flex min-h-[3.25rem] flex-col items-center justify-center gap-0.5 rounded-[0.3rem] px-1 py-1 text-[0.6875rem] font-semibold leading-4 transition-colors',
              moreActive ? 'text-white' : 'text-white/60 hover:text-white',
            )}
          >
            <span
              className={cn(
                'flex h-7 w-10 items-center justify-center rounded-[0.25rem] transition-colors',
                moreActive
                  ? 'bg-white text-neutral-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_2px_0_#8a8a8a]'
                  : 'text-white/60',
              )}
            >
              <Menu className="size-[1.05rem]" strokeWidth={2} aria-hidden="true" />
            </span>
            <span>More</span>
          </button>
        </div>
      </nav>

      {moreOpen && (
        <Modal
          title="More"
          description="Categories, spaces, and your account."
          onClose={() => setMoreOpen(false)}
          variant="sheet"
        >
          <div className="space-y-5">
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false)
                openTransaction()
              }}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-control bg-neutral-900 px-5 text-sm font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_2px_0_#000000] hover:bg-neutral-800"
            >
              <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
              Add transaction
            </button>

            <ul className="divide-y divide-line/80 border-y border-line/80">
              {moreLinks.map((link) => {
                const Icon = link.icon
                const active = location.pathname === link.to
                return (
                  <li key={link.to}>
                    <button
                      type="button"
                      onClick={() => {
                        setMoreOpen(false)
                        navigate(link.to)
                      }}
                      className={cn(
                        'flex min-h-14 w-full items-center gap-3 px-1.5 py-2.5 text-left transition-colors',
                        active ? 'bg-neutral-100' : 'hover:bg-surface-soft',
                      )}
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-control border border-neutral-700/15 bg-neutral-100 text-neutral-800">
                        <Icon className="size-[1.05rem]" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[0.8125rem] font-bold text-ink">{link.label}</span>
                        <span className="mt-0.5 block text-[0.6875rem] leading-4 text-ink-soft">
                          {link.description}
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-ink-faint" aria-hidden="true" />
                    </button>
                  </li>
                )
              })}
            </ul>

            <div className="rounded-control border border-line bg-surface-soft p-3">
              <div className="flex items-center gap-2.5">
                <MemberAvatar member={{ name: displayName, tone: 'ink' }} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-[0.8125rem] font-bold">{displayName}</p>
                  <p className="truncate text-[0.6875rem] text-ink-soft">@{user?.username}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-control border border-line-strong bg-surface px-4 text-[0.8125rem] font-bold text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_1px_0_#777773] hover:bg-surface-soft"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Sign out
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}

export function LiveShell() {
  const { status } = useAuth()
  const [modal, setModal] = useState<{ key: number; request: TransactionModalRequest } | null>(null)

  const openTransaction = useCallback((request: TransactionModalRequest = {}) => {
    setModal((current) => ({ key: (current?.key ?? 0) + 1, request }))
  }, [])

  const shellValue = useMemo(() => ({ openTransaction }), [openTransaction])

  if (status === 'loading') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas px-5 text-sm text-ink-soft">
        Checking your session…
      </div>
    )
  }
  if (status === 'unauthenticated') {
    return <Navigate to="/login" replace />
  }

  return (
    <LiveWorkspaceProvider>
      <LiveShellContext.Provider value={shellValue}>
        <div className="min-h-dvh lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
          <LiveSidebar />
          <div className="flex min-h-dvh min-w-0 flex-col">
            <LiveMobileHeader />
            <main className="mx-auto w-full max-w-[86rem] flex-1 px-4 pb-28 pt-4 sm:px-6 sm:pt-5 lg:px-8 lg:pb-8 lg:pt-7 xl:px-10">
              <Outlet />
            </main>
          </div>
          <LiveMobileNav />
        </div>
        {modal && (
          <LiveTransactionModal
            key={modal.key}
            initialType={modal.request.type}
            transaction={modal.request.transaction}
            transactionId={modal.request.transactionId}
            onClose={() => setModal(null)}
          />
        )}
      </LiveShellContext.Provider>
    </LiveWorkspaceProvider>
  )
}
