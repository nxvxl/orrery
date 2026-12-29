import {
  ArrowLeftRight,
  Gem,
  LayoutDashboard,
  Settings,
  WalletCards,
  type LucideIcon,
} from 'lucide-react'

export type NavItem = {
  to: string
  label: string
  description: string
  icon: LucideIcon
  end?: boolean
}

export const workspaceNav: NavItem[] = [
  {
    to: '/',
    label: 'Overview',
    description: 'Your financial snapshot at a glance.',
    icon: LayoutDashboard,
    end: true,
  },
  {
    to: '/transactions',
    label: 'Transactions',
    description: 'Every income and expense, organized.',
    icon: ArrowLeftRight,
  },
  {
    to: '/accounts',
    label: 'Accounts',
    description: 'Balances across cash, banks, and cards.',
    icon: WalletCards,
  },
  {
    to: '/assets',
    label: 'Assets',
    description: 'Things you own and what they are worth.',
    icon: Gem,
  },
]

export const systemNav: NavItem[] = [
  {
    to: '/settings',
    label: 'Settings',
    description: 'Preferences, currencies, and connections.',
    icon: Settings,
  },
]

export const allNavItems: NavItem[] = [...workspaceNav, ...systemNav]

export function findNavItem(pathname: string): NavItem | undefined {
  return allNavItems.find((item) =>
    item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`),
  )
}
