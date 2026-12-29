import { NavLink } from 'react-router'
import { systemNav, workspaceNav, type NavItem } from '@/app/navigation'
import { APP_VERSION } from '@/app/meta'
import { BrandMark } from '@/components/ui/brand-mark'
import { ApiStatusBadge } from '@/features/system/api-status'
import { cn } from '@/lib/cn'

function SidebarLink({ item }: { item: NavItem }) {
  const Icon = item.icon

  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          'group flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-colors',
          isActive
            ? 'bg-white text-neutral-950 shadow-[0_14px_34px_-18px_rgba(0,0,0,0.45)]'
            : 'text-neutral-200/70 hover:bg-white/10 hover:text-neutral-200',
        )
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={cn(
              'flex size-8 items-center justify-center rounded-xl transition-colors',
              isActive ? 'bg-neutral-950/10' : 'bg-white/5 group-hover:bg-white/10',
            )}
          >
            <Icon className="size-4" strokeWidth={2} aria-hidden="true" />
          </span>
          <span>{item.label}</span>
          {isActive && <span className="ml-auto size-1.5 rounded-full bg-neutral-900" aria-hidden="true" />}
        </>
      )}
    </NavLink>
  )
}

export function Sidebar() {
  return (
    <aside className="app-sidebar sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-white/5 bg-neutral-900 px-5 py-6 text-neutral-200 lg:flex">
      <div className="flex items-center gap-3 px-2">
        <BrandMark tile={false} className="size-11" />
        <div>
          <p className="font-display text-2xl leading-none tracking-tight">Orrery</p>
          <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-white/70">
            Personal finance
          </p>
        </div>
      </div>

      <nav className="mt-10 flex flex-1 flex-col gap-8" aria-label="Primary">
        <div>
          <p className="px-3.5 pb-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-neutral-200/35">
            Workspace
          </p>
          <div className="space-y-1.5">
            {workspaceNav.map((item) => (
              <SidebarLink key={item.to} item={item} />
            ))}
          </div>
        </div>

        <div>
          <p className="px-3.5 pb-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-neutral-200/35">
            System
          </p>
          <div className="space-y-1.5">
            {systemNav.map((item) => (
              <SidebarLink key={item.to} item={item} />
            ))}
          </div>
        </div>
      </nav>

      <div className="mt-6 rounded-3xl border border-white/10 bg-white/5 p-4">
        <p className="text-sm font-medium text-neutral-200">Orrery foundation</p>
        <p className="mt-1.5 text-xs leading-5 text-neutral-200/55">
          A Go API and installable React PWA, ready for the features ahead.
        </p>
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
          <ApiStatusBadge tone="dark" />
          <span className="text-[11px] text-neutral-200/35">v{APP_VERSION}</span>
        </div>
      </div>
    </aside>
  )
}
