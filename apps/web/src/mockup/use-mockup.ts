import { useContext } from 'react'
import { MockupContext, type MockupContextValue } from './mockup-context'

export function useMockup(): MockupContextValue {
  const context = useContext(MockupContext)
  if (!context) {
    throw new Error('useMockup must be used inside MockupProvider')
  }
  return context
}
