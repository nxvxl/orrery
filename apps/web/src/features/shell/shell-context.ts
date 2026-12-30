import { createContext, useContext } from 'react'
import type { Transaction, TransactionType } from '@/lib/api'

export type TransactionModalRequest = {
  type?: TransactionType
  transactionId?: string
  /** The full transaction when the caller already has it, avoiding a refetch. */
  transaction?: Transaction
}

export type LiveShellContextValue = {
  openTransaction: (request?: TransactionModalRequest) => void
}

export const LiveShellContext = createContext<LiveShellContextValue | null>(null)

export function useLiveShell(): LiveShellContextValue {
  const context = useContext(LiveShellContext)
  if (!context) {
    throw new Error('useLiveShell must be used inside LiveShellContext')
  }
  return context
}
