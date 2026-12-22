import { vi, beforeEach, afterEach } from "vitest"
import type { NextRequest } from "next/server"
import { jsonResponse, textResponse } from "./http"

/**
 * Shared setup for API route tests: a fake backend behind global fetch.
 * Routes that read the session use setupProxyTests() from apiRoutes.ts instead,
 * which adds a signed-in user on top of this.
 */
export const mockFetch = vi.fn<typeof fetch>()

export function setupRouteTests() {
  beforeEach(() => {
    mockFetch.mockReset()
    vi.stubGlobal("fetch", mockFetch)
    // Routes log full error detail server-side; keep test output clean
    vi.spyOn(console, "error").mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
}

/** The backend answers every call with this JSON body and status. */
export function backendReplies(status: number, body: unknown = {}) {
  mockFetch.mockImplementation(async () => jsonResponse(body, status))
}

/** The backend answers with raw text (not JSON, or empty). */
export function backendRepliesText(status: number, text: string) {
  mockFetch.mockImplementation(async () => textResponse(text, status))
}

/** The backend can't be reached: fetch itself throws. */
export function backendDown(message = "connect ECONNREFUSED") {
  mockFetch.mockRejectedValue(new Error(message))
}

/** The [url, init] of the nth call to the backend. */
export function backendCall(n = 0) {
  const [url, init] = mockFetch.mock.calls[n]
  return { url: String(url), init: init ?? {} }
}

/** The JSON body the route sent to the backend. */
export function sentBody(n = 0) {
  return JSON.parse(backendCall(n).init.body as string)
}

/** The headers the route sent to the backend. */
export function sentHeaders(n = 0) {
  return new Headers(backendCall(n).init.headers)
}

export function routeRequest(
  method: string,
  { body, headers }: { body?: unknown; headers?: Record<string, string> } = {}
) {
  return new Request("http://localhost", {
    method,
    headers,
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  }) as unknown as NextRequest
}
