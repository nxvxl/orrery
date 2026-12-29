import { useQuery } from '@tanstack/react-query'
import { getHealth } from '@/lib/api'

export const healthQueryKey = ['system', 'health'] as const

export type ApiState = 'checking' | 'online' | 'offline'

export function useApiHealth() {
  return useQuery({
    queryKey: healthQueryKey,
    queryFn: () => getHealth(),
    refetchInterval: 30_000,
    retry: 1,
  })
}

export function useApiState(): ApiState {
  const query = useApiHealth()
  if (query.isPending) return 'checking'
  return query.isSuccess ? 'online' : 'offline'
}
