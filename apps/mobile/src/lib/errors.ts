import { ApiError } from '@orrery/api-client'
import { api } from '@/lib/api'

export function messageForApiError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.code === 'network_error') {
      const apiBaseUrl = api.getBaseUrl()
      return `Could not reach ${apiBaseUrl}. Check that the server is running and this phone can reach it. You can change the server from the connection settings.`
    }
    return error.message
  }
  return fallback
}
