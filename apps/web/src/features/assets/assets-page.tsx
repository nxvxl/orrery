import { Gem } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'

export function AssetsPage() {
  return (
    <EmptyState
      eyebrow="Assets"
      title="Keep sight of what you own."
      description="Track property, savings, valuables, and investments, then watch their value change over time alongside your day-to-day money."
      icon={Gem}
      planned={[
        'Property, vehicles, and valuables',
        'Value updates and history',
        'Asset allocation at a glance',
      ]}
    />
  )
}
