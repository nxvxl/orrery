export type FieldError = {
  field: string
  code: string
  message: string
}

type ApiErrorPayload = {
  error?: {
    code?: string
    message?: string
    details?: FieldError[]
  }
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: FieldError[]

  constructor(message: string, status: number, code = 'request_failed', details: FieldError[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export async function parseApiError(response: Response): Promise<ApiError> {
  let code = 'request_failed'
  let message = `Request failed with status ${response.status}.`
  let details: FieldError[] = []

  try {
    const payload = (await response.json()) as ApiErrorPayload
    if (payload.error?.code) code = payload.error.code
    if (payload.error?.message) message = payload.error.message
    if (Array.isArray(payload.error?.details)) details = payload.error.details
  } catch {
    // Keep generic error when the body is not a JSON error envelope.
  }

  return new ApiError(message, response.status, code, details)
}
