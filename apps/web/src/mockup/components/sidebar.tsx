import { ChevronRight, Plus, ShieldCheck } from 'lucide-react'
import { Link, NavLink } from 'react-router'
import { manageNav, trackNav, type ShellNavItem } from '../shell-nav'
import { useMockup } from '../use-mockup'
import { useShell } from '../use-shell'
import { BrandMarkArt, MemberAvatar } from './glyphs'
import { SpaceSwitcher } from './space-switcher'
import { Button } from './ui'
import { cn } from '@/lib/cn'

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

export function Sidebar() {
  const { user } = useMockup()
  const { openTransaction } = useShell()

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
          <SpaceSwitcher variant="sidebar" />
        </div>

        <Button
          variant="accent"
          fullWidth
          className="mt-2.5"
          onClick={() => openTransaction()}
        >
          <Plus className="size-4" strokeWidth={2.6} aria-hidden="true" />
          Add transaction
        </Button>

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
            <MemberAvatar member={{ name: user.displayName, tone: 'signal' }} size="md" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.8125rem] font-bold leading-tight text-white">
                {user.displayName}
              </span>
              <span className="mt-0.5 block truncate text-[0.6875rem] leading-4 text-white/60">
                @{user.username}
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-white/55" aria-hidden="true" />
          </NavLink>
          <p className="mt-2 flex items-start gap-2 border-t border-white/10 px-1 pb-0.5 pt-2 text-[0.6875rem] leading-4 text-white/65">
            <ShieldCheck className="mt-px size-3.5 shrink-0 text-white" aria-hidden="true" />
            Preview data. Synthetic, local, never uploaded.
          </p>
        </div>
      </div>
    </aside>
  )
}
