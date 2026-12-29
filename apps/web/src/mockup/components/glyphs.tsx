import {
  ArrowLeftRight,
  Backpack,
  BadgeDollarSign,
  BaggageClaim,
  Banknote,
  Bike,
  BookOpen,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  CircleDollarSign,
  Coins,
  CreditCard,
  Gift,
  HandCoins,
  HeartPulse,
  House,
  Landmark,
  Laptop,
  Package,
  Palette,
  Plane,
  Shapes,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Tag,
  TrainFront,
  Tv,
  UtensilsCrossed,
  Vault,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import {
  ACCOUNT_TYPE_TONES,
  ASSET_CLASS_MAP,
  EXPENSE_TONE,
  INCOME_TONE,
  TRANSFER_TONE,
  categoryTone,
} from '../catalog'
import { initialsOf } from '../format'
import type { AccountType, AssetClassKey, Member, TransactionType } from '../types'
import { cn } from '@/lib/cn'

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  tag: Tag,
  wallet: Wallet,
  briefcase: BriefcaseBusiness,
  gift: Gift,
  home: House,
  basket: ShoppingBasket,
  utensils: UtensilsCrossed,
  train: TrainFront,
  bag: ShoppingBag,
  heart: HeartPulse,
  bolt: Zap,
  tv: Tv,
  plane: Plane,
  book: BookOpen,
  laptop: Laptop,
  backpack: Backpack,
  'hand-coins': HandCoins,
  palette: Palette,
}

const ACCOUNT_ICONS: Record<AccountType, LucideIcon> = {
  bank: Landmark,
  ewallet: Smartphone,
  cash: Banknote,
  credit: CreditCard,
  other: Vault,
}

const ASSET_ICONS: Record<AssetClassKey, LucideIcon> = {
  gold: Coins,
  silver: CircleDollarSign,
  stocks: ChartNoAxesCombined,
  bonds: BadgeDollarSign,
  property: House,
  vehicle: Bike,
  other: Package,
}

export function CategoryIconGraphic({
  icon,
  className,
}: {
  icon: string
  className?: string
}) {
  const Icon = CATEGORY_ICONS[icon] ?? Tag
  return <Icon className={className} strokeWidth={1.8} aria-hidden="true" />
}

export function CategoryGlyph({
  icon,
  kind,
  size = 'md',
  className,
}: {
  icon: string | undefined
  kind: TransactionType
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const Icon =
    kind === 'transfer' && !icon
      ? ArrowLeftRight
      : (CATEGORY_ICONS[icon ?? 'tag'] ?? Tag)
  const tone =
    kind === 'transfer'
      ? TRANSFER_TONE
      : icon
        ? categoryTone(icon)
        : kind === 'income'
          ? INCOME_TONE
          : EXPENSE_TONE
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: tone.tint, color: tone.ink }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-control border border-current/20',
        size === 'sm' && 'size-8',
        size === 'md' && 'size-9',
        size === 'lg' && 'size-12',
        className,
      )}
    >
      <Icon
        strokeWidth={1.9}
        className={cn(size === 'sm' ? 'size-4' : size === 'md' ? 'size-[1.05rem]' : 'size-5')}
      />
    </span>
  )
}

export function AccountGlyph({
  type,
  size = 'md',
  className,
}: {
  type: AccountType
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const Icon = ACCOUNT_ICONS[type]
  const tone = ACCOUNT_TYPE_TONES[type]
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: tone.tint, color: tone.ink }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-control border border-current/20',
        size === 'sm' && 'size-8',
        size === 'md' && 'size-9',
        size === 'lg' && 'size-12',
        className,
      )}
    >
      <Icon
        strokeWidth={1.9}
        className={cn(size === 'sm' ? 'size-4' : size === 'md' ? 'size-[1.05rem]' : 'size-5')}
      />
    </span>
  )
}

export function AssetGlyph({
  assetClass,
  size = 'md',
  className,
}: {
  assetClass: AssetClassKey
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const Icon = ASSET_ICONS[assetClass] ?? BaggageClaim
  const meta = ASSET_CLASS_MAP[assetClass]
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: meta.tint, color: meta.ink }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-control border border-current/20',
        size === 'sm' && 'size-8',
        size === 'md' && 'size-9',
        size === 'lg' && 'size-12',
        className,
      )}
    >
      <Icon
        strokeWidth={1.9}
        className={cn(size === 'sm' ? 'size-4' : size === 'md' ? 'size-[1.05rem]' : 'size-5')}
      />
    </span>
  )
}

const MEMBER_TONES: Record<Member['tone'], string> = {
  ink: 'bg-neutral-900 text-white',
  graphite: 'bg-neutral-700 text-white',
  mist: 'bg-neutral-200 text-neutral-700',
  signal: 'bg-white text-neutral-950',
}

export function MemberAvatar({
  member,
  size = 'md',
  className,
}: {
  member: Pick<Member, 'name' | 'tone'>
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-[0.3rem] border border-current/15 font-bold tracking-tight',
        MEMBER_TONES[member.tone],
        size === 'sm' && 'size-8 text-[0.6875rem]',
        size === 'md' && 'size-9 text-xs',
        size === 'lg' && 'size-11 text-sm',
        className,
      )}
    >
      {initialsOf(member.name)}
    </span>
  )
}

export function SpaceMark({
  name,
  size = 'md',
  inverse = false,
  className,
}: {
  name: string
  size?: 'sm' | 'md' | 'lg'
  /** White tile for dark chrome; ink tile on paper. */
  inverse?: boolean
  className?: string
}) {
  const letters = initialsOf(name).slice(0, 2)
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-control border font-bold tracking-tight',
        inverse
          ? 'border-white/20 bg-white text-neutral-950'
          : 'border-neutral-950/15 bg-neutral-900 text-white',
        size === 'sm' && 'size-7 text-[0.6875rem]',
        size === 'md' && 'size-9 text-xs',
        size === 'lg' && 'size-11 text-sm',
        className,
      )}
    >
      {letters}
    </span>
  )
}

export function BrandMarkArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={cn('size-10 shrink-0', className)}>
      <rect x="1" y="1" width="46" height="46" rx="9" fill="#0A0A0A" stroke="#FFFFFF" strokeOpacity="0.16" />
      <g fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeWidth="1.5">
        <ellipse cx="24" cy="24" rx="15.75" ry="5.8" transform="rotate(-26 24 24)" strokeOpacity="0.72" />
        <ellipse cx="24" cy="24" rx="15.75" ry="5.8" transform="rotate(30 24 24)" strokeOpacity="0.34" />
      </g>
      <circle cx="24" cy="24" r="6.2" fill="#FFFFFF" />
      <circle cx="24" cy="24" r="2.05" fill="#0A0A0A" />
      <circle cx="35.8" cy="28" r="1.8" fill="#FFFFFF" />
      <circle cx="12.9" cy="14.75" r="1.45" fill="#FFFFFF" />
    </svg>
  )
}

export function Kbd({ children }: { children: string }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-line bg-surface px-1.5 font-sans text-[0.625rem] font-semibold text-ink-faint">
      {children}
    </kbd>
  )
}

export function ShapesGlyph() {
  return <Shapes className="size-4" aria-hidden="true" />
}
