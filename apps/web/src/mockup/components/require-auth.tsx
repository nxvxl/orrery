import { Navigate, Outlet, useLocation } from 'react-router'
import { useMockup } from '../use-mockup'

export function RequireAuth() {
  const { authed } = useMockup()
  const location = useLocation()

  if (!authed) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    )
  }

  return <Outlet />
}
