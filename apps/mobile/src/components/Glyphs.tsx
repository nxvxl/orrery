import { StyleSheet, Text, View } from 'react-native'
import {
  ArrowLeftRight,
  BadgeDollarSign,
  Banknote,
  BriefcaseBusiness,
  Car,
  CircleDollarSign,
  Coins,
  CreditCard,
  Gift,
  HeartPulse,
  House,
  Landmark,
  Laptop,
  Plane,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Tag,
  TrainFront,
  TrendingUp,
  Tv,
  UtensilsCrossed,
  Vault,
  Wallet,
  Zap,
  Package,
  type LucideIcon,
} from 'lucide-react-native'
import type { AccountType, AssetClass, TransactionType } from '@orrery/api-client'
import { accountTypeTones, assetClassTones, colors, radius } from '@/theme/tokens'

type Visual = { icon: LucideIcon; ink: string; tint: string }

const CATEGORY_VISUALS: Record<string, Visual> = {
  groceries: { icon: ShoppingBasket, ink: '#9b4a1b', tint: '#fbece2' },
  dining: { icon: UtensilsCrossed, ink: '#9b4a1b', tint: '#fbece2' },
  housing: { icon: House, ink: '#8b482d', tint: '#f9ece5' },
  transport: { icon: TrainFront, ink: '#2b5f8c', tint: '#e7f1f9' },
  shopping: { icon: ShoppingBag, ink: '#983760', tint: '#fae9f0' },
  health: { icon: HeartPulse, ink: '#ad3a4c', tint: '#fceaec' },
  utilities: { icon: Zap, ink: '#866008', tint: '#faf0d4' },
  subscriptions: { icon: Tv, ink: '#5d44a0', tint: '#f0ebfa' },
  travel: { icon: Plane, ink: '#1d6a78', tint: '#e2f4f6' },
  salary: { icon: BriefcaseBusiness, ink: '#34528e', tint: '#e9eefa' },
  freelance: { icon: Laptop, ink: '#34528e', tint: '#e9eefa' },
  'gifts received': { icon: Gift, ink: '#8b3f6b', tint: '#f8eaf2' },
  interest: { icon: Wallet, ink: '#236b50', tint: '#e4f3ec' },
  other: { icon: Tag, ink: '#5e5951', tint: '#f1efeb' },
  'other income': { icon: Tag, ink: '#5e5951', tint: '#f1efeb' },
}

function categoryVisual(name: string | undefined, type: TransactionType): Visual {
  if (type === 'transfer') {
    return { icon: ArrowLeftRight, ink: colors.transfer, tint: colors.transferSoft }
  }
  const key = (name ?? '').trim().toLowerCase()
  return CATEGORY_VISUALS[key] ?? { icon: Tag, ink: '#5e5951', tint: '#f1efeb' }
}

export function GlyphTile({
  icon: Icon,
  ink,
  tint,
  size = 34,
  muted = false,
}: {
  icon: LucideIcon
  ink: string
  tint: string
  size?: number
  muted?: boolean
}) {
  return (
    <View
      style={[
        styles.tile,
        {
          width: size,
          height: size,
          backgroundColor: tint,
          borderColor: `${ink}33`,
          opacity: muted ? 0.6 : 1,
        },
      ]}
    >
      <Icon color={muted ? colors.inkFaint : ink} size={size * 0.48} strokeWidth={1.9} />
    </View>
  )
}

export function CategoryGlyph({
  categoryName,
  type,
  size = 34,
}: {
  categoryName?: string
  type: TransactionType
  size?: number
}) {
  const visual = categoryVisual(categoryName, type)
  return <GlyphTile icon={visual.icon} ink={visual.ink} tint={visual.tint} size={size} />
}

const ACCOUNT_ICONS: Record<AccountType, LucideIcon> = {
  bank: Landmark,
  ewallet: Smartphone,
  cash: Banknote,
  credit_card: CreditCard,
  other: Vault,
}

const ASSET_ICONS: Record<AssetClass, LucideIcon> = {
  gold: Coins,
  silver: CircleDollarSign,
  stocks: TrendingUp,
  bonds: BadgeDollarSign,
  property: House,
  vehicle: Car,
  other: Package,
}

export function AssetGlyph({
  assetClass,
  size = 34,
  muted = false,
}: {
  assetClass: AssetClass
  size?: number
  muted?: boolean
}) {
  const tone = assetClassTones[assetClass] ?? assetClassTones.other
  return (
    <GlyphTile
      icon={ASSET_ICONS[assetClass] ?? Package}
      ink={tone.ink}
      tint={tone.tint}
      size={size}
      muted={muted}
    />
  )
}

export function AccountGlyph({
  type,
  size = 34,
  muted = false,
}: {
  type: AccountType
  size?: number
  muted?: boolean
}) {
  const tone = accountTypeTones[type] ?? accountTypeTones.other
  return <GlyphTile icon={ACCOUNT_ICONS[type] ?? Vault} ink={tone.ink} tint={tone.tint} size={size} muted={muted} />
}

export function ProfileMark({ name }: { name: string }) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const initials =
    parts.length === 0
      ? '?'
      : parts.length === 1
        ? parts[0].slice(0, 2).toUpperCase()
        : `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
  return (
    <View style={styles.profileMark}>
      <Text style={styles.profileMarkText}>{initials}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    flexShrink: 0,
  },
  profileMark: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    backgroundColor: colors.carbon900,
  },
  profileMarkText: {
    fontFamily: 'HankenGrotesk_700Bold',
    fontSize: 11,
    color: colors.signal,
  },
})
