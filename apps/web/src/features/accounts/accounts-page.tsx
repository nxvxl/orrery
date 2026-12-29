import { WalletCards } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'

export function AccountsPage() {
  return (
    <EmptyState
      eyebrow="Accounts"
      title="Every balance, gathered in one place."
      description="Cash, bank accounts, e-wallets, and cards will live here so your net worth always starts from a clear, current number."
      icon={WalletCards}
      planned={[
        'Cash, bank, and e-wallet accounts',
        'Opening and current balances',
        'Transfers between accounts',
      ]}
    />
  )
}
