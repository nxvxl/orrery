import {
  ChevronRight,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  Tags,
  Settings2,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { isMorePath, mobilePrimaryNav } from '../shell-nav'
import { useMockup } from '../use-mockup'
import { useShell } from '../use-shell'
import { BrandMarkArt, MemberAvatar } from './glyphs'
import { SpaceSwitcher } from './space-switcher'
import { Button, Modal } from './ui'
import { cn } from '@/lib/cn'

export function MobileHeader() {
  const { user } = useMockup()
  return (
    <header className="sticky top-0 z-40 flex items-center justify-between gap-2 border-b border-white/10 bg-neutral-950 px-3 py-2 text-white lg:hidden">
      <Link to="/" aria-label="Orrery overview" className="flex shrink-0 items-center gap-2 rounded-control">
        <BrandMarkArt className="size-8" />
        <span className="hidden font-display text-[1.25rem] font-bold leading-none tracking-[-0.05em] text-white min-[420px]:inline">
          Orrery
        </span>
      </Link>
      <div className="flex min-w-0 items-center gap-2">
        <SpaceSwitcher variant="mobile" align="right" />
        <Link
          to="/account"
          aria-label={`Account settings for ${user.displayName}`}
          className="shrink-0 rounded-[0.3rem]"
        >
          <MemberAvatar
            member={{ name: user.displayName, tone: 'signal' }}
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
    description: 'Profile, password, and data',
    icon: UserRound,
  },
]

export function MobileNav() {
  const location = useLocation()
  const { openTransaction } = useShell()
  const { user, signOut } = useMockup()
  const navigate = useNavigate()
  const [moreOpen, setMoreOpen] = useState(false)
  const moreActive = isMorePath(location.pathname)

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
            <Button
              variant="primary"
              fullWidth
              size="lg"
              onClick={() => {
                setMoreOpen(false)
                openTransaction()
              }}
            >
              <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
              Add transaction
            </Button>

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
                <MemberAvatar member={{ name: user.displayName, tone: 'ink' }} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-[0.8125rem] font-bold">{user.displayName}</p>
                  <p className="truncate text-[0.6875rem] text-ink-soft">@{user.username}</p>
                </div>
              </div>
              <p className="mt-2.5 flex items-start gap-2 text-[0.6875rem] leading-4 text-ink-soft">
                <ShieldCheck className="mt-px size-3.5 shrink-0 text-neutral-700" aria-hidden="true" />
                Preview data stays in this browser.
              </p>
              <Button
                variant="secondary"
                fullWidth
                className="mt-3"
                onClick={() => {
                  setMoreOpen(false)
                  signOut()
                  navigate('/login')
                }}
              >
                <LogOut className="size-4" aria-hidden="true" />
                Sign out
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
