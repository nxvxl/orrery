import { Settings } from 'lucide-react'
import { Link, NavLink } from 'react-router'
import { BrandMark } from '@/components/ui/brand-mark'
import { cn } from '@/lib/cn'

export function MobileHeader() {
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line/70 bg-canvas/85 px-4 py-3 backdrop-blur-xl lg:hidden">
      <Link to="/" className="flex items-center gap-2.5 rounded-xl">
        <BrandMark className="size-9" />
        <span className="font-display text-2xl font-medium tracking-tight text-ink">Orrery</span>
      </Link>

      <NavLink
        to="/settings"
        aria-label="Settings"
        className={({ isActive }) =>
          cn(
            'flex size-10 items-center justify-center rounded-full border transition-colors',
            isActive
              ? 'border-neutral-900 bg-neutral-900 text-white'
              : 'border-line bg-surface text-ink-soft hover:text-ink',
          )
        }
      >
        <Settings className="size-5" aria-hidden="true" />
      </NavLink>
    </header>
  )
}
