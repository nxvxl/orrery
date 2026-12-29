import { LoaderCircle, Wifi, WifiOff } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useApiHealth, type ApiState } from './use-api-health'

type ApiStatusBadgeProps = {
  tone?: 'dark' | 'light'
  className?: string
}

const toneClasses = {
  dark: {
    base: 'bg-white/5 text-neutral-200 ring-1 ring-white/10',
    checking: 'text-neutral-200/70',
    online: 'text-neutral-200',
    offline: 'text-neutral-300',
  },
  light: {
    base: 'bg-surface text-ink-soft ring-1 ring-line',
    checking: 'text-ink-soft',
    online: 'text-neutral-700',
    offline: 'text-[#404040]',
  },
} as const

export function ApiStatusBadge({ tone = 'light', className }: ApiStatusBadgeProps) {
  const query = useApiHealth()
  const state: ApiState = query.isPending ? 'checking' : query.isSuccess ? 'online' : 'offline'
  const styles = toneClasses[tone]
  const label =
    state === 'checking' ? 'Checking API' : state === 'online' ? 'API connected' : 'API offline'
  const title = query.error instanceof Error ? query.error.message : undefined

  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium',
        styles.base,
        styles[state],
        className,
      )}
    >
      {state === 'checking' && <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />}
      {state === 'online' && <Wifi className="size-3.5" aria-hidden="true" />}
      {state === 'offline' && <WifiOff className="size-3.5" aria-hidden="true" />}
      {label}
    </span>
  )
}
