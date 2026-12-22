import { describe, it, expect, vi } from "vitest"
import { backendReplies, routeRequest, sentBody } from "../../../utils/routeTest"

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }))
import { setupProxyTests } from "../../../utils/apiRoutes"
import { POST } from "@/app/api/panic/trigger/route"

// What trigger shares with safe: ../panicProxy.test.ts. Auth and errors: proxyContract.test.ts

setupProxyTests()

const trigger = (body: unknown) => POST(routeRequest("POST", { body }))

describe("POST /api/panic/trigger location", () => {
  it.each([
    ["forwards lat and lng", { lat: 10, lng: 20 }, { lat: 10, lng: 20 }],
    ["drops userId, email and any other field", { lat: 10, lng: 20, userId: "someone-else", email: "a@x.com", role: "ADMIN" }, { lat: 10, lng: 20 }],
    ["leaves out coordinates that aren't finite numbers", { lat: "40.7", lng: null }, {}],
    ["sends no location when the client sends none", {}, {}],
  ])("%s", async (_case, sent, forwarded) => {
    backendReplies(200, { status: "sent", sent: 1, failed: 0 })

    await trigger(sent)

    expect(sentBody()).toEqual(forwarded)
  })
})
