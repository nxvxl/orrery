import { createContext } from 'react'
import type { TransactionType } from './types'

export type TransactionModalRequest = {
  type?: TransactionType
  transactionId?: string
}

export type ShellContextValue = {
  openTransaction: (request?: TransactionModalRequest) => void
}

export const ShellContext = createContext<ShellContextValue | null>(null)
