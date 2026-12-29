import Constants from 'expo-constants'
import { Platform } from 'react-native'

export const SERVER_URL_STORAGE_KEY = 'orrery_api_base_url'
export const API_PATH_PREFIX = '/api/v1'

export type NormalizedServer = {
  /** Canonical server origin, without the /api/v1 suffix. */
  serverUrl: string
  /** Full API base URL including /api/v1. */
  apiBaseUrl: string
}

export type NormalizeServerResult = ({ ok: true } & NormalizedServer) | { ok: false; error: string }

/**
 * Accepts a server origin such as http://192.168.1.20:8080 or
 * https://ledger.example.com/prefix. A trailing /api/v1 is tolerated and
 * stripped so the configured value stays a server address, not an API path.
 */
export function normalizeServerUrl(raw: string): NormalizeServerResult {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { ok: false, error: 'Enter the server URL.' }
  }
  if (/\s/.test(trimmed)) {
    return { ok: false, error: 'The server URL cannot contain spaces.' }
  }
  const match = /^(https?):\/\/([^/\s?#\\]+)(\/[^\s?#\\]*)?$/i.exec(trimmed)
  if (!match) {
    return {
      ok: false,
      error:
        'Enter a full URL starting with http:// or https://, like http://192.168.1.20:8080.',
    }
  }
  const scheme = match[1].toLowerCase()
  const host = match[2]
  if (host.includes('@')) {
    return { ok: false, error: 'Do not include a username or password in the server URL.' }
  }

  let path = (match[3] ?? '').replace(/\/+$/, '')
  if (/\/api\/v1$/i.test(path)) {
    path = path.replace(/\/api\/v1$/i, '')
  }
  path = path.replace(/\/+$/, '')

  const serverUrl = `${scheme}://${host}${path}`
  return { ok: true, serverUrl, apiBaseUrl: `${serverUrl}${API_PATH_PREFIX}` }
}

export function apiBaseUrlFor(serverUrl: string): string {
  return `${serverUrl.replace(/\/+$/, '')}${API_PATH_PREFIX}`
}

/**
 * Default server URL: EXPO_PUBLIC_API_BASE_URL when set (server origin or full
 * API URL), otherwise the Metro host during development, then emulator/
 * localhost fallbacks.
 */
export function defaultServerUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_BASE_URL?.trim()
  if (configured) {
    const normalized = normalizeServerUrl(configured)
    if (normalized.ok) return normalized.serverUrl
  }

  const expoHost = Constants.expoConfig?.hostUri?.split(':')[0]
  const usableExpoHost =
    expoHost && !expoHost.endsWith('.exp.direct') && !expoHost.endsWith('.expo.dev')
      ? expoHost
      : null
  if (usableExpoHost) return `http://${usableExpoHost}:8080`
  if (Platform.OS === 'android') return 'http://10.0.2.2:8080'
  return 'http://localhost:8080'
}
