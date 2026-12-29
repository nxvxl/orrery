# Shared Packages

Framework-agnostic code shared by `apps/web` and `apps/mobile`. Packages are
resolved through root npm workspaces (`package.json` at the repository root)
and exported as TypeScript source, so no separate build step is required.

## `@orrery/api-client`

`packages/api-client` is the single typed client for the `/api/v1` contract:

- Request/response types matching `apps/api/openapi.yaml`.
- `ApiError` and the `{ error: { code, message, details? } }` envelope parser.
- Endpoint helpers for auth, profile, spaces, sharing, accounts, categories,
  transactions, assets, and overview.
- Auth-aware transport: in-memory access token, single-flight refresh, one
  retry after a `401`, optional `Idempotency-Key` on transaction creation.
- Two auth modes:
  - `clientType: 'web'` — refresh token lives in the `HttpOnly` cookie
    (`credentials: 'include'`, no body token).
  - `clientType: 'mobile'` — adds `X-Client-Type: mobile`, sends the refresh
    token in request bodies, and receives rotated refresh tokens through the
    caller-supplied `getRefreshToken` / `setRefreshToken` hooks (for
    `expo-secure-store`).

```ts
import { createApiClient } from '@orrery/api-client'

const api = createApiClient({
  baseUrl: 'https://api.example.com/api/v1',
  clientType: 'mobile',
  getRefreshToken: () => SecureStore.getItemAsync('orrery_refresh'),
  setRefreshToken: (token) => token ? SecureStore.setItemAsync('orrery_refresh', token) : SecureStore.deleteItemAsync('orrery_refresh'),
  onSessionExpired: () => signOutLocally(),
})
```

Do not add React, DOM, or React Native imports to this package. UI, theme, and
platform code stay in each app.
