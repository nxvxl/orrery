import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type {
  CreateSpaceInput,
  LoginInput,
  RegisterInput,
  Space,
  UpdateSpaceInput,
  User,
} from '@orrery/api-client'
import { api } from '@/lib/api'
import { useServerConfig } from '@/server/server-config'

export type SessionStatus = 'loading' | 'authenticated' | 'unauthenticated'

type SessionContextValue = {
  status: SessionStatus
  user: User | null
  spaces: Space[]
  activeSpace: Space | null
  activeSpaceId: string | null
  signIn: (input: LoginInput) => Promise<User>
  register: (input: RegisterInput) => Promise<User>
  signOut: () => Promise<void>
  selectSpace: (spaceId: string) => void
  refreshSpaces: (preferredId?: string | null) => Promise<Space[]>
  refreshUser: () => Promise<User>
  createSpace: (input: CreateSpaceInput) => Promise<Space>
  updateSpace: (spaceId: string, input: UpdateSpaceInput) => Promise<Space>
  deleteSpace: (spaceId: string) => Promise<void>
  leaveSpace: (spaceId: string) => Promise<void>
  completeOnboarding: (input: { base_currency: string; timezone: string }) => Promise<Space>
}

function chooseSpaceId(spaces: Space[], preferredId?: string | null): string | null {
  if (preferredId && spaces.some((space) => space.id === preferredId)) return preferredId
  const personal = spaces.find((space) => space.name.trim().toLowerCase() === 'personal')
  return personal?.id ?? spaces[0]?.id ?? null
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const { serverUrl } = useServerConfig()
  const previousServerUrl = useRef(serverUrl)
  const [status, setStatus] = useState<SessionStatus>('loading')
  const [user, setUser] = useState<User | null>(null)
  const [spaces, setSpaces] = useState<Space[]>([])
  const [activeSpaceId, setActiveSpaceId] = useState<string | null>(null)

  const clearLocalSession = useCallback(() => {
    queryClient.clear()
    setUser(null)
    setSpaces([])
    setActiveSpaceId(null)
    setStatus('unauthenticated')
  }, [queryClient])

  useEffect(() => {
    if (previousServerUrl.current === serverUrl) return
    previousServerUrl.current = serverUrl
    // A different backend has its own users and sessions; clear everything local.
    clearLocalSession()
  }, [clearLocalSession, serverUrl])

  useEffect(() => {
    let active = true
    api.setSessionExpiredHandler(() => {
      if (active) clearLocalSession()
    })

    void (async () => {
      try {
        const session = await api.refreshSession()
        if (!active) return
        if (!session) {
          setStatus('unauthenticated')
          return
        }
        const list = await api.listSpaces()
        if (!active) return
        setUser(session.user)
        setSpaces(list)
        setActiveSpaceId(chooseSpaceId(list))
        setStatus('authenticated')
      } catch {
        if (active) setStatus('unauthenticated')
      }
    })()

    return () => {
      active = false
      api.setSessionExpiredHandler(null)
    }
  }, [clearLocalSession])

  const loadSpaces = useCallback(async (preferredId?: string | null) => {
    const list = await api.listSpaces()
    setSpaces(list)
    setActiveSpaceId((current) => chooseSpaceId(list, preferredId ?? current))
    return list
  }, [])

  const value = useMemo<SessionContextValue>(() => {
    const activeSpace = spaces.find((space) => space.id === activeSpaceId) ?? null

    return {
      status,
      user,
      spaces,
      activeSpace,
      activeSpaceId,
      async signIn(input) {
        const session = await api.login(input)
        const list = await api.listSpaces()
        queryClient.clear()
        setUser(session.user)
        setSpaces(list)
        setActiveSpaceId(chooseSpaceId(list))
        setStatus('authenticated')
        return session.user
      },
      async register(input) {
        const session = await api.register(input)
        const list = await api.listSpaces()
        queryClient.clear()
        setUser(session.user)
        setSpaces(list)
        setActiveSpaceId(chooseSpaceId(list))
        setStatus('authenticated')
        return session.user
      },
      async signOut() {
        try {
          await api.logout()
        } catch {
          // Local sign-out still completes when the API is unreachable.
        } finally {
          clearLocalSession()
        }
      },
      selectSpace(spaceId) {
        if (spaces.some((space) => space.id === spaceId)) {
          setActiveSpaceId(spaceId)
        }
      },
      refreshSpaces(preferredId) {
        return loadSpaces(preferredId)
      },
      async refreshUser() {
        const fresh = await api.getMe()
        setUser(fresh)
        return fresh
      },
      async createSpace(input) {
        const created = await api.createSpace(input)
        queryClient.clear()
        const list = await api.listSpaces()
        setSpaces(list)
        setActiveSpaceId(chooseSpaceId(list, created.id))
        return created
      },
      async updateSpace(spaceId, input) {
        const updated = await api.updateSpace(spaceId, input)
        setSpaces((current) =>
          current.map((space) => (space.id === updated.id ? updated : space)),
        )
        return updated
      },
      async deleteSpace(spaceId) {
        await api.deleteSpace(spaceId)
        queryClient.clear()
        const list = await api.listSpaces()
        setSpaces(list)
        setActiveSpaceId((current) => chooseSpaceId(list, current === spaceId ? null : current))
      },
      async leaveSpace(spaceId) {
        await api.leaveSpace(spaceId)
        queryClient.clear()
        const list = await api.listSpaces()
        setSpaces(list)
        setActiveSpaceId((current) => chooseSpaceId(list, current === spaceId ? null : current))
      },
      async completeOnboarding(input) {
        if (!activeSpace) {
          throw new Error('No active space to set up.')
        }
        const updated = await api.updateSpace(activeSpace.id, {
          base_currency: input.base_currency,
          timezone: input.timezone,
        } satisfies UpdateSpaceInput)
        setSpaces((current) =>
          current.map((space) => (space.id === updated.id ? updated : space)),
        )
        return updated
      },
    }
  }, [activeSpaceId, clearLocalSession, loadSpaces, queryClient, spaces, status, user])

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext)
  if (!context) {
    throw new Error('useSession must be used inside SessionProvider')
  }
  return context
}
