import { ArrowLeftRight } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'

export function TransactionsPage() {
  return (
    <EmptyState
      eyebrow="Transactions"
      title="Your money in motion, in one timeline."
      description="Income, expenses, and transfers will land here with categories, notes, and filters that make monthly review effortless."
      icon={ArrowLeftRight}
      planned={[
        'Add income and expenses',
        'Search, filter, and categorize',
        'Monthly summaries and trends',
      ]}
    />
  )
}
