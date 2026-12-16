/**
 * The only place this app talks to the backend.
 *
 * Every response from upasana-be is `{ success, data?, message?, code? }`, so
 * the unwrapping and the error shape belong here rather than at 30 call sites.
 * `credentials: "include"` on every request is what carries the Better Auth
 * session cookie — without it every call is a 401 and the reason is invisible.
 */

const BASE_URL = import.meta.env.VITE_API_URL ?? "/api"

/** An API address for a plain link (a download), where `request` cannot be used. */
export const apiUrl = (path: string) => `${BASE_URL}${path}`

/**
 * A failed request, carrying the backend's own `code` where it sent one.
 *
 * The code is what lets a caller branch on *why* a request failed rather than
 * parsing the message.
 */
export class ApiError extends Error {
  // Assigned in the body rather than declared as constructor parameter
  // properties: this project compiles with `erasableSyntaxOnly`, which rejects
  // the shorthand because it emits real code rather than erasing to nothing.
  readonly status: number
  readonly code?: string
  /**
   * The rest of the error body: `errors[]` (`{ path, message }`) and anything
   * a code carries alongside, such as NUMBER_IN_USE's `people`.
   */
  readonly details: Record<string, unknown>

  constructor(
    message: string,
    status: number,
    code?: string,
    details: Record<string, unknown> = {}
  ) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.code = code
    this.details = details
  }
}

type Envelope<T> = { success: boolean; data?: T; message?: string; code?: string }

/**
 * One request, unwrapped. Exported for the few callers that need their own
 * headers — the coordinator's link carries a bearer token, not a cookie.
 */
export async function request<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  })

  // A 500 from an unhandled throw can come back as HTML, and `.json()` on that
  // throws something far less useful than the status we already have.
  let body: Envelope<T>
  try {
    body = (await response.json()) as Envelope<T>
  } catch {
    throw new ApiError(`Request failed (${response.status})`, response.status)
  }

  if (!response.ok || !body.success) {
    const details: Record<string, unknown> = { ...body }
    for (const key of ["success", "data", "message", "code"]) delete details[key]
    throw new ApiError(
      body.message ?? `Request failed (${response.status})`,
      response.status,
      body.code,
      details
    )
  }

  return body.data as T
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PUT", body: JSON.stringify(body) }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
}

/**
 * An image the API only hands over to someone allowed to see it — an ID photo.
 * Fetched rather than put in an `<img src>`, so it goes with the session (or
 * the coordinator's token) even when the API is on another origin, and an
 * error comes back as an ApiError instead of a broken image. Returns an
 * object URL; revoke it when done.
 */
export async function fetchImage(path: string, headers?: HeadersInit) {
  const response = await fetch(`${BASE_URL}${path}`, {
    credentials: "include",
    headers,
    cache: "no-store",
  })
  if (!response.ok) {
    let body: Envelope<unknown> | undefined
    try {
      body = (await response.json()) as Envelope<unknown>
    } catch {
      // Not JSON: the status is all there is.
    }
    throw new ApiError(
      body?.message ?? `Request failed (${response.status})`,
      response.status,
      body?.code
    )
  }
  return URL.createObjectURL(await response.blob())
}
