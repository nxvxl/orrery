import { X, ChevronDown } from 'lucide-react'
import {
  useEffect,
  useId,
  useRef,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
} from 'react'
import { cn } from '@/lib/cn'

type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger' | 'danger-soft' | 'on-dark'

type ButtonProps = ComponentProps<'button'> & {
  variant?: ButtonVariant
  size?: 'sm' | 'md' | 'lg'
  fullWidth?: boolean
}

const buttonBase =
  'inline-flex items-center justify-center gap-2 rounded-control font-bold whitespace-nowrap transition-[background-color,color,border-color,box-shadow,transform] duration-150 max-lg:min-h-11 active:translate-y-[2px] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:translate-y-0 disabled:shadow-none'

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-neutral-900 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_2px_0_#000000,0_10px_16px_-10px_rgba(0,0,0,0.55)] hover:bg-neutral-800 active:shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_0_0_#000000]',
  accent:
    'bg-white text-neutral-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_2px_0_#8a8a8a,0_10px_16px_-10px_rgba(0,0,0,0.55)] hover:bg-neutral-200 active:shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_0_0_#8a8a8a]',
  secondary:
    'border border-line-strong bg-surface text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_1px_0_#777773] hover:border-neutral-700/45 hover:bg-surface-soft',
  ghost: 'text-ink-soft hover:bg-surface-muted hover:text-ink',
  danger:
    'bg-danger-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_2px_0_#000000] hover:bg-danger-700',
  'danger-soft':
    'border border-danger-100 bg-danger-50 text-danger-700 hover:border-danger-600/30 hover:bg-danger-100',
  'on-dark':
    'border border-white/20 bg-white/[0.06] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:border-white/35 hover:bg-white/[0.12]',
}

const buttonSizes = {
  sm: 'min-h-9 px-3 text-xs',
  md: 'min-h-10 px-4 text-[0.8125rem]',
  lg: 'min-h-11 px-5 text-sm',
}

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        buttonBase,
        buttonVariants[variant],
        buttonSizes[size],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    />
  )
}

type IconButtonProps = ComponentProps<'button'> & {
  label: string
  tone?: 'default' | 'danger' | 'on-dark' | 'bare'
  size?: 'sm' | 'md'
}

const iconTones = {
  default: 'border border-line bg-surface text-ink-soft shadow-[0_1px_0_rgb(10_10_10/0.08)] hover:border-line-strong hover:bg-surface-soft hover:text-ink',
  danger: 'border border-danger-100 bg-danger-50 text-danger-700 hover:border-danger-600/30 hover:bg-danger-100',
  'on-dark': 'border border-white/15 bg-white/[0.06] text-white hover:bg-white/15',
  bare: 'text-ink-soft hover:bg-surface-muted hover:text-ink',
}

export function IconButton({
  label,
  tone = 'default',
  size = 'md',
  className,
  type = 'button',
  children,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-control transition-colors',
        size === 'sm' ? 'size-10 sm:size-9' : 'size-11 sm:size-10',
        iconTones[tone],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

type PillTone = 'neutral' | 'positive' | 'negative' | 'info' | 'ink' | 'outline' | 'on-dark'

const pillTones: Record<PillTone, string> = {
  neutral: 'bg-surface-muted text-ink-soft',
  positive: 'bg-neutral-100 text-neutral-900',
  negative: 'bg-expense-soft text-expense',
  info: 'bg-white text-neutral-700 ring-1 ring-inset ring-neutral-300',
  ink: 'bg-neutral-900 text-white',
  outline: 'border border-line bg-transparent text-ink-soft',
  'on-dark': 'bg-white/10 text-white',
}

export function Pill({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: PillTone
  className?: string
  children: ReactNode
}) {
  return <span className={cn('status-pill', pillTones[tone], className)}>{children}</span>
}

type SegmentedOption<T extends string> = {
  value: T
  label: ReactNode
  count?: number
}

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  size = 'md',
  className,
}: {
  label: string
  value: T
  options: Array<SegmentedOption<T>>
  onChange: (value: T) => void
  size?: 'sm' | 'md'
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-control border border-line-strong bg-surface-muted/70 p-0.5 shadow-[inset_0_1px_2px_rgb(10_10_10/0.08)]',
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-[0.25rem] font-bold transition-colors',
              size === 'sm' ? 'min-h-8 px-3 text-xs' : 'min-h-9 px-3.5 text-xs',
              active
                ? 'bg-neutral-900 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.15)]'
                : 'text-ink-soft hover:bg-surface hover:text-ink',
            )}
          >
            {option.label}
            {option.count !== undefined && (
              <span
                className={cn(
                  'rounded-[0.1875rem] px-1.5 text-[0.6875rem] leading-4 tabular-nums',
                  active ? 'bg-white/15 text-white' : 'bg-surface-muted text-ink-soft',
                )}
              >
                {option.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function Select({
  className,
  children,
  ...rest
}: ComponentProps<'select'>) {
  return (
    <div className="relative">
      <select {...rest} className={cn('field-input appearance-none pr-10', className)}>
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
      />
    </div>
  )
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  if (!children) return null
  return (
    <p id={id} className="field-error" role="alert">
      <span aria-hidden="true" className="mt-px inline-block size-1.5 shrink-0 rounded-full bg-danger-600" />
      {children}
    </p>
  )
}

type ModalVariant = 'center' | 'wide' | 'sheet'

export function Modal({
  title,
  description,
  onClose,
  children,
  footer,
  variant = 'center',
  hideHeader = false,
}: {
  title: string
  description?: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  variant?: ModalVariant
  hideHeader?: boolean
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

  const handleCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault()
    onClose()
  }

  const handleClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      className={cn(
        'app-dialog',
        variant === 'sheet' ? 'dialog-sheet' : variant === 'wide' ? 'dialog-center dialog-wide' : 'dialog-center',
      )}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={handleCancel}
      onClick={handleClick}
    >
      <div
        className={cn(
          'dialog-card flex flex-col overflow-hidden border border-neutral-950/40 bg-surface text-ink shadow-float',
          variant === 'sheet'
            ? 'h-dvh rounded-l-[0.75rem]'
            : 'max-h-[calc(100dvh-2rem)] rounded-[0.625rem]',
        )}
      >
        {!hideHeader && (
          <header className="on-dark flex items-start justify-between gap-4 border-b border-white/10 bg-neutral-900 px-5 py-4 text-white sm:px-6">
            <div className="min-w-0">
              <h2 id={titleId} className="font-display text-[1.35rem] font-bold leading-tight tracking-[-0.03em]">
                {title}
              </h2>
              {description && (
                <p id={descriptionId} className="mt-1 max-w-prose text-xs leading-5 text-white/70">
                  {description}
                </p>
              )}
            </div>
            <IconButton label="Close dialog" tone="on-dark" onClick={onClose} className="-mr-1 -mt-1">
              <X className="size-[1.125rem]" aria-hidden="true" />
            </IconButton>
          </header>
        )}
        <div
          className={cn(
            'min-h-0 flex-1 overflow-y-auto overscroll-contain',
            variant === 'sheet' ? 'px-5 py-5 sm:px-7' : 'px-5 py-5 sm:px-6',
          )}
        >
          {children}
        </div>
        {footer && (
          <footer className="flex flex-col gap-2.5 border-t border-line-strong/70 bg-surface-soft px-5 py-3.5 sm:flex-row sm:items-center sm:justify-end sm:px-6">
            {footer}
          </footer>
        )}
      </div>
    </dialog>
  )
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  onConfirm,
  onClose,
  tone = 'danger',
  children,
  confirmDisabled = false,
}: {
  title: string
  description: ReactNode
  confirmLabel: string
  cancelLabel?: string
  onConfirm: () => void
  onClose: () => void
  tone?: 'danger' | 'primary'
  children?: ReactNode
  confirmDisabled?: boolean
}) {
  return (
    <Modal
      title={title}
      description={description}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} disabled={confirmDisabled}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  )
}
