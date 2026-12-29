import { useCallback, useMemo, useState } from 'react'
import { Outlet } from 'react-router'
import { ShellContext, type TransactionModalRequest } from '../shell-context'
import { useMockup } from '../use-mockup'
import { MobileHeader, MobileNav } from './mobile-chrome'
import { Sidebar } from './sidebar'
import { Toasts } from './toasts'
import { TransactionModal } from './transaction-modal'

type ModalState = {
  key: number
  request: TransactionModalRequest
}

export function AppShell() {
  const { activeSpace } = useMockup()
  const [modal, setModal] = useState<ModalState | null>(null)

  const openTransaction = useCallback((request: TransactionModalRequest = {}) => {
    setModal((current) => ({ key: (current?.key ?? 0) + 1, request }))
  }, [])

  const shellValue = useMemo(() => ({ openTransaction }), [openTransaction])

  const editingTransaction = modal?.request.transactionId
    ? activeSpace.transactions.find((tx) => tx.id === modal.request.transactionId)
    : undefined

  return (
    <ShellContext.Provider value={shellValue}>
      <div className="min-h-dvh lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
        <Sidebar />

        <div className="flex min-h-dvh min-w-0 flex-col">
          <MobileHeader />
          <main className="mx-auto w-full max-w-[86rem] flex-1 px-4 pb-28 pt-4 sm:px-6 sm:pt-5 lg:px-8 lg:pb-8 lg:pt-7 xl:px-10">
            <Outlet />
          </main>
        </div>

        <MobileNav />
        <Toasts />

        {modal && (
          <TransactionModal
            key={modal.key}
            initialType={modal.request.type}
            transaction={editingTransaction}
            onClose={() => setModal(null)}
          />
        )}
      </div>
    </ShellContext.Provider>
  )
}
