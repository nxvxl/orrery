import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { listSpaces } from '@/lib/api'
import { LiveWorkspaceContext, type LiveWorkspaceContextValue } from './live-workspace-context'

const ACTIVE_SPACE_KEY = 'orrery-live-space'

export function LiveWorkspaceProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [activeSpaceId, setActiveSpaceId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(ACTIVE_SPACE_KEY)
    } catch {
      return null
    }
  })

  const spacesQuery = useQuery({
    queryKey: ['live', 'spaces'],
    queryFn: listSpaces,
  })
  const spaces = useMemo(() => spacesQuery.data ?? [], [spacesQuery.data])
  const activeSpace = spaces.find((space) => space.id === activeSpaceId) ?? spaces[0]

  const selectSpace = useCallback((spaceId: string) => {
    setActiveSpaceId(spaceId)
    try {
      window.localStorage.setItem(ACTIVE_SPACE_KEY, spaceId)
    } catch {
      // localStorage may be unavailable; selection still works in memory.
    }
  }, [])

  const clearSpace = useCallback(() => {
    setActiveSpaceId(null)
    try {
      window.localStorage.removeItem(ACTIVE_SPACE_KEY)
    } catch {
      // localStorage may be unavailable.
    }
  }, [])

  const reloadSpaces = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['live', 'spaces'] })
  }, [queryClient])

  const value = useMemo<LiveWorkspaceContextValue>(
    () => ({
      spaces,
      activeSpace,
      isPending: spacesQuery.isPending,
      error: spacesQuery.error,
      selectSpace,
      clearSpace,
      reloadSpaces,
    }),
    [spaces, activeSpace, spacesQuery.isPending, spacesQuery.error, selectSpace, clearSpace, reloadSpaces],
  )

  return <LiveWorkspaceContext.Provider value={value}>{children}</LiveWorkspaceContext.Provider>
}
