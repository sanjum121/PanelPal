/** Small fetch helper for calling our own API routes from client components. */
export class ClientApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string
  ) {
    super(message)
  }
}

export async function api<T = unknown>(url: string, init?: Omit<RequestInit, "body"> & { json?: unknown; form?: FormData }): Promise<T> {
  const { json, form, headers, ...rest } = init ?? {}
  let res: Response
  try {
    res = await fetch(url, {
      ...rest,
      headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
      body: form ?? (json !== undefined ? JSON.stringify(json) : undefined),
    })
  } catch {
    throw new ClientApiError("Network problem. Check your connection and try again.", 0, "network")
  }

  let data: unknown = null
  try {
    data = await res.json()
  } catch {
    /* non-JSON body */
  }
  if (!res.ok) {
    const body = (data ?? {}) as { error?: string; code?: string }
    if (res.status === 401 && typeof window !== "undefined") {
      // Intentional hard navigation: a 401 means the session is gone, so reset all client state.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`)
    }
    throw new ClientApiError(body.error || `Request failed (${res.status})`, res.status, body.code)
  }
  return data as T
}
