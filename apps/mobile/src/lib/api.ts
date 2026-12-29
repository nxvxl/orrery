import * as SecureStore from 'expo-secure-store'
import { createApiClient } from '@orrery/api-client'
import { apiBaseUrlFor, defaultServerUrl } from '@/server/server-url'

/** Build-time default server; can be overridden on-device at runtime. */
export const DEFAULT_SERVER_URL = defaultServerUrl()

const REFRESH_TOKEN_KEY = 'orrery_refresh'

export const api = createApiClient({
  baseUrl: apiBaseUrlFor(DEFAULT_SERVER_URL),
  clientType: 'mobile',
  getRefreshToken: () => SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
  setRefreshToken: async (token) => {
    if (token) {
      await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token)
    } else {
      await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY)
    }
  },
})

export async function clearStoredRefreshToken(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY)
  } catch {
    // Best-effort cleanup when switching servers.
  }
}
