import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { api, clearStoredRefreshToken } from '@/lib/api'
import { colors } from '@/theme/tokens'
import {
  apiBaseUrlFor,
  defaultServerUrl as resolveDefaultServerUrl,
  normalizeServerUrl,
  SERVER_URL_STORAGE_KEY,
  type NormalizeServerResult,
} from './server-url'

type ServerConfigValue = {
  /** Canonical server origin without /api/v1. */
  serverUrl: string
  /** Full API base URL including /api/v1. */
  apiBaseUrl: string
  /** Build-time default server. */
  defaultServerUrl: string
  isCustom: boolean
  setServerUrl: (raw: string) => Promise<NormalizeServerResult>
  resetServerUrl: () => Promise<void>
}

const ServerConfigContext = createContext<ServerConfigValue | null>(null)

export function ServerProvider({ children }: { children: ReactNode }) {
  const defaultServerUrl = useMemo(resolveDefaultServerUrl, [])
  const [serverUrl, setServerUrlState] = useState(defaultServerUrl)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const stored = await SecureStore.getItemAsync(SERVER_URL_STORAGE_KEY)
        if (!active) return
        if (stored) {
          const normalized = normalizeServerUrl(stored)
          if (normalized.ok) {
            api.setBaseUrl(normalized.apiBaseUrl)
            setServerUrlState(normalized.serverUrl)
          } else {
            void SecureStore.deleteItemAsync(SERVER_URL_STORAGE_KEY).catch(() => {})
          }
        }
      } catch {
        // Keep the build-time default if storage cannot be read.
      } finally {
        if (active) setLoaded(true)
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const value = useMemo<ServerConfigValue>(
    () => ({
      serverUrl,
      apiBaseUrl: apiBaseUrlFor(serverUrl),
      defaultServerUrl,
      isCustom: serverUrl !== defaultServerUrl,
      async setServerUrl(raw) {
        const normalized = normalizeServerUrl(raw)
        if (!normalized.ok) return normalized
        if (normalized.serverUrl !== serverUrl) {
          await clearStoredRefreshToken()
          api.setBaseUrl(normalized.apiBaseUrl)
          await SecureStore.setItemAsync(SERVER_URL_STORAGE_KEY, normalized.serverUrl)
          setServerUrlState(normalized.serverUrl)
        }
        return normalized
      },
      async resetServerUrl() {
        if (serverUrl !== defaultServerUrl) {
          await clearStoredRefreshToken()
          api.setBaseUrl(apiBaseUrlFor(defaultServerUrl))
          setServerUrlState(defaultServerUrl)
        }
        await SecureStore.deleteItemAsync(SERVER_URL_STORAGE_KEY)
      },
    }),
    [defaultServerUrl, serverUrl],
  )

  if (!loaded) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.ink} />
      </View>
    )
  }

  return <ServerConfigContext.Provider value={value}>{children}</ServerConfigContext.Provider>
}

export function useServerConfig(): ServerConfigValue {
  const context = useContext(ServerConfigContext)
  if (!context) {
    throw new Error('useServerConfig must be used inside ServerProvider')
  }
  return context
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.canvas,
  },
})
