import { Outlet, useLocation } from 'react-router'
import { findNavItem } from '@/app/navigation'
import { MobileHeader } from './mobile-header'
import { MobileNav } from './mobile-nav'
import { Sidebar } from './sidebar'

export function AppShell() {
  const { pathname } = useLocation()
  const current = findNavItem(pathname)
  const title = current?.label ?? 'Off course'
  const description =
    current?.description ?? 'The page you were looking for has drifted out of orbit.'

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17.5rem_minmax(0,1fr)]">
      <Sidebar />

      <div className="flex min-h-dvh min-w-0 flex-col">
        <MobileHeader />

        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">
          <header className="mb-6 lg:mb-8">
            <p className="hidden text-[11px] font-semibold uppercase tracking-[0.22em] text-ink-faint lg:block">
              Private ledger
            </p>
            <h1 className="font-display text-3xl font-medium tracking-tight text-ink lg:mt-2 lg:text-4xl">
              {title}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-6 text-ink-soft lg:mt-2">{description}</p>
          </header>

          <div className="flex flex-1 flex-col">
            <Outlet />
          </div>
        </main>
      </div>

      <MobileNav />
    </div>
  )
}
