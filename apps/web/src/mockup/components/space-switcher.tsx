import { Check, ChevronDown, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ROLE_LABEL } from '../catalog'
import { useMockup } from '../use-mockup'
import { SpaceMark } from './glyphs'
import { cn } from '@/lib/cn'

export function SpaceSwitcher({
  variant = 'sidebar',
  align = 'left',
}: {
  variant?: 'sidebar' | 'mobile'
  align?: 'left' | 'right'
}) {
  const { spaces, activeSpace, switchSpace } = useMockup()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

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

  const myRole = activeSpace.members.find((member) => member.isYou)?.role ?? 'owner'
  const isSidebar = variant === 'sidebar'

  const choose = (spaceId: string) => {
    setOpen(false)
    if (spaceId === activeSpace.id) return
    switchSpace(spaceId)
    navigate('/')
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
        <SpaceMark
          name={activeSpace.name}
          size={isSidebar ? 'md' : 'sm'}
          inverse={isSidebar}
        />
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
              {activeSpace.currency} · {ROLE_LABEL[myRole]}
            </span>
          ) : (
            <span className="block truncate text-[0.625rem] uppercase leading-3 tracking-[0.1em] text-ink-faint">
              {activeSpace.currency}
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
              const role = space.members.find((member) => member.isYou)?.role ?? 'owner'
              return (
                <li key={space.id}>
                  <button
                    type="button"
                    onClick={() => choose(space.id)}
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
                        {space.currency} · {ROLE_LABEL[role]} · {space.members.length}{' '}
                        {space.members.length === 1 ? 'member' : 'members'}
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
                navigate('/spaces?new=1')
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
