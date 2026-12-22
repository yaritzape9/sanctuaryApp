import { describe, it, expect, vi } from "vitest"
import { backendReplies } from "../utils/routeTest"

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }))
import { ROUTES, callRoute, named, setupProxyTests } from "../utils/apiRoutes"

/**
 * Data policy (roadmap 3.1), frontend half: whatever the backend sends, a proxy route
 * passes only allowlisted fields to the browser. A fake backend answers every route with
 * success and error bodies full of personal data, and none of it may come through.
 * Mirrors the backend's NoLeakResponseTest.
 */

const PLANTED = {
  userId: "user-id-7f3a9c",
  reportedBy: "reporter-id-51be02",
  confirmations: ["confirmer-id-c40d18"],
  email: "maria.lopez@example.com",
  token: "backend-jwt-planted",
  path: "/internal/stack/trace",
}
// Field names as JSON keys ("email":), so a fixed message that says "email" is fine
const PLANTED_TEXT = [
  ...Object.keys(PLANTED).map((key) => `"${key}":`),
  PLANTED.userId, PLANTED.reportedBy, PLANTED.confirmations[0], PLANTED.email, PLANTED.token, PLANTED.path,
]

// Every field any route legitimately returns, plus the planted ones
const RECORD = {
  id: "record-1", location: "Main St", description: "Two vans", lat: 40.7, lng: -74, status: "sent",
  createdAt: "2026-12-09T12:00:00", name: "Ana", phone: "+12125550100", relationship: "PARENT",
  sent: 1, failed: 0, ...PLANTED,
}

setupProxyTests()

async function call(route: (typeof ROUTES)[number]) {
  const res = await callRoute(route)
  return { status: res.status, text: await res.text() }
}

// Every route is listed: proxyContract.test.ts
describe("no-leak responses", () => {
  it.each(named(ROUTES))("%s passes no planted data on success", async (_name, route) => {
    backendReplies(200, route.list ? [RECORD] : RECORD)
    const { status, text } = await call(route)

    expect(status).toBeLessThan(300)
    for (const planted of PLANTED_TEXT) expect(text).not.toContain(planted)
  })

  it.each([400, 403, 404, 409, 422, 500, 502].flatMap((code) =>
    named(ROUTES).map(([name, route]) => [`${name} on ${code}`, route, code] as const)
  ))("%s passes no planted data", async (_name, route, code) => {
    backendReplies(code, { message: "Already confirmed", status: code, ...PLANTED })
    const { status, text } = await call(route)

    expect(status).toBeGreaterThanOrEqual(400)
    for (const planted of PLANTED_TEXT) expect(text).not.toContain(planted)
  })
})
