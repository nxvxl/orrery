import { NavLink } from 'react-router'
import { workspaceNav } from '@/app/navigation'
import { cn } from '@/lib/cn'

export function MobileNav() {
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-surface/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl lg:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-4 gap-1">
        {workspaceNav.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-1.5 rounded-2xl px-2 py-2.5 text-[11px] font-medium transition-colors',
                  isActive ? 'bg-neutral-900 text-white' : 'text-ink-faint hover:bg-surface-muted hover:text-ink',
                )
              }
            >
              <Icon className="size-5" strokeWidth={1.9} aria-hidden="true" />
              {item.label}
            </NavLink>
          )
        })}
      </div>
    </nav>
  )
}
