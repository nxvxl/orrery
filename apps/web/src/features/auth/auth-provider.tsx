import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  getMe,
  login,
  logout,
  refreshSession,
  register as registerRequest,
  setSessionExpiredHandler,
  updateMe,
  type User,
} from '@/lib/api'
import { AuthContext, type AuthContextValue, type AuthStatus } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUser] = useState<User | null>(null)

  useEffect(() => {
    let active = true
    setSessionExpiredHandler(() => {
      if (!active) return
      queryClient.clear()
      setUser(null)
      setStatus('unauthenticated')
    })

    void (async () => {
      const session = await refreshSession()
      if (!active) return
      if (session) {
        setUser(session.user)
        setStatus('authenticated')
      } else {
        setUser(null)
        setStatus('unauthenticated')
      }
    })()

    return () => {
      active = false
      setSessionExpiredHandler(null)
    }
  }, [queryClient])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      async signIn(input) {
        const session = await login(input)
        // Never let a previous account's cached spaces/ledger leak into a new session.
        queryClient.clear()
        setUser(session.user)
        setStatus('authenticated')
        return session.user
      },
      async register(input) {
        const session = await registerRequest({
          username: input.username,
          password: input.password,
          display_name: input.displayName,
        })
        queryClient.clear()
        setUser(session.user)
        setStatus('authenticated')
        return session.user
      },
      async signOut() {
        try {
          await logout()
        } finally {
          queryClient.clear()
          setUser(null)
          setStatus('unauthenticated')
        }
      },
      async updateDisplayName(displayName) {
        const updated = await updateMe({ display_name: displayName })
        setUser(updated)
        return updated
      },
      async refreshUser() {
        try {
          const fresh = await getMe()
          setUser(fresh)
          setStatus('authenticated')
        } catch {
          queryClient.clear()
          setUser(null)
          setStatus('unauthenticated')
        }
      },
    }),
    [status, user, queryClient],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
