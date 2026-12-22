import { describe, it, expect, vi } from "vitest"
import { mockSession } from "../../../../utils/mockAuth"
import { backendCall, backendReplies, routeRequest } from "../../../../utils/routeTest"

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }))
import { mockAuth, setupProxyTests } from "../../../../utils/apiRoutes"
import { POST } from "@/app/api/sightings/[id]/confirm/route"

// Auth, Bearer forwarding and unreachable-backend errors: proxyContract.test.ts

setupProxyTests()

const confirm = () => POST(routeRequest("POST"), { params: Promise.resolve({ id: "sighting-1" }) })

describe("POST /api/sightings/[id]/confirm", () => {
  it("confirms that sighting and returns only its public fields", async () => {
    backendReplies(200, { id: "sighting-1", confirmations: 2 })

    const res = await confirm()

    expect(backendCall().url).toMatch(/\/api\/sightings\/sighting-1\/confirm$/)
    expect(backendCall().init.method).toBe("POST")
    // confirmations is backend-only (it would reveal the threshold), so it is dropped
    expect(await res.json()).toEqual({ id: "sighting-1" })
  })

  it("uses the backend's message on an error", async () => {
    backendReplies(409, { message: "Already confirmed by this user" })

    const res = await confirm()

    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: "Already confirmed by this user" })
  })

  it("falls back to a generic message when the backend sends none", async () => {
    backendReplies(500, null)

    expect(await (await confirm()).json()).toEqual({ error: "Failed to confirm sighting" })
  })

  it("shows a DEV user the backend's message as detail", async () => {
    mockAuth.mockResolvedValue(mockSession({ role: "DEV" }))
    backendReplies(409, { message: "Already confirmed" })

    expect((await (await confirm()).json()).detail.message).toBe("Already confirmed")
  })
})
