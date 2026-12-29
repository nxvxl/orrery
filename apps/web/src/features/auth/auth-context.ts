import { createContext } from 'react'
import type { User } from '@/lib/api'

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated'

export type AuthContextValue = {
  status: AuthStatus
  user: User | null
  signIn: (input: { username: string; password: string }) => Promise<User>
  register: (input: { username: string; password: string; displayName?: string }) => Promise<User>
  signOut: () => Promise<void>
  updateDisplayName: (displayName: string) => Promise<User>
  refreshUser: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
