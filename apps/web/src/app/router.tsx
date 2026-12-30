import { createBrowserRouter } from 'react-router'
import { AuthPage } from '@/features/auth/auth-page'
import { LiveAccountPage } from '@/features/account/account-page'
import { LiveAccountsPage } from '@/features/accounts/accounts-page'
import { LiveAssetsPage } from '@/features/assets/assets-page'
import { LiveCategoriesPage } from '@/features/categories/categories-page'
import { LiveShell } from '@/features/shell/shell'
import { LiveSpacesPage } from '@/features/spaces/spaces-page'
import { LiveTransactionsPage } from '@/features/transactions/transactions-page'
import { LiveWorkspacePage } from '@/features/overview/overview-page'
import { OnboardingPage } from '@/features/auth/onboarding-page'
import { NotFoundPage } from './not-found-page'

const liveChildren = [
  { index: true, element: <LiveWorkspacePage /> },
  { path: 'transactions', element: <LiveTransactionsPage /> },
  { path: 'accounts', element: <LiveAccountsPage /> },
  { path: 'categories', element: <LiveCategoriesPage /> },
  { path: 'assets', element: <LiveAssetsPage /> },
  { path: 'spaces', element: <LiveSpacesPage /> },
  { path: 'account', element: <LiveAccountPage /> },
]

export const router = createBrowserRouter([
  { path: '/login', element: <AuthPage mode="signin" /> },
  { path: '/register', element: <AuthPage mode="register" /> },
  { path: '/onboarding', element: <OnboardingPage /> },
  { element: <LiveShell />, children: liveChildren },
  { path: '/live', element: <LiveShell />, children: liveChildren },
  { path: '*', element: <NotFoundPage /> },
])
