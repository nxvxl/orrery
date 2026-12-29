import { createContext, useContext } from 'react'
import type { Space } from '@/lib/api'

export type LiveWorkspaceContextValue = {
  spaces: Space[]
  activeSpace: Space | undefined
  isPending: boolean
  error: unknown
  selectSpace: (spaceId: string) => void
  clearSpace: () => void
  reloadSpaces: () => Promise<void>
}

export const LiveWorkspaceContext = createContext<LiveWorkspaceContextValue | null>(null)

export function useLiveWorkspace(): LiveWorkspaceContextValue {
  const context = useContext(LiveWorkspaceContext)
  if (!context) {
    throw new Error('useLiveWorkspace must be used inside LiveWorkspaceProvider')
  }
  return context
}
