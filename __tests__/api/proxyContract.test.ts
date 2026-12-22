import { describe, it, expect, vi } from "vitest"
import { mockSession } from "../utils/mockAuth"
import { backendDown, backendReplies, mockFetch, sentHeaders } from "../utils/routeTest"

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }))
import { EXCLUDED, ROUTES, callRoute, mockAuth, named, routeFiles, setupProxyTests } from "../utils/apiRoutes"

/**
 * Rules every API proxy route follows, written once and run against every row of
 * ROUTES. A route's own test file covers only what is particular to it.
 */

setupProxyTests()

const PROTECTED = ROUTES.filter((r) => r.auth === "session")
const PUBLIC = ROUTES.filter((r) => r.auth === "public")
const NETWORK_ERROR = "connect ECONNREFUSED 10.0.0.5:8080"

it("lists every API route", () => {
  const listed = new Set([...ROUTES.map((r) => r.file), ...EXCLUDED])
  expect(routeFiles().filter((f) => !listed.has(f)), "add new routes to ROUTES in __tests__/utils/apiRoutes.ts").toEqual([])
})

describe.each(named(PROTECTED))("%s (signed-in only)", (_name, route) => {
  it("returns 401 without calling the backend when there is no session", async () => {
    mockAuth.mockResolvedValue(null)

    const res = await callRoute(route)

    expect(res.status).toBe(401)
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it("returns 401 without calling the backend when the session has no backend token", async () => {
    mockAuth.mockResolvedValue({ ...mockSession(), backendToken: undefined })

    const res = await callRoute(route)

    expect(res.status).toBe(401)
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it("forwards the backend token as a Bearer header", async () => {
    backendReplies(200, route.list ? [] : {})

    await callRoute(route)

    expect(sentHeaders().get("Authorization")).toBe("Bearer backend-jwt-token")
  })
})

describe.each(named(PUBLIC))("%s (public)", (_name, route) => {
  it("works without a session", async () => {
    mockAuth.mockResolvedValue(null)
    backendReplies(200, route.list ? [] : {})

    const res = await callRoute(route)

    expect(res.status).toBeLessThan(300)
  })

  it("never sends an Authorization header, even when signed in", async () => {
    backendReplies(200, route.list ? [] : {})

    await callRoute(route)

    expect(sentHeaders().has("Authorization")).toBe(false)
  })
})

describe.each(named(ROUTES))("%s when the backend can't be reached", (_name, route) => {
  it("gives a regular user only the generic message", async () => {
    backendDown(NETWORK_ERROR)

    const res = await callRoute(route)

    expect(res.status).toBe(route.unreachable.status)
    expect(await res.json()).toEqual({ error: route.unreachable.error })
  })

  it(route.devDetail ? "shows a DEV user the real error" : "shows a DEV user no detail either", async () => {
    mockAuth.mockResolvedValue(mockSession({ role: "DEV" }))
    backendDown(NETWORK_ERROR)

    const body = await (await callRoute(route)).json()

    if (route.devDetail) {
      expect(body.detail).toMatchObject({ message: NETWORK_ERROR, status: route.unreachable.status })
    } else {
      expect(body).toEqual({ error: route.unreachable.error })
    }
  })
})
