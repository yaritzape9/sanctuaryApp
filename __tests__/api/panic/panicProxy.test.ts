import { describe, it, expect, vi } from "vitest"
import { mockSession } from "../../utils/mockAuth"
import { backendCall, backendReplies, backendRepliesText, sentHeaders } from "../../utils/routeTest"

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }))
import { ROUTES, callRoute, mockAuth, setupProxyTests } from "../../utils/apiRoutes"

/**
 * The panic and all-clear proxies behave the same way, so each rule runs against both.
 * Trigger's location filtering: trigger/route.test.ts. Auth, Bearer forwarding and
 * unreachable-backend errors: proxyContract.test.ts.
 */

setupProxyTests()

const route = (file: string) => ROUTES.find((r) => r.file === file)!
const PANIC_ROUTES = [
  { name: "POST /api/panic/trigger", route: route("panic/trigger/route.ts"), path: "/api/panic/trigger", failed: "Failed to trigger panic alert" },
  { name: "POST /api/panic/safe", route: route("panic/safe/route.ts"), path: "/api/panic/safe", failed: "Failed to clear panic alert" },
]

describe.each(PANIC_ROUTES)("$name", ({ route, path, failed }) => {
  it("calls the backend's route of the same name", async () => {
    backendReplies(200, { status: "sent", sent: 1, failed: 0 })

    await callRoute(route)

    expect(backendCall().url).toMatch(new RegExp(`${path}$`))
    expect(backendCall().init.method).toBe("POST")
  })

  it.each([
    [200, { status: "sent", sent: 2, failed: 0 }],
    [200, { status: "partial", sent: 2, failed: 1 }],
    [422, { status: "no_contacts", sent: 0, failed: 0 }],
    [502, { status: "failed", sent: 0, failed: 3 }],
  ])("passes a %i outcome through with the same status, keeping only status, sent and failed", async (status, outcome) => {
    backendReplies(status, { ...outcome, phone: "+12125550100", userId: "u1" })

    const res = await callRoute(route)

    expect(res.status).toBe(status)
    expect(await res.json()).toEqual(outcome)
  })

  it("returns an empty 200, never an error, when a 200 body can't be read", async () => {
    // An error here would make fetchWithRetry retry and text the contacts twice
    backendRepliesText(200, "Alert sent")

    const res = await callRoute(route)

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({})
  })

  it("gives a regular user a generic error with the backend's status", async () => {
    backendRepliesText(400, "missing contacts")

    const res = await callRoute(route)

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: failed })
  })

  it("shows a DEV user the backend's raw text as detail", async () => {
    mockAuth.mockResolvedValue(mockSession({ role: "DEV" }))
    backendRepliesText(500, "db locked")

    expect((await (await callRoute(route)).json()).detail.message).toBe("db locked")
  })

  it.each([
    ["a valid key", "3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90", "3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90"],
    ["a malformed key", "not-a-uuid", null],
    ["an oversized key", "x".repeat(5000), null],
  ])("forwards only a UUID Idempotency-Key (%s)", async (_case, sent, forwarded) => {
    backendReplies(200, { status: "sent", sent: 1, failed: 0 })

    await callRoute(route, { headers: { "Idempotency-Key": sent } })

    expect(sentHeaders().get("Idempotency-Key")).toBe(forwarded)
  })
})
