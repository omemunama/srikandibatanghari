/** Error thrown for every failed API call. `status` is 0 when no response was received. */
export class ApiError extends Error {
  status: number
  code: string
  fields?: Record<string, string>
  /** Seconds from the Retry-After header (429), when the server sent one. */
  retryAfter?: number

  constructor(status: number, code: string, message?: string, fields?: Record<string, string>, retryAfter?: number) {
    super(message ?? code)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    if (fields) this.fields = fields
    if (retryAfter !== undefined) this.retryAfter = retryAfter
  }
}

/** Fired on window whenever the API answers 401; the shell shows the "Sesi berakhir" banner. */
export const SESSION_EXPIRED_EVENT = 'session-expired'

function isJsonString(body: string): boolean {
  try {
    JSON.parse(body)
    return true
  } catch {
    return false
  }
}

function stringFields(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== 'object') return undefined
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(value)) if (typeof v === 'string') out[k] = v
  return Object.keys(out).length > 0 ? out : undefined
}

async function failure(res: Response): Promise<ApiError> {
  let code = res.status >= 500 ? 'server_error' : 'request_failed'
  let message: string | undefined
  let fields: Record<string, string> | undefined
  try {
    const body: unknown = await res.json()
    const error = (body as { error?: { code?: unknown; message?: unknown; fields?: unknown } } | null)?.error
    if (error && typeof error.code === 'string' && error.code) code = error.code
    if (error && typeof error.message === 'string') message = error.message
    fields = stringFields(error?.fields)
  } catch {
    // Not JSON (HTML error page, empty body): keep the generic code.
  }
  const retryAfter = Number.parseInt(res.headers.get('Retry-After') ?? '', 10)
  return new ApiError(res.status, code, message, fields, retryAfter > 0 ? retryAfter : undefined)
}

/**
 * Same-origin JSON API call. Resolves with the parsed body (undefined for 204/empty).
 * JSON Content-Type is added only for JSON string bodies, never for FormData/Blob.
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (!headers.has('Accept')) headers.set('Accept', 'application/json')
  if (typeof init.body === 'string' && !headers.has('Content-Type') && isJsonString(init.body)) {
    headers.set('Content-Type', 'application/json')
  }

  let res: Response
  try {
    res = await fetch(path, { ...init, headers, credentials: 'same-origin' })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiError(0, 'network', 'Tidak dapat terhubung ke server.')
  }

  if (res.status === 401) {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
    throw new ApiError(401, 'unauthorized')
  }
  if (!res.ok) throw await failure(res)
  if (res.status === 204) return undefined as T

  const text = await res.text()
  if (!text) return undefined as T
  try {
    return JSON.parse(text) as T
  } catch {
    throw new ApiError(res.status, 'invalid_response')
  }
}
