import {
  ArrowLeftRight,
  Gem,
  Orbit,
  Settings2,
  Tags,
  WalletCards,
  type LucideIcon,
} from 'lucide-react'

export type ShellNavItem = {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

export const trackNav: ShellNavItem[] = [
  { to: '/', label: 'Overview', icon: Orbit, end: true },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/accounts', label: 'Accounts', icon: WalletCards },
  { to: '/assets', label: 'Assets', icon: Gem },
  { to: '/categories', label: 'Categories', icon: Tags },
]

export const manageNav: ShellNavItem[] = [{ to: '/spaces', label: 'Space settings', icon: Settings2 }]

export const mobilePrimaryNav: ShellNavItem[] = [
  { to: '/', label: 'Overview', icon: Orbit, end: true },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/accounts', label: 'Accounts', icon: WalletCards },
  { to: '/assets', label: 'Assets', icon: Gem },
]

export const mobileMorePaths = ['/categories', '/spaces', '/account']

export function isMorePath(pathname: string): boolean {
  return mobileMorePaths.some((path) => pathname === path || pathname.startsWith(`${path}/`))
}
