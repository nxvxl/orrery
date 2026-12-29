import { describe, expect, it, vi } from 'vitest'
import { ApiClient, createApiClient } from './client'
import { ApiError } from './errors'

const user = {
  id: 'u1',
  username: 'alice',
  display_name: 'Alice',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

const sessionBody = (refreshToken?: string) => ({
  user,
  access_token: 'access-1',
  token_type: 'Bearer',
  expires_in: 900,
  ...(refreshToken ? { refresh_token: refreshToken } : {}),
  refresh_expires_in: 2592000,
})

function requestInit(fetcher: ReturnType<typeof vi.fn<typeof fetch>>, index: number): RequestInit {
  return (fetcher.mock.calls[index]?.[1] ?? {}) as RequestInit
}

describe('web client (refresh cookie flow)', () => {
  it('attaches bearer token, sends cookies, and refreshes once on 401', async () => {
    const client = createApiClient({ baseUrl: '/api/v1' })
    client.setAccessToken('old-access')

    const fetcher = vi.fn<typeof fetch>()
    fetcher
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: 'unauthenticated', message: 'expired' } }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(sessionBody()), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    await expect(client.apiRequest<{ ok: boolean }>('/spaces', undefined, fetcher)).resolves.toEqual({ ok: true })

    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(fetcher.mock.calls[0]?.[0]).toBe('/api/v1/spaces')
    expect(new Headers(requestInit(fetcher, 0).headers).get('Authorization')).toBe('Bearer old-access')
    expect(requestInit(fetcher, 0).credentials).toBe('include')

    expect(fetcher.mock.calls[1]?.[0]).toBe('/api/v1/auth/refresh')
    expect(requestInit(fetcher, 1).body).toBeUndefined()
    expect(requestInit(fetcher, 1).credentials).toBe('include')

    expect(client.getAccessToken()).toBe('access-1')
    expect(new Headers(requestInit(fetcher, 2).headers).get('Authorization')).toBe('Bearer access-1')
  })

  it('does not refresh when an auth endpoint returns 401', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'invalid_credentials', message: 'invalid username or password' } }), {
        status: 401,
      }),
    )
    const client = createApiClient({ baseUrl: '/api/v1', fetch: fetcher })

    await expect(client.login({ username: 'alice', password: 'wrong-password' })).rejects.toMatchObject({
      status: 401,
      code: 'invalid_credentials',
    })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('parses error envelopes and validation details', async () => {
    const client = createApiClient({ baseUrl: '/api/v1' })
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

    await expect(client.apiRequest('/me', undefined, fetcher)).rejects.toMatchObject({
      name: 'ApiError',
      status: 422,
      code: 'validation_error',
      details: [{ field: 'username', code: 'invalid_format' }],
    })
  })

  it('wraps network failures in an ApiError', async () => {
    const client = createApiClient({ baseUrl: '/api/v1' })
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(client.getHealth(fetcher)).rejects.toBeInstanceOf(ApiError)
  })
})

describe('mobile client (body refresh token flow)', () => {
  it('sends X-Client-Type: mobile and stores the refresh token from login', async () => {
    let stored: string | null = null
    const client = createApiClient({
      baseUrl: 'https://api.example.test/api/v1',
      clientType: 'mobile',
      getRefreshToken: () => stored,
      setRefreshToken: (token) => {
        stored = token
      },
      fetch: vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify(sessionBody('refresh-1')), { status: 200 }),
      ),
    })

    await expect(client.login({ username: 'alice', password: 'correct-horse-battery' })).resolves.toMatchObject({
      access_token: 'access-1',
      refresh_token: 'refresh-1',
    })
    expect(client.getAccessToken()).toBe('access-1')
    expect(stored).toBe('refresh-1')
  })

  it('rotates and persists the refresh token in the request body on 401', async () => {
    let stored: string | null = 'refresh-1'
    const fetcher = vi.fn<typeof fetch>()
    fetcher
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: 'unauthenticated', message: 'expired' } }), { status: 401 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ...sessionBody('refresh-2'), access_token: 'access-2' }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    const client = createApiClient({
      baseUrl: 'https://api.example.test/api/v1',
      clientType: 'mobile',
      fetch: fetcher,
      getRefreshToken: async () => stored,
      setRefreshToken: async (token) => {
        stored = token
      },
    })
    client.setAccessToken('access-1')

    await expect(client.apiRequest<{ ok: boolean }>('/me')).resolves.toEqual({ ok: true })

    expect(fetcher).toHaveBeenCalledTimes(3)
    const refreshInit = requestInit(fetcher, 1)
    expect(fetcher.mock.calls[1]?.[0]).toBe('https://api.example.test/api/v1/auth/refresh')
    expect(new Headers(refreshInit.headers).get('X-Client-Type')).toBe('mobile')
    expect(refreshInit.credentials).toBe('omit')
    expect(JSON.parse(String(refreshInit.body))).toEqual({ refresh_token: 'refresh-1' })
    expect(stored).toBe('refresh-2')
    expect(client.getAccessToken()).toBe('access-2')
    expect(new Headers(requestInit(fetcher, 2).headers).get('Authorization')).toBe('Bearer access-2')
  })

  it('deduplicates concurrent refreshes', async () => {
    let stored: string | null = 'refresh-1'
    let refreshCalls = 0
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = String(input)
      if (url.endsWith('/auth/refresh')) {
        refreshCalls += 1
        await new Promise((resolve) => setTimeout(resolve, 0))
        return new Response(JSON.stringify({ ...sessionBody('refresh-2'), access_token: 'access-2' }), { status: 200 })
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    })

    const client = createApiClient({
      baseUrl: '/api/v1',
      clientType: 'mobile',
      fetch: fetcher,
      getRefreshToken: () => stored,
      setRefreshToken: (token) => {
        stored = token
      },
    })
    client.setAccessToken('access-1')

    const [first, second] = await Promise.all([client.refreshSession(), client.refreshSession()])
    expect(first).toMatchObject({ access_token: 'access-2' })
    expect(second).toMatchObject({ access_token: 'access-2' })
    expect(refreshCalls).toBe(1)
  })

  it('notifies session expiry and clears the stored token when refresh fails', async () => {
    let stored: string | null = 'refresh-1'
    const onExpired = vi.fn()
    const fetcher = vi.fn<typeof fetch>()
    fetcher
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: 'unauthenticated', message: 'expired' } }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: 'unauthenticated', message: 'expired' } }), { status: 401 }))

    const client = createApiClient({
      baseUrl: '/api/v1',
      clientType: 'mobile',
      fetch: fetcher,
      getRefreshToken: () => stored,
      setRefreshToken: (token) => {
        stored = token
      },
      onSessionExpired: onExpired,
    })
    client.setAccessToken('access-1')

    await expect(client.getMe()).rejects.toMatchObject({ status: 401, code: 'unauthenticated' })
    expect(onExpired).toHaveBeenCalledTimes(1)
    expect(stored).toBeNull()
    expect(client.getAccessToken()).toBeNull()
  })

  it('sends the refresh token body on logout and clears local state', async () => {
    let stored: string | null = 'refresh-1'
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }))
    const client = new ApiClient({
      baseUrl: '/api/v1',
      clientType: 'mobile',
      fetch: fetcher,
      getRefreshToken: () => stored,
      setRefreshToken: (token) => {
        stored = token
      },
    })
    client.setAccessToken('access-1')

    await client.logout()

    expect(fetcher).toHaveBeenCalledTimes(1)
    const init = requestInit(fetcher, 0)
    expect(JSON.parse(String(init.body))).toEqual({ refresh_token: 'refresh-1' })
    expect(stored).toBeNull()
    expect(client.getAccessToken()).toBeNull()
  })
})

describe('base URL changes', () => {
  it('clears the access token and targets the new server after setBaseUrl', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify({ status: 'ok' }), { status: 200 }))
    const client = createApiClient({ baseUrl: 'http://old.example/api/v1', clientType: 'mobile', fetch: fetcher })
    client.setAccessToken('old-access')

    client.setBaseUrl('http://new.example:8080/api/v1/')
    expect(client.getBaseUrl()).toBe('http://new.example:8080/api/v1')
    expect(client.getAccessToken()).toBeNull()

    await client.getHealth()
    expect(fetcher.mock.calls[0]?.[0]).toBe('http://new.example:8080/api/v1/health')
    expect(new Headers(requestInit(fetcher, 0).headers).get('Authorization')).toBeNull()
  })
})

describe('endpoint helpers', () => {
  it('sends the Idempotency-Key header when creating a transaction', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ id: 't1' }), { status: 201 }),
    )
    const client = createApiClient({ baseUrl: '/api/v1', fetch: fetcher })
    client.setAccessToken('access-1')

    await client.createTransaction(
      's1',
      { type: 'expense', amount_minor: 100, date: '2026-12-29', source_account_id: 'a1', category_id: 'c1' },
      'idem-key-12345',
    )

    const headers = new Headers(requestInit(fetcher, 0).headers)
    expect(headers.get('Idempotency-Key')).toBe('idem-key-12345')
    expect(fetcher.mock.calls[0]?.[0]).toBe('/api/v1/spaces/s1/transactions')
  })

  it('returns undefined for 204 responses', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }))
    const client = createApiClient({ baseUrl: '/api/v1', fetch: fetcher })

    await expect(client.deleteTransaction('s1', 't1')).resolves.toBeUndefined()
  })

  it('builds transaction filter query parameters', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ transactions: [], next_cursor: null }), { status: 200 }),
    )
    const client = createApiClient({ baseUrl: '/api/v1', fetch: fetcher })

    await client.listTransactions('s1', { type: 'expense', q: 'market', limit: 25, from: '' })

    expect(fetcher.mock.calls[0]?.[0]).toBe('/api/v1/spaces/s1/transactions?type=expense&q=market&limit=25')
  })
})
