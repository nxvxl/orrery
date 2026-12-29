import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  API_BASE_URL,
  ApiError,
  apiRequest,
  getAccessToken,
  getHealth,
  setAccessToken,
} from './api'

const healthPayload = {
  status: 'ok',
  service: 'orrery-api',
  version: 'dev',
  time: '2026-01-01T00:00:00Z',
}

describe('getHealth', () => {
  it('requests the health endpoint and returns the parsed payload', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(healthPayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    await expect(getHealth(fetcher)).resolves.toEqual(healthPayload)
    expect(fetcher).toHaveBeenCalledWith(
      `${API_BASE_URL}/health`,
      expect.objectContaining({ headers: expect.any(Headers) }),
    )
  })

  it('surfaces the API error envelope as an ApiError', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'not_found', message: 'missing' } }), {
        status: 404,
      }),
    )

    await expect(getHealth(fetcher)).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
      code: 'not_found',
      message: 'missing',
    })
  })

  it('wraps network failures in an ApiError', async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(getHealth(fetcher)).rejects.toBeInstanceOf(ApiError)
  })
})

describe('authenticated apiRequest', () => {
  afterEach(() => {
    setAccessToken(null)
  })

  function requestInit(fetcher: ReturnType<typeof vi.fn<typeof fetch>>, index: number): RequestInit {
    return (fetcher.mock.calls[index]?.[1] ?? {}) as RequestInit
  }

  it('attaches the in-memory bearer token and sends cookies', async () => {
    setAccessToken('access-1')
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ id: 'u1' }), { status: 200 }),
    )

    await expect(apiRequest<{ id: string }>('/me', undefined, fetcher)).resolves.toEqual({ id: 'u1' })

    const headers = new Headers(requestInit(fetcher, 0).headers)
    expect(headers.get('Authorization')).toBe('Bearer access-1')
    expect(requestInit(fetcher, 0).credentials).toBe('include')
  })

  it('refreshes once on 401 and retries with the new access token', async () => {
    setAccessToken('old-access')
    const fetcher = vi.fn<typeof fetch>()
    fetcher
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: 'unauthenticated', message: 'expired' } }), { status: 401 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: { id: 'u1', username: 'alice', display_name: 'Alice', created_at: '', updated_at: '' },
            access_token: 'new-access',
            token_type: 'Bearer',
            expires_in: 900,
            refresh_expires_in: 2592000,
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    await expect(apiRequest<{ ok: boolean }>('/spaces', undefined, fetcher)).resolves.toEqual({ ok: true })

    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(fetcher.mock.calls[1]?.[0]).toBe(`${API_BASE_URL}/auth/refresh`)
    expect(getAccessToken()).toBe('new-access')
    expect(new Headers(requestInit(fetcher, 2).headers).get('Authorization')).toBe('Bearer new-access')
  })

  it('does not try to refresh when an auth endpoint returns 401', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'invalid_credentials', message: 'invalid username or password' } }), {
        status: 401,
      }),
    )

    await expect(
      apiRequest('/auth/login', { method: 'POST', body: '{}' }, fetcher),
    ).rejects.toMatchObject({ status: 401, code: 'invalid_credentials' })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('exposes validation field details on ApiError', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'validation_error',
            message: 'username is invalid',
            details: [{ field: 'username', code: 'invalid_format', message: 'username is invalid' }],
          },
        }),
        { status: 422 },
      ),
    )

    await expect(apiRequest('/auth/register', { method: 'POST', body: '{}' }, fetcher)).rejects.toMatchObject({
      status: 422,
      code: 'validation_error',
      details: [{ field: 'username', code: 'invalid_format' }],
    })
  })
})
